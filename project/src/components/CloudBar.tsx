import { Cloud, CloudOff, LogOut, RefreshCw } from "lucide-react";
import { useCloud, signInWithDiscord, signOutCloud, syncNow } from "@/cloud/cloud";

/* แถบบัญชีคลาวด์ในหน้าแรก: ล็อกอิน Discord · สถานะซิงก์ · ซิงก์ตอนนี้ · ออกจากระบบ
 * ถ้าไม่ได้ตั้งค่า Supabase (VITE_SUPABASE_*) แถบนี้จะไม่แสดง */
const fmt = (t: number) => new Date(t).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });

export function CloudBar() {
  const c = useCloud();
  if (!c.configured) return null;

  if (!c.user) {
    return (
      <div className="panel flex flex-wrap items-center gap-3 px-4 py-3 mb-6" data-testid="cloud-bar">
        <Cloud size={20} className="text-sky-300 shrink-0" />
        <div className="text-sm text-slate-300 flex-1 min-w-[14rem]">
          <b className="text-white">บันทึกการ์ด / เด็คไว้บนเว็บ</b> ล็อกอินแล้วใช้ข้อมูลชุดเดียวกันได้ทุกเครื่อง
          {c.error && <div className="text-rose-300 text-xs mt-0.5">ล็อกอินไม่สำเร็จ: {c.error}</div>}
        </div>
        <button onClick={() => void signInWithDiscord()} disabled={!c.ready} className="btn btn-lg" style={{ background: "#5865F2", borderColor: "#7983f5", color: "#fff" }}>
          เข้าสู่ระบบด้วย Discord
        </button>
      </div>
    );
  }

  const label =
    c.status === "syncing" ? "กำลังซิงก์…" :
    c.status === "offline" ? "ออฟไลน์ — จะซิงก์เมื่อมีเน็ต" :
    c.status === "error" ? `ซิงก์ไม่สำเร็จ${c.error ? `: ${c.error}` : ""}` :
    c.lastSync ? `ซิงก์แล้ว · ${fmt(c.lastSync)}` : "พร้อมซิงก์";
  const bad = c.status === "error" || c.status === "offline";

  return (
    <div className="panel flex flex-wrap items-center gap-3 px-4 py-3 mb-6" data-testid="cloud-bar">
      {c.user.avatar ? <img src={c.user.avatar} alt="" className="w-9 h-9 rounded-full shrink-0" /> : <div className="w-9 h-9 rounded-full bg-indigo-500 shrink-0" />}
      <div className="flex-1 min-w-[12rem]">
        <div className="font-bold text-sm text-white leading-tight">{c.user.name}</div>
        <div className={`text-xs flex items-center gap-1 ${bad ? "text-amber-300" : "text-emerald-300"}`}>
          {bad ? <CloudOff size={12} /> : <Cloud size={12} />} <span data-testid="cloud-status">{label}</span>
        </div>
      </div>
      <button onClick={() => void syncNow()} disabled={c.status === "syncing"} className="btn" title="ซิงก์ตอนนี้">
        <RefreshCw size={14} className={c.status === "syncing" ? "animate-spin" : ""} /> ซิงก์ตอนนี้
      </button>
      <button onClick={() => void signOutCloud()} className="btn" title="ออกจากระบบ"><LogOut size={14} /> ออกจากระบบ</button>
    </div>
  );
}
