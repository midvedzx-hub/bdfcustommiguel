import { kv, kvMode } from "@/kv";
import { shrinkDataUrl } from "@/game/playmat";

// ลายหลังการ์ด (Card Back) — ตกแต่งอย่างเดียว ไม่กระทบเกม · จำค่าไว้ในเครื่อง
// ใช้กับการ์ดคว่ำของเรา (เด็ค มือ เกจ ช่อง Set) และเพื่อนที่เล่นด้วยจะเห็นลายนี้ถ้าเราเปิดแชร์
export interface CardBackPreset { id: string; name: string; src: string } // src = "" คือลายเดิมของเกม
export interface CardBackSettings {
  preset: string; custom: string; share: boolean; showPeer: boolean;
  customAnimated: boolean;  // รูปที่อัปโหลดเป็นไฟล์เคลื่อนไหว (GIF / WebP / APNG) — เก็บไฟล์เดิมไว้ ไม่ย่อ
  customStill: string;      // ภาพนิ่ง (เฟรมแรก) ของรูปเคลื่อนไหว ใช้เมื่อปิด "เล่นอนิเมชัน" เพื่อลดภาระเครื่อง
  animate: boolean;         // เล่นอนิเมชันของหลังการ์ด (ปิด = แสดงภาพนิ่ง)
}

const W = 630, H = 880;
const svg = (body: string) =>
  "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${W} ${H}' width='${W}' height='${H}'>${body}</svg>`);

function rng(seed: number) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }
const frame = (c1: string, c2: string) =>
  `<rect x='14' y='14' width='${W - 28}' height='${H - 28}' rx='34' fill='none' stroke='${c1}' stroke-width='10'/><rect x='34' y='34' width='${W - 68}' height='${H - 68}' rx='24' fill='none' stroke='${c2}' stroke-width='3' opacity='.8'/>`;

function stars() {
  const r = rng(7); let out = "";
  for (let i = 0; i < 90; i++) out += `<circle cx='${(r() * W).toFixed(0)}' cy='${(r() * H).toFixed(0)}' r='${(0.8 + r() * 2.6).toFixed(1)}' fill='#fff' opacity='${(0.35 + r() * 0.65).toFixed(2)}'/>`;
  return out;
}
function circuit() {
  const r = rng(21); let out = "";
  for (let i = 0; i < 26; i++) {
    const x = Math.round(r() * 14) * 45, y = Math.round(r() * 19) * 46, len = (2 + Math.round(r() * 3)) * 45;
    const h = r() > 0.5;
    out += `<path d='M${x} ${y} ${h ? `h${len} v46` : `v${len} h45`}' stroke='#22d3ee' stroke-width='5' fill='none' opacity='.55'/><circle cx='${x}' cy='${y}' r='8' fill='#67e8f9'/>`;
  }
  return out;
}
function snow() {
  let out = "";
  [[315, 440, 230], [150, 190, 90], [480, 700, 100], [140, 720, 70], [500, 170, 60]].forEach(([cx, cy, R]) => {
    for (let a = 0; a < 6; a++) out += `<line x1='${cx}' y1='${cy}' x2='${(cx + R * Math.cos((a * Math.PI) / 3)).toFixed(0)}' y2='${(cy + R * Math.sin((a * Math.PI) / 3)).toFixed(0)}' stroke='#e0f2fe' stroke-width='${Math.max(3, R / 24)}' stroke-linecap='round'/>`;
  });
  return out;
}
function leaves() {
  const r = rng(5); let out = "";
  for (let i = 0; i < 34; i++) {
    const x = r() * W, y = r() * H, a = r() * 360, s = 30 + r() * 46;
    out += `<ellipse cx='${x.toFixed(0)}' cy='${y.toFixed(0)}' rx='${(s * 0.36).toFixed(0)}' ry='${s.toFixed(0)}' transform='rotate(${a.toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})' fill='${r() > 0.5 ? "#16a34a" : "#15803d"}' opacity='${(0.35 + r() * 0.5).toFixed(2)}'/>`;
  }
  return out;
}

