import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";

/* แชทสั้น ๆ + ปุ่มอีโมจิ ระหว่างเล่นออนไลน์
 * - ปุ่มลอยมุมขวาล่าง มีเลขข้อความที่ยังไม่อ่าน
 * - ข้อความที่เพิ่งมาขึ้นเป็นบอลลูนสั้น ๆ กลางจอ (อีโมจิล้วนจะใหญ่ขึ้น) แม้ปิดแผงแชทอยู่
 * - สไตล์เป็น inline ทั้งหมด ไม่ขึ้นกับ Tailwind
 */

export interface ChatMsg { id: number; from: "me" | "peer"; text: string; t: number }

export const QUICK_PHRASES = ["สวัสดี!", "ขอเวลาคิดแป๊บ", "ดีมาก!", "GG", "เล่นต่อได้เลย", "ขอย้อนหน่อยนะ", "รอแป๊บ เน็ตกระตุก", "ขอบคุณที่เล่นด้วย"];
export const EMOJIS = ["👍", "👏", "😂", "😮", "😭", "😡", "🔥", "🙏", "🤝", "❤️"];
export const MAX_CHAT_LEN = 80;

// อีโมจิล้วน (ไม่มีตัวอักษรอื่น) ให้แสดงตัวใหญ่
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\u200d|\ufe0f|\s){1,6}$/u;
export const isEmojiOnly = (t: string) => EMOJI_ONLY.test(t);
export const cleanChat = (t: string) => t.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_CHAT_LEN);

const SEND_COOLDOWN = 700; // ms กันกดรัว

interface Props { messages: ChatMsg[]; peerName: string; myName: string; onSend: (text: string) => void }

