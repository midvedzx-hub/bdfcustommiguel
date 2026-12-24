import { useEffect, useRef, useState } from "react";
import { Upload, Trash2, RotateCcw } from "lucide-react";
import { CARDBACK_PRESETS, cardBackSrc, getCardBack, setCardBack, subscribeCardBack, DEFAULT_CARDBACK } from "@/game/cardback";
import { Switch } from "@/components/ui";
import { CardView } from "@/components/CardView";
import { compressImage } from "@/storage";

// แท็บ "หลังการ์ด" ในหน้าต่าง Customize — เลือกลายสำเร็จรูป หรืออัปโหลดรูปของตัวเอง
export function CardBackPanel() {
  const [s, setS] = useState(getCardBack());
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => subscribeCardBack(() => setS({ ...getCardBack() })), []);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const img = await compressImage(f, 640, 0.85);
      if (!setCardBack({ custom: img })) setMsg("รูปใหญ่เกินพื้นที่เก็บข้อมูลของเบราว์เซอร์ ใช้ได้เฉพาะรอบนี้");
      else setMsg("");
    } catch { setMsg("เปิดรูปนี้ไม่ได้ ลองไฟล์อื่น"); }
  }

  const cur = cardBackSrc(s);
  return (
    <div className="space-y-5" data-testid="cardback-panel">
      <div className="flex gap-4 items-center flex-wrap">
        <div className="flex items-end" aria-label="ตัวอย่างหลังการ์ด">
          {[0, 1, 2].map(i => (
            <div key={i} style={{ transform: `rotate(${(i - 1) * 9}deg) translateY(${i === 1 ? 0 : 8}px)`, marginLeft: i ? -34 : 0, zIndex: i === 1 ? 2 : 1 }}>
              <CardView faceDown width="104px" back={cur} />
            </div>
          ))}
        </div>
        <div className="text-sm text-slate-400 flex-1 min-w-[12rem]">
          ลายนี้ใช้กับการ์ดคว่ำของเรา: เด็ค, ไพ่ในมือที่ศัตรูเห็น, กองเกจ และช่อง Set — ตกแต่งอย่างเดียว ไม่กระทบกติกา
        </div>
      </div>

      <div>
        <div className="text-xs font-bold text-slate-400 mb-2">ลายสำเร็จรูป</div>
        <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
          {CARDBACK_PRESETS.map(p => {
            const on = !s.custom && s.preset === p.id;
            return (
              <button key={p.id} data-preset={p.id} onClick={() => setCardBack({ preset: p.id, custom: "" })} className={`flex flex-col items-center gap-1.5 rounded-xl p-1.5 border transition ${on ? "border-cyan-400 bg-cyan-500/10" : "border-slate-700 hover:border-slate-500"}`}>
                <CardView faceDown width="70px" back={p.src} />
                <span className="text-[11px] text-slate-300">{p.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="text-xs font-bold text-slate-400 mb-2">รูปของคุณเอง</div>
        <div className="flex gap-2 flex-wrap items-center">
          <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={14} /> อัปโหลดรูปหลังการ์ด</button>
          {s.custom && <button className="btn btn-danger" onClick={() => { setCardBack({ custom: "" }); setMsg(""); }}><Trash2 size={14} /> เอารูปออก</button>}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
          <span className="text-[11px] text-slate-500">แนะนำรูปแนวตั้งสัดส่วนเท่าไพ่ (63:88) · ระบบย่อรูปให้เอง</span>
        </div>
        {msg && <p className="text-xs text-amber-300 mt-2">{msg}</p>}
      </div>

      <div className="space-y-3 border-t border-slate-800 pt-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <div><div className="text-slate-200">ให้เพื่อนเห็นลายหลังการ์ดของเรา</div><div className="text-[11px] text-slate-500">ตอนเล่นออนไลน์ เพื่อนจะเห็นไพ่คว่ำฝั่งเราเป็นลายนี้ (ปิด = เห็นลายเดิม)</div></div>
          <Switch on={s.share} onChange={v => setCardBack({ share: v })} />
        </div>
        <div className="flex items-center justify-between gap-3 text-sm">
          <div><div className="text-slate-200">เห็นลายหลังการ์ดของเพื่อน</div><div className="text-[11px] text-slate-500">ปิด = ไพ่คว่ำฝั่งเพื่อนใช้ลายเดิม</div></div>
          <Switch on={s.showPeer} onChange={v => setCardBack({ showPeer: v })} />
        </div>
        <button className="btn !text-xs" onClick={() => { setCardBack({ ...DEFAULT_CARDBACK }); setMsg(""); }}><RotateCcw size={13} /> รีเซ็ตเป็นค่าเริ่มต้น</button>
      </div>
    </div>
  );
}