export const CARDBACK_PRESETS: CardBackPreset[] = [
  { id: "default", name: "ลายเดิม", src: "" },
  { id: "dragon", name: "มังกรเพลิง", src: svg(
    `<defs><radialGradient id='g' cx='50%' cy='45%' r='70%'><stop offset='0' stop-color='#7f1d1d'/><stop offset='1' stop-color='#1c0a0a'/></radialGradient></defs><rect width='${W}' height='${H}' fill='url(#g)'/>${frame("#f59e0b", "#fde68a")}<circle cx='315' cy='440' r='170' fill='none' stroke='#f59e0b' stroke-width='10'/><circle cx='315' cy='440' r='128' fill='#b91c1c' opacity='.8'/><path d='M315 330 C360 390 410 400 370 470 C350 510 380 540 315 560 C250 540 280 510 260 470 C220 400 270 390 315 330Z' fill='#fbbf24'/><path d='M315 390 C335 430 355 440 335 480 C325 500 335 515 315 525 C295 515 305 500 295 480 C275 440 295 430 315 390Z' fill='#fff7ed'/>`) },
  { id: "starry", name: "ราตรีดาว", src: svg(
    `<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#1e1b4b'/><stop offset='1' stop-color='#020617'/></linearGradient></defs><rect width='${W}' height='${H}' fill='url(#g)'/>${stars()}${frame("#a78bfa", "#c4b5fd")}<circle cx='315' cy='440' r='100' fill='#fde68a' opacity='.95'/><circle cx='350' cy='418' r='92' fill='#1e1b4b'/>`) },
  { id: "circuit", name: "วงจรไซเบอร์", src: svg(
    `<rect width='${W}' height='${H}' fill='#06141f'/>${circuit()}${frame("#22d3ee", "#67e8f9")}<rect x='235' y='360' width='160' height='160' rx='20' fill='#0e7490' stroke='#67e8f9' stroke-width='6'/><circle cx='315' cy='440' r='34' fill='#67e8f9'/>`) },
  { id: "royal", name: "ทองราชัน", src: svg(
    `<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#78350f'/><stop offset='1' stop-color='#1c1917'/></linearGradient></defs><rect width='${W}' height='${H}' fill='url(#g)'/>${frame("#fbbf24", "#fde68a")}<path d='M315 250 L345 410 L470 440 L345 470 L315 630 L285 470 L160 440 L285 410Z' fill='#fbbf24' stroke='#fef3c7' stroke-width='5'/><circle cx='315' cy='440' r='46' fill='#7c2d12' stroke='#fde68a' stroke-width='6'/>`) },
  { id: "rune", name: "รูนเวทมนตร์", src: svg(
    `<defs><radialGradient id='g' cx='50%' cy='50%' r='75%'><stop offset='0' stop-color='#581c87'/><stop offset='1' stop-color='#1e0a3c'/></radialGradient></defs><rect width='${W}' height='${H}' fill='url(#g)'/>${frame("#c084fc", "#e9d5ff")}<circle cx='315' cy='440' r='190' fill='none' stroke='#d8b4fe' stroke-width='7'/><circle cx='315' cy='440' r='150' fill='none' stroke='#c084fc' stroke-width='3' stroke-dasharray='14 12'/><path d='M315 270 L440 490 L190 490Z' fill='none' stroke='#e9d5ff' stroke-width='7'/><path d='M315 610 L190 390 L440 390Z' fill='none' stroke='#e9d5ff' stroke-width='7'/>`) },
  { id: "forest", name: "ป่าเขียว", src: svg(
    `<rect width='${W}' height='${H}' fill='#052e16'/>${leaves()}${frame("#4ade80", "#bbf7d0")}<circle cx='315' cy='440' r='96' fill='#14532d' stroke='#86efac' stroke-width='7'/><path d='M315 370 C355 410 355 470 315 510 C275 470 275 410 315 370Z' fill='#4ade80'/>`) },
  { id: "ice", name: "ผลึกน้ำแข็ง", src: svg(
    `<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#0c4a6e'/><stop offset='1' stop-color='#082f49'/></linearGradient></defs><rect width='${W}' height='${H}' fill='url(#g)'/>${snow()}${frame("#7dd3fc", "#e0f2fe")}`) },
];

export const DEFAULT_CARDBACK: CardBackSettings = { preset: "default", custom: "", share: true, showPeer: true, customAnimated: false, customStill: "", animate: true };

// ไฟล์เคลื่อนไหวของหลังการ์ด: การ์ดคว่ำโผล่หลายใบพร้อมกัน (เด็ค มือ เกจ Set ของสองฝั่ง) จึงจำกัดไฟล์ให้เล็กกว่ารูปการ์ดทั่วไป
export const MAX_BACK_ANIM_BYTES = (kvMode() === "idb" ? 8 : 1.5) * 1024 * 1024;
export const WARN_BACK_ANIM_BYTES = 3 * 1024 * 1024;
const isAnimMime = (src: string) => /^data:image\/(gif|webp|png|apng)/.test(src);
const KEY = "cbf_cardback";

function load(): CardBackSettings {
  try {
    const raw = kv.getItem(KEY);
    if (!raw) return { ...DEFAULT_CARDBACK };
    const o = JSON.parse(raw) as Partial<CardBackSettings>;
    return {
      preset: typeof o.preset === "string" && CARDBACK_PRESETS.some(p => p.id === o.preset) ? o.preset : "default",
      custom: typeof o.custom === "string" ? o.custom : "",
      share: o.share !== false,
      showPeer: o.showPeer !== false,
      customAnimated: o.customAnimated === true && typeof o.custom === "string" && isAnimMime(o.custom),
      customStill: typeof o.customStill === "string" ? o.customStill : "",
      animate: o.animate !== false,
    };
  } catch { return { ...DEFAULT_CARDBACK }; }
}

let current = load();
const listeners = new Set<() => void>();
export function subscribeCardBack(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb); }; }
export function getCardBack(): CardBackSettings { return current; }

