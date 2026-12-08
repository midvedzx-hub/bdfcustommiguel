import { useSyncExternalStore } from "react";
import { supabase, cloudConfigured } from "@/cloud/supabaseClient";
import { createSyncEngine, localKeys, type CloudClient, type CloudRow, type KV } from "@/cloud/syncEngine";
import { setSaveListener } from "@/storage";

// หมายเหตุ: ตั้งชื่อ appKv ไม่ให้ชนกับตัวแปรอะแดปเตอร์ด้านล่าง (เดิมชื่อ kv ซ้ำกัน ทำให้ kv.setItem ชี้ไปที่อะแดปเตอร์ → "setItem is not a function")
import { kv as appKv } from "@/kv";
/* ระบบบัญชีคลาวด์ (ล็อกอินด้วย Discord ผ่าน Supabase) + ซิงก์เบื้องหลัง */

export type CloudStatus = "disabled" | "signed-out" | "idle" | "syncing" | "offline" | "error";
export interface CloudUser { id: string; name: string; avatar?: string }
export interface CloudState { configured: boolean; ready: boolean; user: CloudUser | null; status: CloudStatus; lastSync: number | null; error: string | null }

let state: CloudState = { configured: cloudConfigured, ready: !cloudConfigured, user: null, status: cloudConfigured ? "signed-out" : "disabled", lastSync: null, error: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<CloudState>) => { state = { ...state, ...patch }; listeners.forEach(l => l()); };
export const getCloudState = () => state;
export const subscribeCloud = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useCloud = () => useSyncExternalStore(subscribeCloud, getCloudState, getCloudState);

// อะแดปเตอร์ให้ซิงก์เอนจินใช้พื้นที่เก็บข้อมูลของเกม (src/kv.ts)
const syncKv: KV = {
  get: k => { try { return appKv.getItem(k); } catch { return null; } },
  set: (k, v) => { appKv.setItem(k, v); },
  remove: k => { try { appKv.removeItem(k); } catch { /* ignore */ } },
};

const client: CloudClient = {
  async pull(since, limit) {
    const { data, error } = await supabase!.from("user_items").select("kind,item_id,data,deleted,updated_at,synced_at").gte("synced_at", since).order("synced_at", { ascending: true }).limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []) as CloudRow[];
  },
  async push(items) {
    const { error } = await supabase!.rpc("sync_upsert_items", { items });
    if (error) throw new Error(error.message);
  },
};

let dirtyAt: number | null = null;
let timer: number | undefined;
let chain: Promise<void> = Promise.resolve();
let started = false;
const LAST_USER = "cbf_sync_last_user";

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function syncNow(): Promise<void> {
  chain = chain.then(async () => {
    const u = state.user;
    if (!supabase || !u) return;
    const at = dirtyAt ?? Date.now();
    dirtyAt = null;
    set({ status: "syncing", error: null });
    try {
      const res = await createSyncEngine({ client, kv: syncKv, userId: u.id }).sync(at);
      set({ status: "idle", lastSync: Date.now(), error: null });
      if (res.changedLocal) window.dispatchEvent(new Event("cbf-cloud-applied"));
    } catch (e) {
      dirtyAt = dirtyAt ?? at; // ครั้งหน้าจะลองใหม่ด้วยเวลาแก้เดิม
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      set({ status: offline ? "offline" : "error", error: offline ? null : errText(e) });
    }
  });
  return chain;
}

function scheduleSync(delay = 1500) {
  if (!state.user) return;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => { void syncNow(); }, delay);
}

async function onSession(session: { user: { id: string; user_metadata?: Record<string, unknown>; email?: string } } | null) {
  if (!session) { set({ user: null, status: "signed-out", lastSync: null, error: null }); return; }
  const m = session.user.user_metadata ?? {};
  const name = String(m.full_name ?? m.name ?? m.user_name ?? session.user.email ?? "Discord");
  const user: CloudUser = { id: session.user.id, name, avatar: typeof m.avatar_url === "string" ? m.avatar_url : undefined };
  const prev = (() => { try { return appKv.getItem(LAST_USER); } catch { return null; } })();
  if (prev && prev !== user.id && hasLocalData()) {
    const merge = window.confirm("ข้อมูลในเครื่องนี้เคยซิงก์กับบัญชีอื่น\n\nตกลง = รวมข้อมูลในเครื่องเข้ากับบัญชีนี้\nยกเลิก = ล้างข้อมูลในเครื่องก่อน แล้วดึงข้อมูลของบัญชีนี้");
    if (!merge) clearLocalData();
  }
  try { appKv.setItem(LAST_USER, user.id); } catch { /* ignore */ }
  set({ user, status: "idle", error: null });
  void syncNow();
}

function hasLocalData(): boolean {
  return ["cbf_cards", "cbf_decks", "cbf_flags", "cbf_custom_kw"].some(k => { try { const v = JSON.parse(appKv.getItem(k) ?? "[]"); return Array.isArray(v) && v.length > 0; } catch { return false; } });
}
function clearLocalData() {
  localKeys().forEach(k => { try { appKv.removeItem(k); } catch { /* ignore */ } });
  try { appKv.keys().filter(k => k.startsWith("cbf_sync_")).forEach(k => appKv.removeItem(k)); } catch { /* ignore */ }
  window.dispatchEvent(new Event("cbf-cloud-applied"));
}

/** เรียกครั้งเดียวตอนเปิดแอป */
export function initCloud() {
  if (started || !supabase) return;
  started = true;
  setSaveListener(() => { dirtyAt = dirtyAt ?? Date.now(); scheduleSync(); });
  supabase.auth.onAuthStateChange((_event, session) => { void onSession(session); });
  supabase.auth.getSession().then(({ data }) => { set({ ready: true }); if (data.session && !state.user) void onSession(data.session); else if (!data.session) set({ ready: true, status: "signed-out" }); }).catch(() => set({ ready: true }));
  // ซิงก์เมื่อกลับมาที่แท็บ / เน็ตกลับมา / ทุก 90 วินาทีขณะเปิดแท็บ
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") scheduleSync(300); });
  window.addEventListener("online", () => scheduleSync(300));
  window.setInterval(() => { if (document.visibilityState === "visible") scheduleSync(0); }, 90_000);
}

export async function signInWithDiscord() {
  if (!supabase) return;
  const { error } = await supabase.auth.signInWithOAuth({ provider: "discord", options: { redirectTo: window.location.origin + window.location.pathname } });
  if (error) set({ status: "error", error: error.message });
}

export async function signOutCloud() {
  if (!supabase) return;
  const clear = window.confirm("ออกจากระบบ\n\nต้องการล้างการ์ด/เด็คในเครื่องนี้ด้วยไหม?\n(ข้อมูลยังอยู่บนคลาวด์ ล็อกอินใหม่แล้วดึงกลับมาได้)\n\nตกลง = ล้างในเครื่อง · ยกเลิก = เก็บไว้ในเครื่อง");
  await supabase.auth.signOut();
  if (clear) { clearLocalData(); try { appKv.removeItem(LAST_USER); } catch { /* ignore */ } }
  set({ user: null, status: "signed-out", lastSync: null, error: null });
}
