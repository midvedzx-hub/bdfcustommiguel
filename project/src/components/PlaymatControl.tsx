import { useEffect, useRef, useState } from "react";
import { Palette, Upload, RotateCcw } from "lucide-react";
import { compressImage } from "@/storage";
import { PLAYMAT_PRESETS, ZONE_PRESETS, getPlaymat, playmatBackground, setPlaymat, subscribePlaymat } from "@/game/playmat";

// เนื้อหาหมวด “สนาม” ในหน้าต่าง Customize: เปลี่ยนรูป/ธีมสนามฝั่งเรา (ตกแต่งอย่างเดียว)
export function PlaymatPanel() {
  const [, tick] = useState(0);
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => subscribePlaymat(() => tick(n => n + 1)), []);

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
    <div className="text-sm text-slate-100">
          <div className="flex items-center gap-2 mb-1 text-cyan-300 font-display font-bold"><Palette size={16} /> Customize — สนามของเรา</div>
          <div className="text-[11px] text-slate-400 mb-3">ตกแต่งอย่างเดียว ไม่กระทบเกม · ตอนเล่นกับเพื่อน เพื่อนจะเห็นสนามของเราด้วย (ปิดได้ด้านล่าง)</div>

          <div className="h-24 rounded-xl border border-slate-600 mb-3 flex items-end justify-start p-2 text-[11px] text-white/80" style={{ background: playmatBackground(s, "#22d3ee") }}>ตัวอย่างสนาม</div>

          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mb-3">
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

          {/* ช่องบนสนาม: ทำให้โปร่งใส/ซ่อน เพื่อไม่บังรูปสนาม */}
          <div className="mb-3 border-t border-slate-700 pt-3">
            <div className="text-xs font-bold text-slate-200 mb-1.5">ช่องบนสนาม (ฮกเหลี่ยมมอนสเตอร์ เกจ เด็ค ดรอป เซ็ท ฯลฯ)</div>
            <div className="grid grid-cols-3 gap-2 mb-2">
              {ZONE_PRESETS.map(z => {
                const on = s.zoneAlpha === z.v.zoneAlpha && s.zoneLabels === z.v.zoneLabels && s.zoneBorder === z.v.zoneBorder;
                return (
                  <button key={z.id} onClick={() => setPlaymat(z.v)} title={z.hint}
                    className={`rounded-lg border-2 px-2 py-1.5 text-[11px] text-white transition ${on ? "border-cyan-300 bg-cyan-900/40" : "border-slate-700 hover:border-slate-400 bg-slate-900/60"}`}>
                    <div className="font-bold">{z.name}</div>
                    <div className="text-[10px] text-slate-400 leading-tight">{z.hint}</div>
                  </button>
                );
              })}
            </div>
            <div className="flex justify-between text-xs text-slate-300 mb-1"><span>ความทึบของพื้นช่อง</span><span>{s.zoneAlpha}%{s.zoneAlpha === 0 ? " (ใสเต็ม)" : ""}</span></div>
            <input type="range" min={0} max={100} value={s.zoneAlpha} onChange={e => setPlaymat({ zoneAlpha: parseInt(e.target.value) })} className="w-full accent-cyan-400 mb-2" />
            <label className="flex items-center justify-between gap-2 text-xs text-slate-200 cursor-pointer mb-1">
              <span>แสดงเส้นขอบช่อง</span>
              <input type="checkbox" checked={s.zoneBorder} onChange={e => setPlaymat({ zoneBorder: e.target.checked })} />
            </label>
            <label className="flex items-center justify-between gap-2 text-xs text-slate-200 cursor-pointer">
              <span>แสดงป้ายชื่อช่อง (เกจ / ดรอป / เซ็ท / ไอเทม ...)</span>
              <input type="checkbox" checked={s.zoneLabels} onChange={e => setPlaymat({ zoneLabels: e.target.checked })} />
            </label>
            <div className="text-[10px] text-slate-500 mt-1.5">ตกแต่งอย่างเดียว ไม่กระทบเกม · ใช้กับสนามทั้งสองฝั่งบนหน้าจอของเรา · ช่องยังกดและลากการ์ดวางได้ตามเดิมแม้มองไม่เห็น</div>
          </div>

          <div className="space-y-2 mb-3 border-t border-slate-700 pt-3">
            <label className="flex items-center justify-between gap-2 text-xs text-slate-200 cursor-pointer">
              <span>ให้เพื่อนเห็นสนามของเรา</span>
              <input type="checkbox" checked={s.share} onChange={e => setPlaymat({ share: e.target.checked })} />
            </label>
            <label className="flex items-center justify-between gap-2 text-xs text-slate-200 cursor-pointer">
              <span>แสดงสนามที่เพื่อนตั้ง (ฝั่งศัตรู)</span>
              <input type="checkbox" checked={s.showPeer} onChange={e => setPlaymat({ showPeer: e.target.checked })} />
            </label>
          </div>

          {msg && <div className="text-xs text-amber-300 mb-2">{msg}</div>}
          <button onClick={() => { setPlaymat({ preset: "default", custom: "", dim: 25, zoneAlpha: 100, zoneLabels: true, zoneBorder: true }); setMsg(""); }} className="text-xs text-slate-400 hover:text-white flex items-center gap-1"><RotateCcw size={12} /> กลับเป็นค่าเริ่มต้น</button>
    </div>
  );
}
