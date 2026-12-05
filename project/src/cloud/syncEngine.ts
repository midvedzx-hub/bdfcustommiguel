/* แกนซิงก์การ์ด/เด็ค/Flag/คีย์เวิร์ด/กติกา ระหว่าง localStorage กับคลาวด์
 * - ไม่ผูกกับ Supabase หรือเบราว์เซอร์ (รับ client + kv เข้ามา) จึงทดสอบแยกได้
 * - ข้อมูลในเครื่องยังเป็นแหล่งใช้งานหลัก (เร็ว/ออฟไลน์ได้) แล้วซิงก์ตามหลัง
 * - แก้ชนกัน: ฉบับที่แก้ล่าสุดชนะเป็นรายใบ (updated_at) · การลบเก็บเป็น tombstone
 */

export type Kind = "card" | "deck" | "flag" | "keyword" | "rules";
export const KINDS: Kind[] = ["card", "deck", "flag", "keyword", "rules"];

export interface CloudRow { kind: Kind; item_id: string; data: unknown; deleted: boolean; updated_at: string; synced_at: string }
export interface CloudPush { kind: Kind; item_id: string; data: unknown; deleted: boolean; updated_at: string }
export interface CloudClient {
  pull(sinceIso: string, limit: number): Promise<CloudRow[]>;
  push(items: CloudPush[]): Promise<void>;
}
export interface KV { get(k: string): string | null; set(k: string, v: string): void; remove(k: string): void }

const LOCAL_KEY: Record<Kind, string> = { card: "cbf_cards", deck: "cbf_decks", flag: "cbf_flags", keyword: "cbf_custom_kw", rules: "cbf_rules" };
export const localKeys = () => Object.values(LOCAL_KEY);

interface Meta { h: string; ts: number; dirty: boolean; del?: boolean }
type MetaMap = Record<string, Meta>;
type Item = Record<string, unknown> & { id?: string };

// JSON แบบเรียงคีย์ (jsonb ของ Postgres สลับลำดับคีย์ได้ จึงต้องเทียบแบบไม่สนลำดับ)
export function stable(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null";
  if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
  const o = v as Record<string, unknown>;
  return "{" + Object.keys(o).sort().map(k => JSON.stringify(k) + ":" + stable(o[k])).join(",") + "}";
}
export function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `${s.length}:${(h >>> 0).toString(16)}`;
}

export interface SyncResult { pushed: number; pulled: number; changedLocal: boolean }

