import { useEffect, useRef, useState } from "react";
import { Palette, Upload, RotateCcw } from "lucide-react";
import { compressImage } from "@/storage";
import { PLAYMAT_PRESETS, getPlaymat, setPlaymat, subscribePlaymat } from "@/game/playmat";

// ปุ่มเปลี่ยนรูป/ธีมสนามฝั่งเรา (ตกแต่งอย่างเดียว) — โผล่เป็นหน้าต่างเล็กใต้ปุ่ม
export function PlaymatControl() {
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);
  const [msg, setMsg] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => subscribePlaymat(() => tick(n => n + 1)), []);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const s = getPlaymat();

  async function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const img = await compressImage(f, 1280, 0.8);
      const ok = setPlaymat({ custom: img });
      setMsg(ok ? "" : "บันทึกรูปไม่ได้ (พื้นที่เก็บข้อมูลของเบราว์เซอร์เต็ม) ใช้ได้เฉพาะรอบนี้ — ลองลบรูปอื่นที่ไม่ใช้ก่อน");
    } catch { setMsg("เปิดรูปนี้ไม่ได้ ลองไฟล์อื่น"); }
  }

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(o => !o)} title="เปลี่ยนรูป/ธีมสนามของเรา (ตกแต่งอย่างเดียว)" className="btn !py-1.5 !px-2.5 !text-xs"><Palette size={14} /> <span className="hidden sm:inline">สนาม</span></button>
      {open && (
        <div className="absolute top-11 right-0 z-50 w-80 panel p-4 shadow-2xl text-sm text-slate-100" style={{ background: "rgba(10,15,30,.97)" }}>
          <div className="flex items-center gap-2 mb-1 text-cyan-300 font-display font-bold"><Palette size={16} /> สนามของเรา</div>
          <div className="text-[11px] text-slate-400 mb-3">ตกแต่งอย่างเดียว ไม่กระทบเกม · เห็นเฉพาะในเครื่องเรา (เพื่อนยังเห็นสนามเราแบบปกติ)</div>

          <div className="grid grid-cols-3 gap-2 mb-3">
            {PLAYMAT_PRESETS.map(p => {
              const on = !s.custom && s.preset === p.id;
              return (
                <button key={p.id} onClick={() => setPlaymat({ preset: p.id, custom: "" })} title={p.name}
                  className={`rounded-lg overflow-hidden border-2 text-[10px] text-white ${on ? "border-cyan-300" : "border-slate-700 hover:border-slate-400"}`}>
                  <div className="h-10" style={{ background: p.swatch }} />
                  <div className="px-1 py-0.5 bg-slate-900 truncate">{p.name}</div>
                </button>
              );
            })}
          </div>

          <div className="flex gap-2 mb-3">
            <button onClick={() => fileRef.current?.click()} className="btn !py-1.5 !text-xs flex-1 justify-center"><Upload size={13} /> {s.custom ? "เปลี่ยนรูปของเรา" : "อัปโหลดรูปเอง"}</button>
            {s.custom && <button onClick={() => { setPlaymat({ custom: "" }); setMsg(""); }} className="btn !py-1.5 !text-xs" title="เอารูปออก กลับไปใช้ธีม">เอารูปออก</button>}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickFile} />
          </div>

          {s.custom && (
            <div className="mb-3">
              <div className="flex justify-between text-xs text-slate-300 mb-1"><span>ความมืดทับรูป (ให้การ์ดอ่านง่าย)</span><span>{s.dim}%</span></div>
              <input type="range" min={0} max={70} value={s.dim} onChange={e => setPlaymat({ dim: parseInt(e.target.value) })} className="w-full accent-cyan-400" />
            </div>
          )}

          {msg && <div className="text-xs text-amber-300 mb-2">{msg}</div>}
          <button onClick={() => { setPlaymat({ preset: "default", custom: "", dim: 25 }); setMsg(""); }} className="text-xs text-slate-400 hover:text-white flex items-center gap-1"><RotateCcw size={12} /> กลับเป็นค่าเริ่มต้น</button>
        </div>
      )}
    </div>
  );
}
