import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Palette, Sparkles, X, Layers } from "lucide-react";
import { PlaymatPanel } from "@/components/PlaymatControl";
import { CardBackPanel } from "@/components/CardBackPanel";

// ---- หน้าต่าง Customize ในเกม ----
// ปุ่มเดียวรวมทุกอย่างที่ปรับแต่งหน้าตาได้ — จะเพิ่มหมวดใหม่ในอนาคตให้เพิ่มรายการในลิสต์ด้านล่าง
// (ชื่อ · ไอคอน · เนื้อหา) แล้วจะขึ้นเป็นแท็บให้เอง ไม่ต้องแก้ส่วนอื่น
interface CustomizeSection { id: string; label: string; icon: ReactNode; render: () => ReactNode }

const SECTIONS: CustomizeSection[] = [
  { id: "playmat", label: "สนาม", icon: <Palette size={15} />, render: () => <PlaymatPanel /> },
  { id: "cardback", label: "หลังการ์ด", icon: <Layers size={15} />, render: () => <CardBackPanel /> },
  // ตัวอย่างหมวดที่จะเพิ่มภายหลัง: { id: "sleeve", label: "สลีฟการ์ด", icon: <Layers size={15} />, render: () => <SleevePanel /> }
];

export function CustomizeControl({ size = "sm" }: { size?: "sm" | "lg" }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(SECTIONS[0].id);

  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open]);

  const cur = SECTIONS.find(s => s.id === tab) ?? SECTIONS[0];

  return (
    <>
      {size === "lg" ? (
        <button onClick={() => setOpen(true)} title="Customize: ปรับแต่งหน้าตาเกม (สนาม ฯลฯ)" className="btn btn-lg">
          <Sparkles size={18} /> Customize
        </button>
      ) : (
        <button onClick={() => setOpen(true)} title="Customize: ปรับแต่งหน้าตาเกม (สนาม ฯลฯ)" className="btn !py-1.5 !px-2.5 !text-xs">
          <Sparkles size={14} /> <span className="hidden sm:inline">Customize</span>
        </button>
      )}
      {open && createPortal(
        <div className="fixed inset-0 bg-black/70 z-[60] flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div className="bg-slate-900 text-slate-100 border-2 border-cyan-600 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-700">
              <h3 className="font-display text-xl font-bold text-cyan-300 flex items-center gap-2"><Sparkles size={18} /> Customize</h3>
              <button onClick={() => setOpen(false)} className="p-1 hover:bg-slate-800 rounded-lg" title="ปิด (Esc)"><X size={18} /></button>
            </div>
            <div className="flex flex-1 min-h-0">
              <nav className="w-36 shrink-0 border-r border-slate-700 p-2 space-y-1 overflow-y-auto">
                {SECTIONS.map(s => (
                  <button key={s.id} onClick={() => setTab(s.id)}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left ${cur.id === s.id ? "bg-cyan-700/50 text-white font-semibold" : "text-slate-300 hover:bg-slate-800"}`}>
                    {s.icon} {s.label}
                  </button>
                ))}
              </nav>
              <div className="flex-1 min-w-0 p-5 overflow-y-auto">{cur.render()}</div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
