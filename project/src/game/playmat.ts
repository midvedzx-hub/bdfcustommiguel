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

export interface PlaymatSettings { preset: string; custom: string; dim: number } // dim 0-70 = ความมืดทับรูปเพื่อให้การ์ดอ่านง่าย
const KEY = "cbf_playmat";
const DEFAULT: PlaymatSettings = { preset: "default", custom: "", dim: 25 };

function load(): PlaymatSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT };
    const o = JSON.parse(raw) as Partial<PlaymatSettings>;
    return {
      preset: typeof o.preset === "string" ? o.preset : "default",
      custom: typeof o.custom === "string" ? o.custom : "",
      dim: typeof o.dim === "number" ? Math.min(70, Math.max(0, o.dim)) : 25,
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
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { ok = false; }
  listeners.forEach(f => f());
  return ok;
}

// CSS ของพื้นสนามฝั่งเรา (รูปที่อัปโหลดมาก่อน ถ้าไม่มีใช้ธีมที่เลือก)
export function playmatBackground(s: PlaymatSettings, flagColor: string): string {
  if (s.custom) {
    const d = (s.dim / 100).toFixed(2);
    return `linear-gradient(rgba(2,6,23,${d}), rgba(2,6,23,${d})), url(${s.custom}) center / cover no-repeat`;
  }
  const p = PLAYMAT_PRESETS.find(x => x.id === s.preset) ?? PLAYMAT_PRESETS[0];
  return p.css(flagColor);
}
