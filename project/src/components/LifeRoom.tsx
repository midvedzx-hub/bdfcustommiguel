import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Clock, Copy, Crown, Lock, Settings, User, Users, WifiOff, X } from "lucide-react";
import { getPlayerName, savePlayerName } from "@/storage";
import {
  LifeNet, LR_COLORS, LR_MAX_PLAYERS, genRoomCode, lrReduce, newState, shownLife,
  type LREvent, type LRMsg, type LRPending, type LRPlayer, type LRState,
} from "@/game/liferoom";

/* Life Counter ออนไลน์ — หลายคน หลายเครื่อง ทุกคนกดได้ พร้อมชื่อ
 *  - เจ้าของห้องสร้างห้อง (รหัส 5 ตัว) เพื่อนใส่รหัส + ชื่อเพื่อเข้า (สูงสุด 8 คน)
 *  - แตะครึ่งซ้าย = ลด · แตะครึ่งขวา = เพิ่ม · กดค้างเพื่อต่อเนื่อง (เหมือน Life Counter เครื่องเดียว)
 *  - ทุกคนแตะ Life ของใครก็ได้ (เจ้าของห้องเลือกล็อก “แก้ได้เฉพาะของตัวเอง” ได้) ประวัติบอกว่าใครกดอะไร
 * สไตล์เขียนแบบ inline ทั้งหมด (ไม่ขึ้นกับ Tailwind)
 */

const PID_KEY = "cbf_lr_pid";
const HOST_KEY = "cbf_lr_host_v1";
const LAST_KEY = "cbf_lr_last_v1";
const fmtTime = (t: number) => new Date(t).toLocaleTimeString("th-TH", { hour12: false });

function myPid(): string {
  try {
    let p = localStorage.getItem(PID_KEY);
    if (!p) { p = "u" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3); localStorage.setItem(PID_KEY, p); }
    return p;
  } catch { return "u" + Math.random().toString(36).slice(2, 10); }
}

type Phase = "entry" | "play";
type Link = "ok" | "retry" | "lost";