export function ChatPanel({ messages, peerName, myName, onSend }: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [seen, setSeen] = useState(0);        // จำนวนข้อความที่อ่านแล้ว
  const [toast, setToast] = useState<ChatMsg | null>(null);
  const lastSend = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const prevLen = useRef(messages.length);

  const unread = open ? 0 : messages.slice(seen).filter(m => m.from === "peer").length;

  // ข้อความใหม่: ขึ้นบอลลูน + เลื่อนลงล่างสุด
  useEffect(() => {
    if (messages.length > prevLen.current) {
      const m = messages[messages.length - 1];
      setToast(m);
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), isEmojiOnly(m.text) ? 3200 : 4500);
    }
    prevLen.current = messages.length;
    if (open) setSeen(messages.length);
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, open]);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  useEffect(() => { if (open) { setSeen(messages.length); setTimeout(() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight }), 30); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = (raw: string) => {
    const t = cleanChat(raw);
    if (!t) return;
    const now = Date.now();
    if (now - lastSend.current < SEND_COOLDOWN) return;
    lastSend.current = now;
    onSend(t);
    setText("");
  };

  const btn: React.CSSProperties = { border: "1px solid #475569", background: "#1e293b", color: "#e2e8f0", borderRadius: 999, padding: "4px 10px", fontSize: 12, cursor: "pointer" };

  return (
    <>
      <style>{`
        @keyframes chatToastIn { 0% { opacity: 0; transform: translate(-50%, 14px) scale(.85); } 12% { opacity: 1; transform: translate(-50%, 0) scale(1.05); } 20% { transform: translate(-50%, 0) scale(1); } 88% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -8px) scale(.98); } }
        @media (prefers-reduced-motion: reduce) { .chat-toast { animation: none !important; } }
      `}</style>

      {/* บอลลูนข้อความล่าสุด */}
      {toast && !open && (
        <div key={toast.id} className="chat-toast" style={{
          position: "fixed", left: "50%", top: toast.from === "peer" ? 70 : undefined, bottom: toast.from === "me" ? 150 : undefined, zIndex: 46,
          background: toast.from === "peer" ? "rgba(8,47,73,.94)" : "rgba(6,78,59,.94)", color: "#fff", border: `1px solid ${toast.from === "peer" ? "#38bdf8" : "#34d399"}`,
          borderRadius: 18, padding: isEmojiOnly(toast.text) ? "6px 18px" : "8px 16px", maxWidth: "min(86vw, 380px)", textAlign: "center", pointerEvents: "none",
          boxShadow: "0 8px 30px rgba(0,0,0,.5)", animation: `chatToastIn ${isEmojiOnly(toast.text) ? 3.2 : 4.5}s ease-out both`,
        }}>
          <div style={{ fontSize: 11, color: "#bae6fd", marginBottom: 2 }}>{toast.from === "peer" ? peerName : myName}</div>
          <div style={{ fontSize: isEmojiOnly(toast.text) ? 54 : 16, lineHeight: 1.25, fontWeight: isEmojiOnly(toast.text) ? 400 : 600, wordBreak: "break-word" }}>{toast.text}</div>
        </div>
      )}

      {/* ปุ่มลอย */}
      {!open && (
        <button type="button" onClick={() => setOpen(true)} title="แชท / อีโมจิ" aria-label="เปิดแชท"
          style={{ position: "fixed", right: 12, bottom: 96, zIndex: 45, width: 50, height: 50, borderRadius: 25, border: "1px solid #38bdf8", background: "rgba(8,47,73,.95)", color: "#e0f2fe", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", boxShadow: "0 4px 18px rgba(0,0,0,.5)" }}>
          <MessageCircle size={24} />
          {unread > 0 && <span style={{ position: "absolute", top: -4, right: -4, minWidth: 20, height: 20, padding: "0 5px", borderRadius: 10, background: "#ef4444", color: "#fff", fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>{unread > 9 ? "9+" : unread}</span>}
        </button>
      )}

      {/* แผงแชท */}
      {open && (
        <div style={{ position: "fixed", right: 10, bottom: 10, zIndex: 48, width: "min(350px, calc(100vw - 20px))", height: "min(520px, 74vh)", background: "#0f172a", color: "#e2e8f0", border: "1px solid #38bdf8", borderRadius: 16, display: "flex", flexDirection: "column", boxShadow: "0 12px 40px rgba(0,0,0,.6)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", borderBottom: "1px solid #1e293b" }}>
            <b style={{ fontSize: 15 }}>💬 แชทกับ {peerName}</b>
            <button type="button" onClick={() => setOpen(false)} aria-label="ปิดแชท" style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer" }}><X size={20} /></button>
          </div>

          <div ref={listRef} style={{ flex: 1, overflowY: "auto", padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
            {messages.length === 0 && <div style={{ color: "#64748b", fontSize: 13, textAlign: "center", marginTop: 24 }}>ยังไม่มีข้อความ ลองกดอีโมจิหรือข้อความสำเร็จรูปด้านล่าง</div>}
            {messages.map(m => (
              <div key={m.id} style={{ alignSelf: m.from === "me" ? "flex-end" : "flex-start", maxWidth: "82%" }}>
                <div style={{ fontSize: 10, color: "#64748b", textAlign: m.from === "me" ? "right" : "left" }}>{m.from === "me" ? myName : peerName}</div>
                <div style={{ background: m.from === "me" ? "#065f46" : "#1e3a5f", borderRadius: 12, padding: isEmojiOnly(m.text) ? "2px 10px" : "6px 11px", fontSize: isEmojiOnly(m.text) ? 30 : 14, wordBreak: "break-word" }}>{m.text}</div>
              </div>
            ))}
          </div>

          <div style={{ padding: "8px 10px 4px", borderTop: "1px solid #1e293b", display: "flex", flexWrap: "wrap", gap: 5 }}>
            {QUICK_PHRASES.map(p => <button type="button" key={p} style={btn} onClick={() => send(p)}>{p}</button>)}
          </div>
          <div style={{ padding: "4px 10px", display: "flex", flexWrap: "wrap", gap: 4 }}>
            {EMOJIS.map(e => <button type="button" key={e} onClick={() => send(e)} aria-label={`ส่ง ${e}`} style={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 10, width: 34, height: 34, fontSize: 20, cursor: "pointer" }}>{e}</button>)}
          </div>
          <form onSubmit={e => { e.preventDefault(); send(text); }} style={{ display: "flex", gap: 6, padding: "6px 10px 10px" }}>
            <input value={text} maxLength={MAX_CHAT_LEN} onChange={e => setText(e.target.value)} placeholder="พิมพ์ข้อความสั้น ๆ…"
              style={{ flex: 1, background: "#1e293b", border: "1px solid #475569", color: "#fff", borderRadius: 10, padding: "8px 10px", fontSize: 14, outline: "none" }} />
            <button type="submit" disabled={!text.trim()} aria-label="ส่ง" style={{ width: 42, borderRadius: 10, border: "none", background: text.trim() ? "#0284c7" : "#334155", color: "#fff", cursor: text.trim() ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center" }}><Send size={18} /></button>
          </form>
        </div>
      )}
    </>
  );
}
