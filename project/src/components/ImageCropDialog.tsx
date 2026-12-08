import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCw, ZoomIn, ZoomOut, Check, X, Move, RefreshCcw } from "lucide-react";
import { kvMode } from "@/kv";

// ระดับความคมของรูปที่บันทึก (ด้านยาว px / คุณภาพ JPEG) — ใหญ่ขึ้น = คมขึ้นแต่กินพื้นที่มากขึ้น
const PRESETS = {
  std: { label: "มาตรฐาน", long: 600, q: 0.86 },
  hd: { label: "ชัด", long: 900, q: 0.9 },
  uhd: { label: "ชัดมาก", long: 1400, q: 0.93 },
} as const;
type PresetKey = keyof typeof PRESETS;
const PREF_KEY = "cbf_img_quality";
function loadPref(): PresetKey {
  try {
    const v = localStorage.getItem(PREF_KEY) as PresetKey | null;
    if (v && v in PRESETS) return kvMode() === "idb" ? v : "std";
  } catch { /* ignore */ }
  return kvMode() === "idb" ? "hd" : "std"; // พื้นที่เก็บใหญ่ (IndexedDB) ใช้ "ชัด" เป็นค่าเริ่มต้น
}

interface Props {
  src: string;                 // รูปต้นฉบับ (data URL)
  aspect: number;              // อัตราส่วนกรอบ กว้าง/สูง เช่น 63/88 = การ์ดแนวตั้ง
  title?: string;
  outLong?: number;            // บังคับความยาวด้านยาวของรูปที่บันทึก (px) — ไม่ใส่ = ตามระดับความคมที่เลือกในหน้าต่าง
  quality?: number;
  onDone: (dataUrl: string) => void;
  onCancel: () => void;
}