export function LifeRoom({ onExit, pidOverride }: { onExit: () => void; pidOverride?: string }) {
  const [phase, setPhase] = useState<Phase>("entry");
  const [role, setRole] = useState<"host" | "guest">("host");
  const [st, setSt] = useState<LRState | null>(null);
  const [name, setName] = useState(getPlayerName());
  const [codeIn, setCodeIn] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [link, setLink] = useState<Link>("ok");
  const [tick, setTick] = useState(0);              // บังคับ render เมื่อ pending เปลี่ยน
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [toast, setToast] = useState("");
  const [copied, setCopied] = useState(false);

  const id = useRef(pidOverride ?? myPid()).current; // pidOverride ใช้ตอนทดสอบหลายคนในหน้าเดียวเท่านั้น
  const net = useRef(new LifeNet()).current;
  const stRef = useRef<LRState | null>(null);
  const roleRef = useRef<"host" | "guest">("host");
  const peerPid = useRef<Record<string, string>>({}); // เจ้าของห้อง: peerId -> pid
  const pending = useRef<LRPending[]>([]);
  const seq = useRef(0);
  const roomRef = useRef("");
  const nameRef = useRef(name);
  const retryTimer = useRef<number | undefined>(undefined);
  const leaving = useRef(false);
  const toastTimer = useRef<number | undefined>(undefined);

  nameRef.current = name;
  const say = (t: string) => { setToast(t); window.clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(""), 2200); };

  /* ---------- เจ้าของห้อง: ใช้เหตุการณ์ → กระจายสถานะ ---------- */
  const hostApply = useCallback((ev: LREvent): string | null => {
    const cur = stRef.current;
    if (!cur) return null;
    const r = lrReduce(cur, ev);
    if ("rejected" in r) return r.rejected;
    stRef.current = r;
    setSt(r);
    net.broadcast({ t: "state", state: r });
    try { localStorage.setItem(HOST_KEY, JSON.stringify({ code: r.room, hostId: id, state: r })); } catch { /* ignore */ }
    return null;
  }, [id, net]);

  const onHostMsg = useCallback((msg: LRMsg, from: string) => {
    if (msg.t === "join") {
      peerPid.current[from] = msg.pid;
      const rej = hostApply({ k: "join", pid: msg.pid, name: msg.name, color: msg.color });
      if (rej) { net.sendTo(from, { t: "reject", reason: rej }); return; }
      if (stRef.current) net.sendTo(from, { t: "state", state: stRef.current });
      return;
    }
    const pid = peerPid.current[from];
    if (!pid) return;
    if (msg.t === "delta") hostApply({ k: "delta", actor: pid, pid: msg.pid, d: msg.d, seq: msg.seq, now: Date.now() });
    else if (msg.t === "rename") hostApply({ k: "rename", pid, name: msg.name });
    else if (msg.t === "color") hostApply({ k: "color", pid, color: msg.color });
    else if (msg.t === "leave") hostApply({ k: "kick", pid });
  }, [hostApply, net]);

  /* ---------- ผู้เล่น: รับสถานะ + เชื่อมต่อใหม่อัตโนมัติ ---------- */
  const connectGuest = useCallback(async (code: string, nm: string, tries = 1): Promise<void> => {
    try {
      await net.join(code);
      setLink("ok");
      pending.current = []; // การกดที่ยังไม่ถึงเจ้าของห้องตอนหลุด ถือว่าหายไป (กันตัวเลขค้างเกิน)
      net.sendToHost({ t: "join", pid: id, name: nm });
    } catch (e) {
      if (leaving.current) return;
      if (tries >= 10) { setLink("lost"); return; }
      setLink("retry");
      retryTimer.current = window.setTimeout(() => connectGuest(code, nm, tries + 1), 2500);
      void e;
    }
  }, [id, net]);

  const onGuestMsg = useCallback((msg: LRMsg) => {
    if (msg.t === "state") {
      stRef.current = msg.state;
      setSt(msg.state);
      const ack = msg.state.acks[id] ?? 0;
      pending.current = pending.current.filter(p => p.seq > ack);
      setTick(x => x + 1);
    } else if (msg.t === "reject") {
      leaving.current = true; net.destroy();
      setErr(msg.reason); setPhase("entry");
    } else if (msg.t === "kicked") {
      leaving.current = true; net.destroy();
      setErr("เจ้าของห้องนำคุณออกจากห้อง"); setPhase("entry");
    }
  }, [id, net]);

  useEffect(() => () => { leaving.current = true; window.clearTimeout(retryTimer.current); window.clearTimeout(toastTimer.current); net.destroy(); }, [net]);

  /* ---------- เข้าห้อง / สร้างห้อง ---------- */
  async function createRoom(reuse?: { code: string; state: LRState }) {
    setBusy(true); setErr("");
    const nm = name.trim();
    savePlayerName(nm);
    try {
      const code = reuse?.code ?? genRoomCode();
      leaving.current = false;
      roleRef.current = "host"; setRole("host");
      peerPid.current = {};
      net.onMsg = onHostMsg;
      net.onClose = from => { const pid = peerPid.current[from]; if (pid) hostApply({ k: "offline", pid }); };
      await net.host(code);
      const base = reuse?.state
        ? { ...reuse.state, players: reuse.state.players.map(p => (p.id === id ? { ...p, online: true, name: nm || p.name } : { ...p, online: false })) }
        : newState(code, id, nm);
      roomRef.current = code;
      stRef.current = base; setSt(base);
      try { localStorage.setItem(HOST_KEY, JSON.stringify({ code, hostId: id, state: base })); } catch { /* ignore */ }
      setPhase("play");
    } catch (e) { setErr((e as Error).message); net.destroy(); }
    setBusy(false);
  }
  async function joinRoom() {
    const code = codeIn.trim().toUpperCase();
    if (code.length < 4) { setErr("ใส่รหัสห้องให้ครบ"); return; }
    setBusy(true); setErr("");
    const nm = name.trim() || "ผู้เล่น";
    savePlayerName(name.trim());
    try {
      leaving.current = false;
      roleRef.current = "guest"; setRole("guest");
      net.onMsg = (m) => onGuestMsg(m);
      net.onClose = () => {
        if (leaving.current) return;
        setLink("retry");
        retryTimer.current = window.setTimeout(() => connectGuest(code, nameRef.current.trim() || nm), 1500);
      };
      await net.join(code);
      roomRef.current = code;
      pending.current = []; seq.current = 0;
      net.sendToHost({ t: "join", pid: id, name: nm });
      try { localStorage.setItem(LAST_KEY, JSON.stringify({ code })); } catch { /* ignore */ }
      setLink("ok");
      setPhase("play");
    } catch (e) { setErr((e as Error).message); net.destroy(); }
    setBusy(false);
  }
  function leaveRoom() {
    leaving.current = true;
    window.clearTimeout(retryTimer.current);
    if (roleRef.current === "guest") net.sendToHost({ t: "leave", pid: id });
    setTimeout(() => net.destroy(), 150);
    stRef.current = null; setSt(null); setPhase("entry"); setShowSettings(false); setShowHistory(false);
  }

  /* ---------- กด Life ---------- */
  const delta = useCallback((pid: string, d: number) => {
    const cur = stRef.current;
    if (!cur) return;
    if (cur.lockOwn && pid !== id && id !== cur.hostId) { say("ห้องนี้ล็อกไว้: แก้ได้เฉพาะ Life ของตัวเอง"); return; }
    if (roleRef.current === "host") hostApply({ k: "delta", actor: id, pid, d, seq: 0, now: Date.now() });
    else {
      seq.current += 1;
      pending.current.push({ seq: seq.current, pid, d });
      net.sendToHost({ t: "delta", actor: id, pid, d, seq: seq.current });
      setTick(x => x + 1);
    }
    try { (navigator as Navigator & { vibrate?: (n: number) => boolean }).vibrate?.(8); } catch { /* ignore */ }
  }, [hostApply, id, net]);

  function changeMyName(n: string) {
    setName(n); savePlayerName(n);
    if (!n.trim()) return;
    if (roleRef.current === "host") hostApply({ k: "rename", pid: id, name: n });
    else net.sendToHost({ t: "rename", pid: id, name: n });
  }
  function changeMyColor(c: string) {
    if (roleRef.current === "host") hostApply({ k: "color", pid: id, color: c });
    else net.sendToHost({ t: "color", pid: id, color: c });
  }
  async function copyCode() {
    try { await navigator.clipboard.writeText(roomRef.current); setCopied(true); setTimeout(() => setCopied(false), 1400); } catch { /* ignore */ }
  }

  /* ---------- หน้าเข้าห้อง ---------- */
  if (phase === "entry" || !st) {
    let savedHost: { code: string; state: LRState } | null = null;
    try { const raw = JSON.parse(localStorage.getItem(HOST_KEY) ?? "null"); if (raw?.code && raw.state && raw.hostId === id) savedHost = raw; } catch { /* ignore */ }
    const card: React.CSSProperties = { background: "#0f172a", border: "1px solid #1e293b", borderRadius: 16, padding: 16, marginBottom: 14 };
    const input: React.CSSProperties = { background: "#020617", color: "#f1f5f9", border: "1px solid #334155", borderRadius: 10, padding: "11px 12px", fontSize: 16, outline: "none", width: "100%", boxSizing: "border-box" };
    const btn = (bg: string, dis = false): React.CSSProperties => ({ background: bg, color: "#fff", border: "none", borderRadius: 12, padding: "12px 16px", fontSize: 16, fontWeight: 700, cursor: dis ? "default" : "pointer", opacity: dis ? 0.5 : 1, width: "100%" });
    return (
      <div className="life-root" style={{ minHeight: "100vh", background: "radial-gradient(900px 500px at 50% -10%, rgba(92,172,159,.18), transparent 60%), #020617", color: "#f1f5f9", fontFamily: "'Noto Sans Thai','Noto Sans',sans-serif", padding: "14px 12px 40px" }}>
        <div style={{ maxWidth: 460, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
            <button onClick={onExit} style={{ background: "#1e293b", color: "#cbd5e1", border: "1px solid #334155", borderRadius: 10, padding: "9px 12px", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}><ArrowLeft size={16} /> กลับ</button>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>❤️ Life Counter ออนไลน์</h1>
          </div>
          <p style={{ color: "#94a3b8", fontSize: 14, margin: "0 0 14px" }}>เล่นกับเพื่อนหลายคนคนละเครื่อง ทุกคนกดแก้ Life ได้ พร้อมชื่อ — สูงสุด {LR_MAX_PLAYERS} คน</p>

          <section style={card}>
            <label style={{ fontSize: 13, color: "#94a3b8" }}>ชื่อของคุณ</label>
            <input value={name} maxLength={14} onChange={e => setName(e.target.value)} placeholder="เช่น ปอนด์" style={{ ...input, marginTop: 6 }} />
          </section>

          <section style={card}>
            <div style={{ fontWeight: 700, marginBottom: 10 }}>สร้างห้องใหม่</div>
            <button disabled={busy} onClick={() => createRoom()} style={btn("linear-gradient(135deg,#0d9488,#0ea5e9)", busy)}>🏠 สร้างห้อง</button>
            {savedHost && (
              <button disabled={busy} onClick={() => createRoom({ code: savedHost!.code, state: savedHost!.state })} style={{ ...btn("#334155", busy), marginTop: 8 }}>
                ↺ เปิดห้องเดิม {savedHost.code} ({savedHost.state.players.length} คน) ต่อ
              </button>
            )}
          </section>

          <section style={card}>
            <div style={{ fontWeight: 700, marginBottom: 10 }}>เข้าห้องของเพื่อน</div>
            <input value={codeIn} maxLength={5} onChange={e => setCodeIn(e.target.value.toUpperCase())} onKeyDown={e => { if (e.key === "Enter") joinRoom(); }}
              placeholder="รหัสห้อง 5 ตัว" style={{ ...input, textAlign: "center", letterSpacing: ".3em", fontSize: 22, fontWeight: 800, marginBottom: 10 }} />
            <button disabled={busy || codeIn.trim().length < 4} onClick={joinRoom} style={btn("linear-gradient(135deg,#a855f7,#ec4899)", busy || codeIn.trim().length < 4)}>🚪 เข้าห้อง</button>
          </section>

          {busy && <div style={{ textAlign: "center", color: "#94a3b8", fontSize: 14 }}>กำลังเชื่อมต่อ…</div>}
          {err && <div style={{ background: "#450a0a", border: "1px solid #b91c1c", color: "#fecaca", borderRadius: 12, padding: "10px 12px", fontSize: 14 }}>{err}</div>}
        </div>
      </div>
    );
  }

  /* ---------- หน้าเล่น ---------- */
  const players = st.players;
  const n = players.length;
  const cols = n <= 3 ? 1 : 2;
  const rows = Math.ceil(n / cols);
  const lifeOf = (p: LRPlayer) => shownLife(st, p.id, id, pending.current);
  const alive = players.filter(p => lifeOf(p) > 0);
  const winnerId = n >= 2 && alive.length === 1 ? alive[0].id : null;
  const iAmHost = st.hostId === id;
  void tick;

  const rbtn: React.CSSProperties = { width: 38, height: 38, borderRadius: 19, border: "1px solid rgba(255,255,255,.25)", background: "rgba(15,23,42,.85)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" };

  return (
    <div className="life-root" style={{ position: "fixed", inset: 0, zIndex: 100, background: "#000", display: "flex", flexDirection: "column", userSelect: "none", WebkitUserSelect: "none", touchAction: "manipulation", fontFamily: "'Noto Sans Thai',Helvetica,Arial,sans-serif" }} onContextMenu={e => e.preventDefault()}>
      {/* แถบด้านบน */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 8px", background: "#0b1220", color: "#e2e8f0", flexShrink: 0 }}>
        <button title="ออกจากห้อง" aria-label="ออกจากห้อง" onClick={() => { if (window.confirm("ออกจากห้องนี้?")) leaveRoom(); }} style={rbtn}><ArrowLeft size={18} /></button>
        <button onClick={copyCode} title="คัดลอกรหัสห้อง" style={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 10, color: "#fff", padding: "6px 10px", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, fontWeight: 800, letterSpacing: ".18em" }}>
          {st.room} <Copy size={13} color="#94a3b8" />
        </button>
        <span style={{ fontSize: 12, color: copied ? "#86efac" : "#94a3b8", display: "flex", alignItems: "center", gap: 4 }}><Users size={13} /> {copied ? "คัดลอกแล้ว" : `${n}/${LR_MAX_PLAYERS}`}</span>
        {link !== "ok" && <span style={{ fontSize: 12, color: "#fca5a5", display: "flex", alignItems: "center", gap: 4 }}><WifiOff size={13} /> {link === "retry" ? "กำลังต่อใหม่…" : "หลุด"}</span>}
        {link === "lost" && <button onClick={() => { leaving.current = false; connectGuest(roomRef.current, name.trim() || "ผู้เล่น"); }} style={{ ...rbtn, width: "auto", padding: "0 10px", fontSize: 12 }}>ต่อใหม่</button>}
        <span style={{ flex: 1 }} />
        <button title="ประวัติ" aria-label="ประวัติ" onClick={() => setShowHistory(true)} style={rbtn}><Clock size={17} /></button>
        <button title="ตั้งค่า" aria-label="ตั้งค่า" onClick={() => setShowSettings(true)} style={rbtn}><Settings size={17} /></button>
      </div>

      {/* แผงผู้เล่น */}
      <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gridAutoRows: "1fr" }}>
        {players.map(p => (
          <Panel key={p.id} p={p} life={lifeOf(p)} isMe={p.id === id} isHost={p.id === st.hostId} winner={winnerId === p.id} dead={lifeOf(p) <= 0}
            locked={st.lockOwn && p.id !== id && !iAmHost} rows={rows} cols={cols} onDelta={d => delta(p.id, d)} />
        ))}
      </div>

      {toast && <div style={{ position: "fixed", left: "50%", bottom: 22, transform: "translateX(-50%)", background: "rgba(15,23,42,.95)", color: "#fff", padding: "9px 16px", borderRadius: 999, fontSize: 14, zIndex: 120, border: "1px solid #475569" }}>{toast}</div>}

      {showSettings && (
        <Modal title="ตั้งค่าห้อง" onClose={() => setShowSettings(false)}>
          <Label>ชื่อและสีของคุณ</Label>
          <input value={name} maxLength={14} onChange={e => changeMyName(e.target.value)} placeholder="ชื่อ" style={fieldStyle} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
            {LR_COLORS.map(c => {
              const taken = players.some(p => p.id !== id && p.color === c);
              const mine = players.find(p => p.id === id)?.color === c;
              return <button key={c} disabled={taken} onClick={() => changeMyColor(c)} aria-label={`สี ${c}`} style={{ width: 30, height: 30, borderRadius: 15, background: c, border: mine ? "3px solid #fff" : "2px solid transparent", opacity: taken ? 0.25 : 1, cursor: taken ? "default" : "pointer" }} />;
            })}
          </div>

          <Label>ผู้เล่นในห้อง</Label>
          {players.map(p => (
            <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: "1px solid #1e293b", fontSize: 14 }}>
              <span style={{ width: 12, height: 12, borderRadius: 6, background: p.color }} />
              <span style={{ flex: 1 }}>{p.name}{p.id === id ? " (คุณ)" : ""}{p.id === st.hostId ? " 👑" : ""}</span>
              <span style={{ fontSize: 12, color: p.online ? "#86efac" : "#94a3b8" }}>{p.online ? "ออนไลน์" : "ออฟไลน์"}</span>
              {iAmHost && p.id !== id && <button onClick={() => { if (window.confirm(`นำ ${p.name} ออกจากห้อง?`)) { net.sendTo([...Object.entries(peerPid.current)].find(([, v]) => v === p.id)?.[0] ?? "", { t: "kicked" }); hostApply({ k: "kick", pid: p.id }); } }} style={{ background: "#7f1d1d", color: "#fff", border: "none", borderRadius: 8, padding: "4px 8px", cursor: "pointer", fontSize: 12 }}>นำออก</button>}
            </div>
          ))}

          <Label>{iAmHost ? "ตั้งค่า (เจ้าของห้อง)" : "ตั้งค่าห้อง (ดูได้อย่างเดียว)"}</Label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", opacity: iAmHost ? 1 : 0.6 }}>
            {[10, 20, 30, 40].map(v => <button key={v} disabled={!iAmHost} onClick={() => hostApply({ k: "settings", startLife: v })} style={chipStyle(st.startLife === v)}>{v}</button>)}
            <span style={{ fontSize: 12, color: "#94a3b8" }}>Life เริ่มต้น (กดเริ่มใหม่เพื่อใช้ค่านี้)</span>
          </div>
          <div style={{ marginTop: 10, opacity: iAmHost ? 1 : 0.6 }}>
            <button disabled={!iAmHost} onClick={() => hostApply({ k: "settings", lockOwn: !st.lockOwn })} style={chipStyle(st.lockOwn)}>{st.lockOwn ? "✔ " : ""}ล็อก: แก้ได้เฉพาะ Life ของตัวเอง</button>
          </div>
          {iAmHost && <button onClick={() => { if (window.confirm(`เริ่มใหม่ ทุกคนกลับมา Life ${st.startLife} และล้างประวัติ?`)) { hostApply({ k: "reset" }); setShowSettings(false); } }} style={{ marginTop: 16, width: "100%", padding: "10px 0", borderRadius: 10, border: "none", background: "#b91c1c", color: "#fff", fontWeight: 700, cursor: "pointer" }}>เริ่มใหม่ (Life {st.startLife})</button>}
          <button onClick={() => setShowSettings(false)} style={{ marginTop: 8, width: "100%", padding: "10px 0", borderRadius: 10, border: "none", background: "#0e7490", color: "#fff", fontWeight: 700, cursor: "pointer" }}>เสร็จสิ้น</button>
        </Modal>
      )}

      {showHistory && (
        <Modal title="ประวัติ Life (ใครกดอะไร)" onClose={() => setShowHistory(false)}>
          {st.history.length === 0 && <div style={{ color: "#94a3b8", textAlign: "center", padding: 24 }}>ยังไม่มีการเปลี่ยนแปลง</div>}
          {st.history.slice().reverse().map((h, i) => {
            const t = players.find(p => p.id === h.pid);
            const a = players.find(p => p.id === h.by);
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 2px", borderBottom: "1px solid #1e293b", fontSize: 14 }}>
                <span style={{ width: 10, height: 10, borderRadius: 5, background: t?.color ?? "#fff", flexShrink: 0 }} />
                <span style={{ color: "#94a3b8", fontSize: 12, width: 58 }}>{fmtTime(h.t)}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b>{a?.name ?? "?"}</b>{h.by !== h.pid ? <> → {t?.name ?? "?"}</> : <span style={{ color: "#94a3b8" }}> (ตัวเอง)</span>}
                </span>
                <b style={{ color: h.d > 0 ? "#86efac" : "#fca5a5", width: 40, textAlign: "right" }}>{h.d > 0 ? "+" : ""}{h.d}</b>
                <span style={{ width: 44, textAlign: "right" }}>→ {h.life}</span>
              </div>
            );
          })}
        </Modal>
      )}
    </div>
  );
}

