import { kv } from "@/kv";
// ธีมสนาม (Playmat) ของผู้เล่น — ตกแต่งอย่างเดียว ไม่กระทบเกม · จำค่าไว้ในเครื่อง (localStorage)
// ใช้กับสนามฝั่งเราเท่านั้น เพื่อนที่เล่นด้วยยังเห็นสนามของเราเป็นแบบปกติ
export interface PlaymatPreset { id: string; name: string; css: (flagColor: string) => string; swatch: string }

const stripe = "repeating-linear-gradient(45deg, #9aa0ab 0 6px, #8d93a0 6px 12px)";

export const PLAYMAT_PRESETS: PlaymatPreset[] = [
  { id: "default", name: "ดั้งเดิม (ตามสีธง)", swatch: "linear-gradient(135deg,#9aa0ab,#6b7280)",
    css: c => `radial-gradient(ellipse at 50% 90%, ${c}55, transparent 60%), ${stripe}` },
  { id: "flag", name: "สีธงของเรา", swatch: "linear-gradient(135deg,#0ea5e9,#1e293b)",
    css: c => `radial-gradient(ellipse at 50% 80%, ${c}aa, transparent 70%), linear-gradient(180deg, #0f172a, #1e293b)` },
  { id: "dragon", name: "เปลวมังกร", swatch: "linear-gradient(135deg,#f97316,#7f1d1d)",
    css: () => "radial-gradient(ellipse at 50% 100%, #f97316aa, transparent 60%), radial-gradient(ellipse at 20% 20%, #dc262644, transparent 50%), linear-gradient(160deg,#450a0a,#1c0a0a)" },
  { id: "ocean", name: "มหาสมุทร", swatch: "linear-gradient(135deg,#22d3ee,#1e3a8a)",
    css: () => "radial-gradient(ellipse at 50% 100%, #22d3ee88, transparent 60%), repeating-linear-gradient(0deg, #ffffff10 0 2px, transparent 2px 14px), linear-gradient(180deg,#0c4a6e,#082f49)" },
  { id: "forest", name: "ป่าลึก", swatch: "linear-gradient(135deg,#4ade80,#14532d)",
    css: () => "radial-gradient(ellipse at 30% 30%, #4ade8044, transparent 55%), radial-gradient(ellipse at 70% 80%, #16a34a55, transparent 55%), linear-gradient(160deg,#14532d,#052e16)" },
  { id: "sakura", name: "ซากุระ", swatch: "linear-gradient(135deg,#f9a8d4,#9d174d)",
    css: () => "radial-gradient(circle at 20% 25%, #fbcfe8aa 0 3%, transparent 4%), radial-gradient(circle at 75% 35%, #fbcfe8aa 0 2.5%, transparent 3.5%), radial-gradient(circle at 45% 70%, #fbcfe899 0 3%, transparent 4%), linear-gradient(160deg,#831843,#500724)" },
  { id: "galaxy", name: "กาแล็กซี", swatch: "linear-gradient(135deg,#a78bfa,#0f0a2a)",
    css: () => "radial-gradient(circle at 15% 20%, #fff 0 0.6%, transparent 1%), radial-gradient(circle at 80% 30%, #fff 0 0.5%, transparent 0.9%), radial-gradient(circle at 60% 75%, #fff 0 0.6%, transparent 1%), radial-gradient(ellipse at 50% 50%, #7c3aed66, transparent 65%), linear-gradient(160deg,#1e1b4b,#030014)" },
  { id: "gold", name: "ทองหรู", swatch: "linear-gradient(135deg,#fde68a,#92400e)",
    css: () => "radial-gradient(ellipse at 50% 0%, #fde68a88, transparent 60%), repeating-linear-gradient(135deg, #78350f 0 10px, #92400e 10px 20px)" },
  { id: "mono", name: "มืดเรียบ", swatch: "linear-gradient(135deg,#374151,#030712)",
    css: () => "linear-gradient(180deg,#111827,#030712)" },
];

export interface PlaymatSettings { preset: string; custom: string; dim: number; share: boolean; showPeer: boolean; zoneAlpha: number; zoneLabels: boolean; zoneBorder: boolean } // share = ให้เพื่อนเห็นสนามเรา · showPeer = แสดงสนามที่เพื่อนตั้ง // dim 0-70 = ความมืดทับรูปเพื่อให้การ์ดอ่านง่าย
const KEY = "cbf_playmat";
const DEFAULT: PlaymatSettings = { preset: "default", custom: "", dim: 25, share: true, showPeer: true, zoneAlpha: 100, zoneLabels: true, zoneBorder: true };

