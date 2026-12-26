import { useEffect, useRef, useState } from "react";
import { Upload, Trash2, RotateCcw, Film } from "lucide-react";
import { CARDBACK_PRESETS, cardBackSrc, getCardBack, setCardBack, subscribeCardBack, DEFAULT_CARDBACK, MAX_BACK_ANIM_BYTES, WARN_BACK_ANIM_BYTES } from "@/game/cardback";
import { shrinkDataUrl } from "@/game/playmat";
import { Switch } from "@/components/ui";
import { CardView } from "@/components/CardView";
import { compressImage, isAnimatedImage, fileToBase64, hasRoomFor } from "@/storage";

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
      // GIF / WebP / APNG ที่เคลื่อนไหวจริง: เก็บไฟล์เดิมไว้ให้ขยับได้ · รูปนิ่งย่อเป็น JPEG เหมือนเดิม
      const animated = /^image\/(gif|webp|png|apng)/.test(f.type) && f.size <= 64 * 1024 * 1024 && isAnimatedImage(new Uint8Array(await f.arrayBuffer()));
      if (animated) {
        const mb = (n: number) => (n / 1048576).toFixed(1);
        if (f.size > MAX_BACK_ANIM_BYTES) { setMsg(`ไฟล์เคลื่อนไหวขนาด ${mb(f.size)} MB ใหญ่เกินไปสำหรับหลังการ์ด (สูงสุด ${mb(MAX_BACK_ANIM_BYTES)} MB) — หลังการ์ดโผล่หลายใบพร้อมกัน ลองลดขนาด/จำนวนเฟรมของ GIF ก่อน`); return; }
        const data = await fileToBase64(f);
        if (!hasRoomFor(data.length + 80_000)) { setMsg("พื้นที่เก็บข้อมูลของเบราว์เซอร์เหลือไม่พอสำหรับรูปเคลื่อนไหวนี้ (ลองลบรูป/การ์ดเก่า หรือสำรองข้อมูลแล้วล้าง)"); return; }
        let still = "";
        try { still = await shrinkDataUrl(data, 640, 0.85); } catch { /* ไม่มีภาพนิ่งก็ยังเล่นอนิเมชันได้ */ }
        const saved = setCardBack({ custom: data, customAnimated: true, customStill: still, animate: true });
        setMsg(!saved ? "รูปใหญ่เกินพื้นที่เก็บข้อมูลของเบราว์เซอร์ ใช้ได้เฉพาะรอบนี้"
          : f.size > WARN_BACK_ANIM_BYTES ? `ใช้ไฟล์เคลื่อนไหวแล้ว (${mb(f.size)} MB) — ไฟล์ค่อนข้างใหญ่ ถ้าเครื่องกระตุกให้ปิด "เล่นอนิเมชัน" ด้านล่าง` : "");
        return;
      }
      const img = await compressImage(f, 640, 0.85);
      if (!setCardBack({ custom: img, customAnimated: false, customStill: "" })) setMsg("รูปใหญ่เกินพื้นที่เก็บข้อมูลของเบราว์เซอร์ ใช้ได้เฉพาะรอบนี้");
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
              <button key={p.id} data-preset={p.id} onClick={() => setCardBack({ preset: p.id, custom: "", customAnimated: false, customStill: "" })} className={`flex flex-col items-center gap-1.5 rounded-xl p-1.5 border transition ${on ? "border-cyan-400 bg-cyan-500/10" : "border-slate-700 hover:border-slate-500"}`}>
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
          {s.custom && <button className="btn btn-danger" onClick={() => { setCardBack({ custom: "", customAnimated: false, customStill: "" }); setMsg(""); }}><Trash2 size={14} /> เอารูปออก</button>}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
          <span className="text-[11px] text-slate-500">แนะนำรูปแนวตั้งสัดส่วนเท่าไพ่ (63:88) · รูปนิ่งระบบย่อให้เอง · รองรับ GIF เคลื่อนไหว (ไม่เกิน {(MAX_BACK_ANIM_BYTES / 1048576).toFixed(0)} MB)</span>
        </div>
        {s.custom && s.customAnimated && (
          <div className="mt-3 flex items-center justify-between gap-3 text-sm rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/5 px-3 py-2">
            <div><div className="text-slate-200 flex items-center gap-1.5"><Film size={14} className="text-fuchsia-300" /> รูปเคลื่อนไหว — เล่นอนิเมชัน</div><div className="text-[11px] text-slate-500">ปิด = แสดงภาพนิ่ง (เฟรมแรก) ช่วยให้เครื่องที่ช้าลื่นขึ้นตอนมีหลังการ์ดเยอะ ๆ</div></div>
            <Switch on={s.animate} onChange={v => setCardBack({ animate: v })} />
          </div>
        )}
        {msg && <p className="text-xs text-amber-300 mt-2">{msg}</p>}
      </div>

      <div className="space-y-3 border-t border-slate-800 pt-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <div><div className="text-slate-200">ให้เพื่อนเห็นลายหลังการ์ดของเรา</div><div className="text-[11px] text-slate-500">ตอนเล่นออนไลน์ เพื่อนจะเห็นไพ่คว่ำฝั่งเราเป็นลายนี้ (ปิด = เห็นลายเดิม) · GIF ที่ไม่ใหญ่เกิน ~0.9 MB ส่งให้เพื่อนเห็นขยับด้วย ใหญ่กว่านั้นเพื่อนเห็นเป็นภาพนิ่ง</div></div>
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