// คืน false ถ้าบันทึกไม่ได้ (เช่น รูปใหญ่เกินพื้นที่เก็บข้อมูล) — ค่าที่ใช้ในหน้านี้ยังเปลี่ยนให้
export function setCardBack(patch: Partial<CardBackSettings>): boolean {
  current = { ...current, ...patch };
  let ok = true;
  try { kv.setItem(KEY, JSON.stringify(current)); } catch { ok = false; }
  listeners.forEach(f => f());
  return ok;
}

// รูปที่ใช้วาดหลังการ์ด: รูปอัปโหลดก่อน ถ้าไม่มีใช้ลายที่เลือก ("" = ลายเดิมของเกม)
export function cardBackSrc(s: Pick<CardBackSettings, "preset" | "custom"> & Partial<Pick<CardBackSettings, "customAnimated" | "customStill" | "animate">>): string {
  if (s.custom) return s.customAnimated && s.animate === false && s.customStill ? s.customStill : s.custom;
  return CARDBACK_PRESETS.find(p => p.id === s.preset)?.src ?? "";
}

// ---- ส่งลายหลังการ์ดให้เพื่อนเห็น ----
const IMG_RE = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const MAX_WIRE_IMG = 200_000;      // รูปนิ่งที่ย่อแล้ว
const MAX_WIRE_ANIM = 1_200_000;   // หลังการ์ดเคลื่อนไหวที่ส่งให้เพื่อน (ตัวอักษร base64 ≈ 0.9 MB) — ใหญ่กว่านี้ส่งเป็นภาพนิ่งแทน

// ตรวจข้อมูลที่รับจากเพื่อน (ห้ามเชื่อ): ลายต้องมีอยู่จริง รูปต้องเป็น data URL ของรูปภาพเท่านั้นและไม่ใหญ่เกิน
export function sanitizeCardBack(v: unknown): string | null {
  if (!v || typeof v !== "object") return null;
  const o = v as { preset?: unknown; image?: unknown };
  if (typeof o.image === "string" && o.image.length <= MAX_WIRE_ANIM && IMG_RE.test(o.image)) return o.image;
  const p = typeof o.preset === "string" ? CARDBACK_PRESETS.find(x => x.id === o.preset) : undefined;
  return p && p.src ? p.src : "";
}

export async function cardBackWire(s: CardBackSettings): Promise<{ preset: string; image?: string }> {
  if (!s.share) return { preset: "default" };
  // รูปเคลื่อนไหวเล็กพอ: ส่งไฟล์เดิมให้เพื่อนเห็นขยับด้วย · ใหญ่เกินจะส่งเป็นภาพนิ่ง (เฟรมแรก) เพื่อไม่ให้การเชื่อมต่อหนัก
  if (s.custom && s.customAnimated && s.custom.length <= MAX_WIRE_ANIM && IMG_RE.test(s.custom)) return { preset: s.preset, image: s.custom };
  const image = s.custom ? (s.customStill && s.customAnimated ? await shrinkDataUrl(s.customStill, 360, 0.8) : await shrinkDataUrl(s.custom, 360, 0.8)) : "";
  return image && image.length <= MAX_WIRE_IMG ? { preset: s.preset, image } : { preset: s.preset };
}

// ---- แสดงรูปหลังการ์ด ----
// รูปใหญ่ (โดยเฉพาะ GIF) ที่เป็น data URL: ใช้ 1 ก้อนข้อมูลต่อ 1 รูป (Blob URL) แล้วทุก <img> ที่โผล่พร้อมกันอ้างอิงก้อนเดียวกัน
// ไม่งั้นเบราว์เซอร์ต้องถอดรหัสไฟล์เดิมซ้ำทุกการ์ด (เด็ค/มือ/เกจ/Set ของสองฝั่งรวมกันหลายสิบใบ) จนเครื่องกระตุก
const BLOB_MIN_CHARS = 150_000;
const blobCache = new Map<string, string>(); // data URL -> blob URL (เรียงตามที่ใช้ล่าสุด)
const BLOB_CACHE_MAX = 6;
export function backImageUrl(src: string): string {
  if (!src || src.length < BLOB_MIN_CHARS || !src.startsWith("data:image/") || src.startsWith("data:image/svg")) return src;
  const hit = blobCache.get(src);
  if (hit) { blobCache.delete(src); blobCache.set(src, hit); return hit; }
  try {
    const comma = src.indexOf(",");
    const mime = src.slice(5, src.indexOf(";"));
    const bin = atob(src.slice(comma + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    blobCache.set(src, url);
    while (blobCache.size > BLOB_CACHE_MAX) {
      const oldest = blobCache.keys().next().value as string;
      const u = blobCache.get(oldest);
      blobCache.delete(oldest);
      if (u) setTimeout(() => URL.revokeObjectURL(u), 2000); // รอให้การ์ดที่ยังวาดอยู่เปลี่ยนไปใช้รูปใหม่ก่อน
    }
    return url;
  } catch { return src; }
}