export function createSyncEngine(opts: { client: CloudClient; kv: KV; userId: string; now?: () => number }) {
  const { client, kv, userId } = opts;
  const now = opts.now ?? (() => Date.now());
  const metaKey = `cbf_sync_meta_${userId}`;
  const cursorKey = `cbf_sync_cursor_${userId}`;

  const readMeta = (): MetaMap => { try { return JSON.parse(kv.get(metaKey) ?? "{}") as MetaMap; } catch { return {}; } };
  const writeMeta = (m: MetaMap) => kv.set(metaKey, JSON.stringify(m));

  // ---- อ่าน/เขียนข้อมูลในเครื่องตามชนิด ----
  function readLocal(kind: Kind): Map<string, Item> {
    const out = new Map<string, Item>();
    let raw: unknown;
    try { raw = JSON.parse(kv.get(LOCAL_KEY[kind]) ?? "null"); } catch { raw = null; }
    if (kind === "rules") { if (raw && typeof raw === "object" && !Array.isArray(raw)) out.set("rules", raw as Item); return out; }
    if (Array.isArray(raw)) (raw as Item[]).forEach(it => { if (it && typeof it.id === "string") out.set(it.id, it); });
    return out;
  }
  function writeLocal(kind: Kind, items: Map<string, Item>) {
    if (kind === "rules") { const r = items.get("rules"); if (r) kv.set(LOCAL_KEY.rules, JSON.stringify(r)); else kv.remove(LOCAL_KEY.rules); return; }
    kv.set(LOCAL_KEY[kind], JSON.stringify([...items.values()]));
  }

  // ---- 1) ตรวจว่าในเครื่องมีอะไรเปลี่ยน/ถูกลบ เทียบกับครั้งที่ซิงก์ล่าสุด ----
  function detect(dirtyAt: number) {
    const meta = readMeta();
    const first = Object.keys(meta).length === 0 && !kv.get(cursorKey);
    // ครั้งแรกที่เชื่อมบัญชี: ข้อมูลเดิมในเครื่องถือว่าแก้ล่าสุดตอน "เปลี่ยนแปลงล่าสุดของเครื่อง" ไม่ใช่ตอนนี้ จะได้ไม่ทับของที่แก้ใหม่กว่าบนคลาวด์
    const baseTs = first ? Number(kv.get("cbf_last_change")) || dirtyAt : dirtyAt;
    for (const kind of KINDS) {
      const local = readLocal(kind);
      local.forEach((item, id) => {
        const key = `${kind}:${id}`;
        const h = hash(stable(item));
        const m = meta[key];
        if (!m) meta[key] = { h, ts: baseTs, dirty: true };
        else if (m.h !== h || m.del) meta[key] = { h, ts: baseTs, dirty: true };
      });
      for (const key of Object.keys(meta)) {
        if (!key.startsWith(kind + ":")) continue;
        const id = key.slice(kind.length + 1);
        if (!local.has(id) && !meta[key].del) meta[key] = { h: "", ts: dirtyAt, dirty: true, del: true };
      }
    }
    writeMeta(meta);
  }

  // ---- 2) ส่งที่เปลี่ยนขึ้นคลาวด์ (เป็นชุดเล็ก ๆ) ----
  async function push(): Promise<number> {
    const meta = readMeta();
    const cache: Partial<Record<Kind, Map<string, Item>>> = {};
    const pending: { key: string; item: CloudPush }[] = [];
    for (const [key, m] of Object.entries(meta)) {
      if (!m.dirty) continue;
      const kind = key.slice(0, key.indexOf(":")) as Kind;
      const id = key.slice(kind.length + 1);
      const local = (cache[kind] ??= readLocal(kind));
      if (m.del) pending.push({ key, item: { kind, item_id: id, data: null, deleted: true, updated_at: new Date(m.ts).toISOString() } });
      else { const it = local.get(id); if (it) pending.push({ key, item: { kind, item_id: id, data: it, deleted: false, updated_at: new Date(m.ts).toISOString() } }); }
    }
    let sent = 0;
    let batch: typeof pending = [];
    let size = 0;
    const flush = async () => {
      if (batch.length === 0) return;
      await client.push(batch.map(b => b.item));
      const fresh = readMeta();
      batch.forEach(b => { if (fresh[b.key] && fresh[b.key].ts === meta[b.key].ts && fresh[b.key].h === meta[b.key].h) fresh[b.key].dirty = false; });
      writeMeta(fresh);
      sent += batch.length; batch = []; size = 0;
    };
    for (const p of pending) {
      const sz = p.item.deleted ? 100 : stable(p.item.data).length;
      if (batch.length > 0 && (batch.length >= 20 || size + sz > 700_000)) await flush();
      batch.push(p); size += sz;
    }
    await flush();
    return sent;
  }

  // ---- 3) ดึงที่เปลี่ยนบนคลาวด์ลงมา ----
  async function pull(): Promise<{ pulled: number; changed: boolean }> {
    let cursor = kv.get(cursorKey) ?? "1970-01-01T00:00:00.000Z";
    const meta = readMeta();
    const locals: Partial<Record<Kind, Map<string, Item>>> = {};
    const touched = new Set<Kind>();
    let pulled = 0;
    let maxSynced = cursor;
    for (let page = 0; page < 60; page++) {
      const rows = await client.pull(cursor, 200);
      for (const row of rows) {
        if (row.synced_at > maxSynced) maxSynced = row.synced_at;
        const key = `${row.kind}:${row.item_id}`;
        const m = meta[key];
        const rowTs = Date.parse(row.updated_at);
        if (m && ((m.dirty && m.ts > rowTs) || (!m.dirty && m.ts >= rowTs))) continue; // ในเครื่องใหม่กว่า หรือเป็นของเดิมที่รู้อยู่แล้ว
        const local = (locals[row.kind] ??= readLocal(row.kind));
        if (row.deleted) {
          if (local.delete(row.item_id)) touched.add(row.kind);
          meta[key] = { h: "", ts: rowTs, dirty: false, del: true };
        } else if (row.data && typeof row.data === "object") {
          local.set(row.item_id, row.data as Item);
          touched.add(row.kind);
          meta[key] = { h: hash(stable(row.data)), ts: rowTs, dirty: false };
        } else continue;
        pulled++;
      }
      if (rows.length < 200) break;
      if (maxSynced === cursor) break; // ป้องกันวนไม่จบ
      cursor = maxSynced;
    }
    for (const kind of touched) writeLocal(kind, locals[kind]!);
    writeMeta(meta);
    kv.set(cursorKey, maxSynced);
    return { pulled, changed: touched.size > 0 };
  }

  async function sync(dirtyAt: number = now()): Promise<SyncResult> {
    detect(dirtyAt);
    const pushed = await push();
    const { pulled, changed } = await pull();
    return { pushed, pulled, changedLocal: changed };
  }

  function clearMeta() { kv.remove(metaKey); kv.remove(cursorKey); }
  return { sync, detect, push, pull, clearMeta };
}