// ช่องบนสนาม (ฮกเหลี่ยมมอนสเตอร์ เกจ เด็ค ดรอป เซ็ท แผงแฟลก/ไอเทม/บัดดี้ แถบพลังชีวิต): ปรับให้โปร่งใส/ซ่อนได้ เพื่อให้เห็นรูปสนามที่อัปโหลดไว้ — ตกแต่งอย่างเดียว ไม่กระทบเกม
// alpha 0-1 = ความทึบของพื้นช่อง · labels = แสดงป้ายชื่อช่อง (เกจ/ดรอป/เซ็ท/...) · border = แสดงเส้นขอบช่อง
export interface ZoneTheme { alpha: number; labels: boolean; border: boolean }
export const zoneThemeOf = (s: PlaymatSettings): ZoneTheme => ({ alpha: Math.min(1, Math.max(0, s.zoneAlpha / 100)), labels: s.zoneLabels, border: s.zoneBorder });
export const ZONE_PRESETS: { id: string; name: string; hint: string; v: Pick<PlaymatSettings, "zoneAlpha" | "zoneLabels" | "zoneBorder"> }[] = [
  { id: "solid", name: "ปกติ", hint: "ช่องทึบเหมือนเดิม", v: { zoneAlpha: 100, zoneLabels: true, zoneBorder: true } },
  { id: "glass", name: "โปร่งใส", hint: "พื้นช่องใส เห็นรูปสนาม แต่ยังมีเส้นขอบและป้ายชื่อบาง ๆ", v: { zoneAlpha: 12, zoneLabels: true, zoneBorder: true } },
  { id: "none", name: "ไม่แสดงเลย", hint: "ซ่อนพื้น เส้นขอบ และป้ายชื่อช่องทั้งหมด เหลือแต่การ์ด", v: { zoneAlpha: 0, zoneLabels: false, zoneBorder: false } },
];
// สีพื้นช่องตามความทึบ (alpha=1 เท่ากับสีเดิมทุกประการ: #3b4252 → #252a36, ขอบ #9f1d1d)
export const zoneFill = (a: number) => `linear-gradient(160deg, rgba(59,66,82,${a}), rgba(37,42,54,${a}))`;
export const zoneRim = (t: ZoneTheme) => (t.border ? `rgba(159,29,29,${Math.max(0.5, t.alpha)})` : "transparent");

function load(): PlaymatSettings {
  try {
    const raw = kv.getItem(KEY);
    if (!raw) return { ...DEFAULT };
    const o = JSON.parse(raw) as Partial<PlaymatSettings>;
    return {
      preset: typeof o.preset === "string" ? o.preset : "default",
      custom: typeof o.custom === "string" ? o.custom : "",
      dim: typeof o.dim === "number" ? Math.min(70, Math.max(0, o.dim)) : 25,
      share: o.share !== false,
      showPeer: o.showPeer !== false,
      zoneAlpha: typeof o.zoneAlpha === "number" && isFinite(o.zoneAlpha) ? Math.min(100, Math.max(0, o.zoneAlpha)) : 100,
      zoneLabels: o.zoneLabels !== false,
      zoneBorder: o.zoneBorder !== false,
    };
  } catch { return { ...DEFAULT }; }
}

let current = load();
const listeners = new Set<() => void>();
export function subscribePlaymat(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb); }; }
export function getPlaymat(): PlaymatSettings { return current; }

// คืน false ถ้าบันทึกไม่ได้ (เช่น รูปใหญ่เกินพื้นที่เก็บข้อมูลของเบราว์เซอร์) — ค่าที่ใช้ในหน้านี้ยังเปลี่ยนให้
export function setPlaymat(patch: Partial<PlaymatSettings>): boolean {
  current = { ...current, ...patch };
  let ok = true;
  try { kv.setItem(KEY, JSON.stringify(current)); } catch { ok = false; }
  listeners.forEach(f => f());
  return ok;
}

// CSS ของพื้นสนามฝั่งเรา (รูปที่อัปโหลดมาก่อน ถ้าไม่มีใช้ธีมที่เลือก)
export function playmatBackground(s: PlaymatSettings, flagColor: string): string {
  if (s.custom) {
    const d = (s.dim / 100).toFixed(2);
    return `linear-gradient(rgba(2,6,23,${d}), rgba(2,6,23,${d})), url("${s.custom}") center / cover no-repeat`;
  }
  const p = PLAYMAT_PRESETS.find(x => x.id === s.preset) ?? PLAYMAT_PRESETS[0];
  return p.css(flagColor);
}

// ---- ส่งสนามให้เพื่อนเห็น (ผู้เล่นหลายคน) ----
const IMG_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_WIRE_IMG = 600_000; // ตัวอักษร (~450KB) — รูปที่ใหญ่กว่านี้ไม่รับ

// ตรวจข้อมูลที่รับจากเพื่อน (ห้ามเชื่อ): ธีมต้องมีอยู่จริง รูปต้องเป็น data URL ของรูปภาพเท่านั้นและไม่ใหญ่เกิน
export function sanitizePlaymat(v: unknown): PlaymatSettings | null {
  if (!v || typeof v !== "object") return null;
  const o = v as { preset?: unknown; image?: unknown; dim?: unknown };
  const preset = typeof o.preset === "string" && PLAYMAT_PRESETS.some(p => p.id === o.preset) ? o.preset : "default";
  const image = typeof o.image === "string" && o.image.length <= MAX_WIRE_IMG && IMG_RE.test(o.image) ? o.image : "";
  const dim = typeof o.dim === "number" && isFinite(o.dim) ? Math.min(70, Math.max(0, o.dim)) : 25;
  return { preset, custom: image, dim, share: true, showPeer: true, zoneAlpha: 100, zoneLabels: true, zoneBorder: true };
}

// ย่อรูปสนามให้เล็กลงก่อนส่ง (ให้ส่งผ่านเน็ตได้เร็ว) — แคชไว้ไม่ย่อซ้ำ
const shrinkCache = new Map<string, string>();
export function shrinkDataUrl(src: string, maxDim = 720, quality = 0.72): Promise<string> {
  const hit = shrinkCache.get(src);
  if (hit) return Promise.resolve(hit);
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) { resolve(""); return; }
      ctx.drawImage(img, 0, 0, w, h);
      const out = canvas.toDataURL("image/jpeg", quality);
      shrinkCache.set(src, out);
      resolve(out.length <= MAX_WIRE_IMG ? out : "");
    };
    img.onerror = () => resolve("");
    img.src = src;
  });
}