// หน้าต่างปรับรูปแบบ Discord: ลากรูปเพื่อเลือกตำแหน่ง · เลื่อนแถบ/ล้อเมาส์เพื่อซูม · หมุน 90° — กรอบคือส่วนที่จะถูกใช้เป็นรูปการ์ด
export function ImageCropDialog({ src, aspect, title = "ปรับรูป", outLong, quality, onDone, onCancel }: Props) {
  const [preset, setPreset] = useState<PresetKey>(loadPref);
  const [estKB, setEstKB] = useState<number | null>(null);
  const canHigh = kvMode() === "idb";
  const VW = 360, VH = 420, PAD = 24;
  const { FW, FH } = useMemo(() => {
    const maxW = VW - PAD * 2, maxH = VH - PAD * 2;
    let fw = maxW, fh = fw / aspect;
    if (fh > maxH) { fh = maxH; fw = fh * aspect; }
    return { FW: Math.round(fw), FH: Math.round(fh) };
  }, [aspect]);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [rot, setRot] = useState(0);            // 0..3 (x90°)
  const [zoom, setZoom] = useState(1);          // 1 = พอดีกรอบ (cover)
  const [off, setOff] = useState({ x: 0, y: 0 }); // ระยะเลื่อนของจุดกึ่งกลางรูปจากกึ่งกลางกรอบ (px หน้าจอ)
  const drag = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const im = new Image();
    im.onload = () => { imgRef.current = im; setNat({ w: im.naturalWidth, h: im.naturalHeight }); };
    im.onerror = () => setFailed(true);
    im.src = src;
  }, [src]);

  const dims = nat ? (rot % 2 ? { rw: nat.h, rh: nat.w } : { rw: nat.w, rh: nat.h }) : { rw: 1, rh: 1 };
  const base = Math.max(FW / dims.rw, FH / dims.rh);
  const s = base * zoom;
  const clamp = (o: { x: number; y: number }, z = zoom) => {
    const sc = base * z;
    const mx = Math.max(0, (dims.rw * sc - FW) / 2), my = Math.max(0, (dims.rh * sc - FH) / 2);
    return { x: Math.min(mx, Math.max(-mx, o.x)), y: Math.min(my, Math.max(-my, o.y)) };
  };
  const setZoomClamped = (z: number) => {
    const nz = Math.min(5, Math.max(1, z));
    setZoom(nz);
    setOff(o => clamp(o, nz));
  };
  const rotate = () => { setRot(r => (r + 1) % 4); setOff({ x: 0, y: 0 }); setZoom(1); };
  const reset = () => { setRot(0); setOff({ x: 0, y: 0 }); setZoom(1); };

  // วาดรูปที่จะบันทึก: ไม่ขยายเกินความละเอียดจริงของต้นฉบับ (ขยายแล้วไม่คมขึ้น เปลืองพื้นที่เปล่า ๆ) และย่อทีละครึ่งเพื่อให้ไม่แตก/ไม่เป็นรอย
  function render(pk: PresetKey): { url: string; srcLong: number; outLongPx: number } | null {
    const im = imgRef.current;
    if (!im || !nat) return null;
    const P = PRESETS[pk];
    const target = outLong ?? P.long;
    const k0 = aspect >= 1 ? target / FW : target / FH;      // px ที่ต้องการต่อ 1 px หน้าจอ
    const kNative = 1 / s;                                    // px ต้นฉบับ 1:1
    const k = Math.min(k0, kNative);
    const OW = Math.max(1, Math.round(FW * k)), OH = Math.max(1, Math.round(FH * k));
    const c = document.createElement("canvas");
    c.width = OW; c.height = OH;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, OW, OH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    // ย่อทีละครึ่งจนใกล้ขนาดปลายทาง (คุณภาพดีกว่าย่อทีเดียวมาก ๆ)
    const total = s * k; // สเกลจากต้นฉบับ -> ภาพที่บันทึก
    let cur: CanvasImageSource = im, cw = nat.w, ch = nat.h, curScale = 1;
    while (total < curScale * 0.5) {
      const nw = Math.max(1, Math.round(cw * 0.5)), nh = Math.max(1, Math.round(ch * 0.5));
      const t = document.createElement("canvas");
      t.width = nw; t.height = nh;
      const tctx = t.getContext("2d");
      if (!tctx) break;
      tctx.imageSmoothingQuality = "high";
      tctx.drawImage(cur, 0, 0, nw, nh);
      cur = t; cw = nw; ch = nh; curScale *= 0.5;
    }
    ctx.translate(OW / 2 + off.x * k, OH / 2 + off.y * k);
    ctx.rotate((rot * Math.PI) / 2);
    ctx.scale(total / curScale, total / curScale);
    ctx.drawImage(cur, -cw / 2, -ch / 2, cw, ch);
    let url = c.toDataURL("image/jpeg", quality ?? P.q);
    if (!url.startsWith("data:image/jpeg")) url = c.toDataURL(); // เบราว์เซอร์ไม่รองรับ JPEG (หายาก)
    return { url, srcLong: Math.round(Math.max(FW, FH) / s), outLongPx: Math.max(OW, OH) };
  }

  function apply() {
    const r = render(preset);
    if (!r) return;
    try { localStorage.setItem(PREF_KEY, preset); } catch { /* ignore */ }
    onDone(r.url);
  }

  // ประมาณขนาดไฟล์ + เตือนถ้าต้นฉบับความละเอียดต่ำ (คำนวณหลังหยุดขยับ 250 ms)
  const [info, setInfo] = useState<{ srcLong: number; outLongPx: number } | null>(null);
  useEffect(() => {
    if (!nat) return;
    const t = window.setTimeout(() => {
      const r = render(preset);
      if (r) { setEstKB(Math.round((r.url.length * 0.75) / 1024)); setInfo({ srcLong: r.srcLong, outLongPx: r.outLongPx }); }
    }, 250);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nat, preset, rot, zoom, off.x, off.y]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-[80] bg-black/80 flex items-center justify-center p-3" onClick={onCancel}>
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-[420px] overflow-hidden shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <h3 className="font-display font-bold text-lg">{title}</h3>
          <button onClick={onCancel} className="text-slate-400 hover:text-white p-1" title="ปิด (Esc)"><X size={20} /></button>
        </div>

        <div className="px-4 pt-4">
          <div
            className="relative mx-auto rounded-xl overflow-hidden bg-slate-950 touch-none select-none"
            style={{ width: VW, maxWidth: "100%", height: VH, cursor: drag.current ? "grabbing" : "grab" }}
            onPointerDown={e => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { px: e.clientX, py: e.clientY, ox: off.x, oy: off.y }; }}
            onPointerMove={e => { const d = drag.current; if (d) setOff(clamp({ x: d.ox + e.clientX - d.px, y: d.oy + e.clientY - d.py })); }}
            onPointerUp={() => { drag.current = null; }}
            onPointerCancel={() => { drag.current = null; }}
            onWheel={e => setZoomClamped(zoom * Math.exp(-e.deltaY * 0.0015))}
          >
            {failed && <div className="absolute inset-0 flex items-center justify-center text-rose-300 text-sm">เปิดรูปนี้ไม่ได้</div>}
            {nat && (
              <img
                src={src} alt="" draggable={false}
                style={{
                  position: "absolute", left: "50%", top: "50%", width: nat.w, height: nat.h, maxWidth: "none",
                  transform: `translate(-50%, -50%) translate(${off.x}px, ${off.y}px) rotate(${rot * 90}deg) scale(${s})`,
                  transformOrigin: "center", pointerEvents: "none",
                }}
              />
            )}
            {/* กรอบที่จะถูกใช้ + พื้นที่นอกกรอบมืดลง */}
            <div className="absolute pointer-events-none rounded-md"
              style={{ left: "50%", top: "50%", width: FW, height: FH, transform: "translate(-50%, -50%)", border: "2px solid #fff", boxShadow: "0 0 0 9999px rgba(2,6,23,.62)" }}>
              <div className="absolute inset-0" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.22) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.22) 1px, transparent 1px)", backgroundSize: `${FW / 3}px ${FH / 3}px` }} />
            </div>
            <div className="absolute left-2 bottom-2 text-[11px] text-white/80 bg-black/50 rounded px-2 py-0.5 pointer-events-none flex items-center gap-1"><Move size={11} /> ลากเพื่อเลื่อนรูป</div>
          </div>
        </div>

        <div className="px-5 pt-4 pb-2 flex items-center gap-3">
          <button onClick={() => setZoomClamped(zoom - 0.2)} className="text-slate-400 hover:text-white" title="ซูมออก"><ZoomOut size={18} /></button>
          <input type="range" min={1} max={5} step={0.01} value={zoom} onChange={e => setZoomClamped(parseFloat(e.target.value))} className="flex-1 accent-cyan-400" />
          <button onClick={() => setZoomClamped(zoom + 0.2)} className="text-slate-400 hover:text-white" title="ซูมเข้า"><ZoomIn size={18} /></button>
          <button onClick={rotate} className="text-slate-300 hover:text-white ml-1" title="หมุน 90°"><RotateCw size={19} /></button>
          <button onClick={reset} className="text-slate-300 hover:text-white" title="รีเซ็ต"><RefreshCcw size={17} /></button>
        </div>
        <p className="px-5 pb-2 text-[11px] text-slate-500">ส่วนที่อยู่ในกรอบสว่างคือรูปที่จะใช้ · เลื่อนแถบหรือหมุนล้อเมาส์เพื่อซูม</p>
        {outLong === undefined && (
          <div className="px-5 pb-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-slate-400">ความคม:</span>
              {(Object.keys(PRESETS) as PresetKey[]).map(k => {
                const disabled = k !== "std" && !canHigh;
                return (
                  <button key={k} disabled={disabled} onClick={() => setPreset(k)}
                    title={disabled ? "พื้นที่เก็บข้อมูลของเบราว์เซอร์นี้จำกัด ใช้ได้เฉพาะแบบมาตรฐาน" : `ด้านยาวสูงสุด ${PRESETS[k].long}px`}
                    className={`px-3 py-1 rounded-full text-xs border transition ${preset === k ? "bg-cyan-600 border-cyan-400 text-white" : "border-slate-600 text-slate-300 hover:border-slate-400"} disabled:opacity-35 disabled:cursor-not-allowed`}>
                    {PRESETS[k].label}
                  </button>
                );
              })}
              {estKB !== null && <span className="text-[11px] text-slate-500 ml-auto">ประมาณ {estKB >= 1024 ? (estKB / 1024).toFixed(1) + " MB" : estKB + " KB"}{info ? ` · ${info.outLongPx}px` : ""}</span>}
            </div>
            {info && info.srcLong < PRESETS[preset].long * 0.9 && (
              <p className="text-[11px] text-amber-300 mt-1.5">ต้นฉบับส่วนนี้มีความละเอียดแค่ ~{info.srcLong}px — ระบบเก็บตามความละเอียดจริง การขยายเพิ่มไม่ทำให้คมขึ้น (ลองซูมออก หรือใช้รูปต้นฉบับที่ใหญ่กว่า)</p>
            )}
          </div>
        )}

        <div className="flex gap-2 px-5 pb-5">
          <button onClick={onCancel} className="flex-1 py-2.5 bg-slate-700 hover:bg-slate-600 rounded-xl font-bold">ยกเลิก</button>
          <button onClick={apply} disabled={!nat} className="flex-1 py-2.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 rounded-xl font-bold flex items-center justify-center gap-1.5"><Check size={17} /> ใช้รูปนี้</button>
        </div>
      </div>
    </div>
  );
}