const fieldStyle: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "9px 10px", borderRadius: 8, border: "1px solid #475569", background: "#1e293b", color: "#fff", fontSize: 15 };
const chipStyle = (on: boolean): React.CSSProperties => ({ padding: "6px 14px", borderRadius: 999, border: `1px solid ${on ? "#67e8f9" : "#475569"}`, background: on ? "#0e7490" : "#1e293b", color: "#fff", cursor: "pointer", fontSize: 14 });
const Label = ({ children }: { children: React.ReactNode }) => <div style={{ fontSize: 12, color: "#94a3b8", margin: "16px 0 6px" }}>{children}</div>;

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.78)", zIndex: 110, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onPointerDown={e => e.stopPropagation()}>
      <div style={{ background: "#0f172a", color: "#e2e8f0", border: "1px solid #334155", borderRadius: 16, padding: 18, width: "100%", maxWidth: 440, maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <b style={{ fontSize: 19 }}>{title}</b>
          <button type="button" onClick={onClose} aria-label="ปิด" style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer" }}><X size={22} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------- แผงผู้เล่น 1 คน (แตะซ้าย = ลด / แตะขวา = เพิ่ม / กดค้างต่อเนื่อง) ----------
function Panel({ p, life, isMe, isHost, winner, dead, locked, rows, cols, onDelta }: {
  p: LRPlayer; life: number; isMe: boolean; isHost: boolean; winner: boolean; dead: boolean; locked: boolean; rows: number; cols: number; onDelta: (d: number) => void;
}) {
  const [pressed, setPressed] = useState<-1 | 0 | 1>(0);
  const [bubble, setBubble] = useState<{ d: number; t: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const bubbleTimer = useRef<number | undefined>(undefined);
  const prevLife = useRef(life);
  const [flash, setFlash] = useState<0 | 1 | -1>(0);

  // Life เปลี่ยนจากคนอื่น: โชว์ผลต่างให้เห็นด้วย
  useEffect(() => {
    const d = life - prevLife.current;
    prevLife.current = life;
    if (d === 0) return;
    setFlash(d > 0 ? 1 : -1);
    const t = window.setTimeout(() => setFlash(0), 260);
    return () => window.clearTimeout(t);
  }, [life]);

  const step = (dir: 1 | -1) => {
    onDelta(dir);
    setBubble(b => ({ d: (b && Date.now() - b.t < 1400 ? b.d : 0) + dir, t: Date.now() }));
    window.clearTimeout(bubbleTimer.current);
    bubbleTimer.current = window.setTimeout(() => setBubble(null), 1400);
  };
  const stop = () => { window.clearTimeout(timer.current); setPressed(0); };
  const loop = (dir: 1 | -1, k: number) => { timer.current = window.setTimeout(() => { step(dir); loop(dir, k + 1); }, k < 8 ? 160 : 70); };
  const start = (dir: 1 | -1) => (e: React.PointerEvent) => {
    e.preventDefault();
    if (locked) { onDelta(dir); return; } // ให้ฝั่งหลักแสดงข้อความ “ล็อกอยู่”
    setPressed(dir);
    step(dir);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => loop(dir, 0), 420);
  };
  useEffect(() => () => { window.clearTimeout(timer.current); window.clearTimeout(bubbleTimer.current); }, []);

  const big = `min(${Math.floor(62 / rows)}vh, ${Math.floor(60 / cols)}vw)`;
  const ink = "rgba(0,0,0,.52)";
  const zone = (dir: 1 | -1): React.CSSProperties => ({ position: "absolute", top: 0, bottom: 0, width: "50%", [dir < 0 ? "left" : "right"]: 0, background: pressed === dir ? "rgba(0,0,0,.10)" : "transparent", transition: "background .08s", cursor: locked ? "not-allowed" : "pointer", WebkitTapHighlightColor: "transparent" } as React.CSSProperties);
  const glyph: React.CSSProperties = { position: "absolute", top: "50%", transform: "translateY(-50%)", width: `min(${Math.floor(26 / rows)}vh, 8vw)`, height: `min(${Math.floor(26 / rows)}vh, 8vw)`, pointerEvents: "none" };

  return (
    <div style={{ position: "relative", background: p.color, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", opacity: dead ? 0.7 : p.online ? 1 : 0.8, boxShadow: isMe ? "inset 0 0 0 4px rgba(255,255,255,.85)" : undefined, transition: "opacity .3s" }}>
      <div style={zone(-1)} onPointerDown={start(-1)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} />
      <div style={zone(1)} onPointerDown={start(1)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} />
      <svg viewBox="0 0 40 40" style={{ ...glyph, left: "7%" }} fill={ink}><rect x="3" y="17" width="34" height="6" rx="1" /></svg>
      <svg viewBox="0 0 40 40" style={{ ...glyph, right: "7%" }} fill={ink}><rect x="3" y="17" width="34" height="6" rx="1" /><rect x="17" y="3" width="6" height="34" rx="1" /></svg>

      <div style={{ position: "absolute", top: 6, left: 8, right: 8, display: "flex", alignItems: "center", gap: 6, pointerEvents: "none", color: ink, fontWeight: 700, fontSize: "min(2.6vh, 4vw)" }}>
        <User size={16} color={ink} fill={ink} />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
        {isMe && <span style={{ background: "rgba(255,255,255,.8)", color: "#111", borderRadius: 999, padding: "0 8px", fontSize: "0.78em" }}>คุณ</span>}
        {isHost && <span title="เจ้าของห้อง">👑</span>}
        {!p.online && <WifiOff size={15} color={ink} />}
        {locked && <Lock size={15} color={ink} />}
        <span style={{ flex: 1 }} />
        <Crown size={22} color={winner ? "#fcd34d" : "#fff"} fill={winner ? "#fcd34d" : "none"} strokeWidth={1.5} style={{ opacity: winner ? 1 : 0.55 }} />
      </div>

      <div key={life} className="lc-pop" style={{ position: "relative", pointerEvents: "none", textAlign: "center", lineHeight: 1, filter: flash === 1 ? "drop-shadow(0 0 14px #bbf7d0)" : flash === -1 ? "drop-shadow(0 0 14px #fecaca)" : undefined }}>
        <span style={{ fontSize: big, fontWeight: 700, color: "#000", WebkitTextStroke: "0.07em #f8ffe0", paintOrder: "stroke fill", letterSpacing: "-0.02em" } as React.CSSProperties}>{life}</span>
        {dead && <div style={{ position: "absolute", left: 0, right: 0, bottom: "-0.2em", fontSize: "min(4vh, 6vw)", fontWeight: 700, color: "#fff", textShadow: "0 2px 6px rgba(0,0,0,.6)" }}>💀 แพ้</div>}
      </div>

      {bubble && bubble.d !== 0 && (
        <div style={{ position: "absolute", bottom: "8%", left: "50%", transform: "translateX(-50%)", padding: "2px 14px", borderRadius: 999, background: "rgba(0,0,0,.45)", color: bubble.d > 0 ? "#bbf7d0" : "#fecaca", fontWeight: 700, fontSize: "min(4vh, 6vw)", pointerEvents: "none" }}>
          {bubble.d > 0 ? "+" : ""}{bubble.d}
        </div>
      )}
    </div>
  );
}
