import { useState } from "react";
import { Eye } from "lucide-react";
import { ScreenShell } from "@/components/ui";

// หน้าเข้าห้องแบบผู้ชม: ใส่รหัสห้อง 5 ตัวของเพื่อน (เจ้าของห้องต้องเปิดห้องและเริ่มเกมไว้) แล้วดูเกมได้แบบอ่านอย่างเดียว
export function SpectateJoin({ onBack, onJoin }: { onBack: () => void; onJoin: (room: string) => void }) {
  const [code, setCode] = useState("");
  const ok = code.trim().length >= 4;
  return (
    <ScreenShell title="ดูเพื่อนเล่น (Spectate)" subtitle="เข้าห้องของเพื่อนเพื่อดูเกมแบบอ่านอย่างเดียว" icon={Eye} accent="#38bdf8" onBack={onBack} maxW="max-w-xl">
      <div className="panel p-5 space-y-4">
        <p className="text-sm text-slate-300 leading-relaxed">
          ขอ <b className="text-sky-300">รหัสห้อง</b> จากเพื่อนที่เปิดห้องเล่นออนไลน์อยู่ (รหัส 5 ตัวที่มุมบนของหน้าเล่น) แล้วใส่ด้านล่าง
          คุณจะเห็นกระดาน การ์ดบนสนาม สุสาน Soul และ Battle Log แบบสด ๆ โดย <b>ไม่เห็นมือ เด็ค หรือการ์ด Set ที่คว่ำ</b> ของทั้งสองฝั่ง และกดอะไรในเกมไม่ได้
        </p>
        <div className="flex gap-2">
          <input
            value={code}
            onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
            onKeyDown={e => { if (e.key === "Enter" && ok) onJoin(code.trim()); }}
            placeholder="รหัสห้อง เช่น K7M2P"
            className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 font-mono tracking-widest text-lg focus:border-sky-500 outline-none"
            autoFocus
          />
          <button disabled={!ok} onClick={() => onJoin(code.trim())} className="btn btn-primary disabled:opacity-40"><Eye size={16} /> เข้าดู</button>
        </div>
        <p className="text-xs text-slate-500">ห้องหนึ่งมีผู้ชมได้พร้อมกันสูงสุด 8 คน · ถ้าเกมยังไม่เริ่ม จะเห็นเมื่อเจ้าของห้องกับเพื่อนเริ่มเล่น</p>
      </div>
    </ScreenShell>
  );
}
