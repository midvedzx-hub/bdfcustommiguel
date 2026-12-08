import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Clock, Crown, Maximize2, RotateCcw, Settings, User, Users, X } from "lucide-react";

import { kv } from "@/kv";
/* Life Counter เต็มจอ — ไว้ใช้เล่นจริงกับเพื่อน (ไม่เกี่ยวกับเกมในเว็บ)
 * - แตะครึ่งซ้าย = ลด · แตะครึ่งขวา = เพิ่ม · กดค้างเพื่อเพิ่ม/ลดต่อเนื่อง
 * - 2 ผู้เล่น: จอแบ่งบน/ล่าง ฝั่งบนกลับหัวไว้ให้คู่แข่งที่นั่งตรงข้ามอ่านได้
 * - ตั้งค่า: Life เริ่มต้น · ชื่อ/สีผู้เล่น · สั่น · กันจอดับ · เต็มจอ · ประวัติ
 * สไตล์เขียนแบบ inline ทั้งหมด จึงไม่ขึ้นกับ Tailwind
 */

interface LCPlayer { name: string; life: number; color: string }
interface LCLog { t: number; p: number; d: number; life: number }
interface LCState { players: LCPlayer[]; startLife: number; count: 1 | 2; haptic: boolean; wake: boolean; history: LCLog[] }

const KEY = "cbf_life_counter_v1";
const COLORS = ["#5cac9f", "#c9805f", "#7a8fd6", "#d1a840", "#b57acb", "#6bb06b", "#d96a7e", "#8a8f98"];
const MIN_LIFE = -99, MAX_LIFE = 999;

const defaults = (): LCState => ({
  players: [{ name: "ผู้เล่น 1", life: 10, color: COLORS[0] }, { name: "ผู้เล่น 2", life: 10, color: COLORS[1] }],
  startLife: 10, count: 2, haptic: true, wake: true, history: [],
});

function load(): LCState {
  try {
    const raw = JSON.parse(kv.getItem(KEY) ?? "null");
    if (raw && Array.isArray(raw.players) && raw.players.length >= 2) return { ...defaults(), ...raw };
  } catch { /* ใช้ค่าเริ่มต้น */ }
  return defaults();
}

const clamp = (n: number) => Math.max(MIN_LIFE, Math.min(MAX_LIFE, Math.round(n)));
const fmtTime = (t: number) => new Date(t).toLocaleTimeString("th-TH", { hour12: false });

export function LifeCounter({ onExit, onOnline }: { onExit: () => void; onOnline?: () => void }) {
  const [st, setSt] = useState<LCState>(load);
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => { try { kv.setItem(KEY, JSON.stringify(st)); } catch { /* ignore */ } }, [st]);

  // กันจอดับ (Screen Wake Lock) ขณะเปิดหน้านี้
  useEffect(() => {
    if (!st.wake) return;
    let lock: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    const ask = async () => {
      try {
        const nav = navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
        if (nav.wakeLock && document.visibilityState === "visible") { const l = await nav.wakeLock.request("screen"); if (cancelled) l.release(); else lock = l; }
      } catch { /* ไม่รองรับ/ถูกปฏิเสธ */ }
    };
    ask();
    const onVis = () => { if (document.visibilityState === "visible") ask(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { cancelled = true; document.removeEventListener("visibilitychange", onVis); lock?.release().catch(() => undefined); };
  }, [st.wake]);

  const change = useCallback((p: number, d: number) => {
    setSt(s => {
      const cur = s.players[p];
      const next = clamp(cur.life + d);
      if (next === cur.life) return s;
      const applied = next - cur.life;
      const now = Date.now();
      const hist = s.history.slice();
      const last = hist[hist.length - 1];
      // แตะรัว ๆ ของผู้เล่นเดียวกันภายใน 1.5 วินาที รวมเป็นรายการเดียว
      if (last && last.p === p && now - last.t < 1500) hist[hist.length - 1] = { t: now, p, d: last.d + applied, life: next };
      else hist.push({ t: now, p, d: applied, life: next });
      const players = s.players.map((pl, i) => (i === p ? { ...pl, life: next } : pl));
      return { ...s, players, history: hist.slice(-300) };
    });
    if (st.haptic) (navigator as Navigator & { vibrate?: (n: number) => boolean }).vibrate?.(8);
  }, [st.haptic]);

  const reset = () => setSt(s => ({ ...s, players: s.players.map(p => ({ ...p, life: s.startLife })), history: [] }));
  const confirmReset = () => { if (window.confirm(`เริ่มใหม่ ทุกคนกลับมา Life ${st.startLife} และล้างประวัติ?`)) reset(); };
  const fullscreen = () => { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); } catch { /* ignore */ } };

  const shown = st.players.slice(0, st.count);
  const dead = shown.map(p => p.life <= 0);
  // ผู้ชนะ: มี 2 คนและอีกฝั่ง Life ≤ 0 (และตัวเองยังเหลือ)
  const winner = (i: number) => st.count === 2 && dead[1 - i] && !dead[i];

  const seam: React.CSSProperties = st.count === 2
    ? { position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", display: "flex", gap: 8 }
    : { position: "absolute", right: 12, top: 12, display: "flex", gap: 8 };

  return (
    <div className="life-root" style={{ position: "fixed", inset: 0, zIndex: 100, background: "#000", display: "flex", flexDirection: "column", userSelect: "none", WebkitUserSelect: "none", touchAction: "manipulation", fontFamily: "Helvetica, Arial, sans-serif" }}
      onContextMenu={e => e.preventDefault()}>
      {shown.map((pl, i) => (
        <Panel key={i} player={pl} compact={st.count === 2} flipped={st.count === 2 && i === 0} winner={winner(i)} dead={dead[i]}
          onDelta={d => change(i, d)} />
      ))}

      <div style={seam}>
        <RoundBtn title="กลับเมนู" onClick={onExit}><ArrowLeft size={18} /></RoundBtn>
        <RoundBtn title="ตั้งค่า" onClick={() => setShowSettings(true)}><Settings size={18} /></RoundBtn>
        <RoundBtn title="ประวัติ" onClick={() => setShowHistory(true)}><Clock size={18} /></RoundBtn>
        {onOnline && <RoundBtn title="Life Counter ออนไลน์ (หลายเครื่อง/หลายคน)" onClick={onOnline}><Users size={18} /></RoundBtn>}
        <RoundBtn title="เริ่มใหม่" onClick={confirmReset}><RotateCcw size={18} /></RoundBtn>
      </div>

      {showSettings && <SettingsModal st={st} setSt={setSt} onClose={() => setShowSettings(false)} onReset={() => { reset(); setShowSettings(false); }} onFullscreen={fullscreen} />}
      {showHistory && <HistoryModal st={st} onClose={() => setShowHistory(false)} />}
    </div>
  );
}

function RoundBtn({ children, onClick, title }: { children: React.ReactNode; onClick: () => void; title: string }) {
  return (
    <button type="button" title={title} aria-label={title} onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); onClick(); }}
      style={{ width: 40, height: 40, borderRadius: 20, border: "1px solid rgba(255,255,255,.25)", background: "rgba(15,23,42,.82)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", backdropFilter: "blur(4px)" }}>
      {children}
    </button>
  );
}

// ---------- แผงผู้เล่น 1 คน ----------
function Panel({ player, compact, flipped, winner, dead, onDelta }: { player: LCPlayer; compact: boolean; flipped: boolean; winner: boolean; dead: boolean; onDelta: (d: number) => void }) {
  const [pressed, setPressed] = useState<-1 | 0 | 1>(0);
  const [bubble, setBubble] = useState<{ d: number; t: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const bubbleTimer = useRef<number | undefined>(undefined);

  const step = (dir: 1 | -1) => {
    onDelta(dir);
    setBubble(b => ({ d: (b && Date.now() - b.t < 1400 ? b.d : 0) + dir, t: Date.now() }));
    window.clearTimeout(bubbleTimer.current);
    bubbleTimer.current = window.setTimeout(() => setBubble(null), 1400);
  };
  const stop = () => { window.clearTimeout(timer.current); setPressed(0); };
  const loop = (dir: 1 | -1, n: number) => { timer.current = window.setTimeout(() => { step(dir); loop(dir, n + 1); }, n < 8 ? 160 : 70); };
  const start = (dir: 1 | -1) => (e: React.PointerEvent) => {
    e.preventDefault();
    setPressed(dir);
    step(dir);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => loop(dir, 0), 420); // กดค้างแล้วเริ่มเพิ่ม/ลดต่อเนื่อง
  };
  useEffect(() => () => { window.clearTimeout(timer.current); window.clearTimeout(bubbleTimer.current); }, []);

  const size = compact ? "min(36vh, 50vw)" : "min(64vh, 52vw)";
  const ink = "rgba(0,0,0,.52)";
  const zone = (dir: 1 | -1): React.CSSProperties => ({
    position: "absolute", top: 0, bottom: 0, width: "50%", [dir < 0 ? "left" : "right"]: 0,
    background: pressed === dir ? "rgba(0,0,0,.10)" : "transparent", transition: "background .08s", cursor: "pointer", WebkitTapHighlightColor: "transparent",
  } as React.CSSProperties);
  const glyph: React.CSSProperties = { position: "absolute", top: "50%", transform: "translateY(-50%)", width: "min(8vw, 10vh)", height: "min(8vw, 10vh)", pointerEvents: "none" };

  return (
    <div style={{ flex: 1, position: "relative", background: player.color, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", transform: flipped ? "rotate(180deg)" : undefined, opacity: dead ? 0.72 : 1, transition: "opacity .3s" }}>
      {/* โซนแตะ */}
      <div style={zone(-1)} onPointerDown={start(-1)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} />
      <div style={zone(1)} onPointerDown={start(1)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} />

      {/* เครื่องหมาย − / + */}
      <svg viewBox="0 0 40 40" style={{ ...glyph, left: "9%" }} fill={ink}><rect x="3" y="17" width="34" height="6" rx="1" /></svg>
      <svg viewBox="0 0 40 40" style={{ ...glyph, right: "9%" }} fill={ink}><rect x="3" y="17" width="34" height="6" rx="1" /><rect x="17" y="3" width="6" height="34" rx="1" /></svg>

      {/* มงกุฎ: ผู้ชนะจะเป็นสีทอง */}
      <div style={{ position: "absolute", top: compact ? "3%" : "2%", left: "50%", transform: "translateX(-50%)", pointerEvents: "none" }}>
        <Crown size={compact ? 34 : 48} color={winner ? "#fcd34d" : "#fff"} fill={winner ? "#fcd34d" : "none"} strokeWidth={1.5} style={{ opacity: winner ? 1 : 0.8 }} />
      </div>

      {/* ตัวเลข Life */}
      <div key={player.life} className="lc-pop" style={{ position: "relative", pointerEvents: "none", textAlign: "center", lineHeight: 1 }}>
        <span style={{ fontSize: size, fontWeight: 700, color: "#000", WebkitTextStroke: "0.07em #f8ffe0", paintOrder: "stroke fill", letterSpacing: "-0.02em" } as React.CSSProperties}>{player.life}</span>
        {dead && <div style={{ position: "absolute", left: 0, right: 0, bottom: "-0.25em", fontSize: "min(5vh, 7vw)", fontWeight: 700, color: "#fff", textShadow: "0 2px 6px rgba(0,0,0,.6)" }}>💀 แพ้</div>}
      </div>

      {/* ผลต่างที่เพิ่ง เพิ่ม/ลด */}
      {bubble && bubble.d !== 0 && (
        <div style={{ position: "absolute", top: compact ? "14%" : "16%", left: "50%", transform: "translateX(-50%)", padding: "2px 14px", borderRadius: 999, background: "rgba(0,0,0,.45)", color: bubble.d > 0 ? "#bbf7d0" : "#fecaca", fontWeight: 700, fontSize: "min(5vh, 7vw)", pointerEvents: "none" }}>
          {bubble.d > 0 ? "+" : ""}{bubble.d}
        </div>
      )}

      {/* ชื่อผู้เล่น */}
      <div style={{ position: "absolute", bottom: compact ? "3%" : "2.5%", left: "50%", transform: "translateX(-50%)", display: "flex", alignItems: "center", gap: 6, color: ink, fontWeight: 700, fontSize: "min(3vh, 4.5vw)", pointerEvents: "none", whiteSpace: "nowrap" }}>
        <User size={compact ? 22 : 30} color={ink} fill={ink} /> {player.name}
      </div>
    </div>
  );
}

// ---------- ตั้งค่า ----------
function SettingsModal({ st, setSt, onClose, onReset, onFullscreen }: { st: LCState; setSt: React.Dispatch<React.SetStateAction<LCState>>; onClose: () => void; onReset: () => void; onFullscreen: () => void }) {
  const chip = (on: boolean): React.CSSProperties => ({ padding: "6px 14px", borderRadius: 999, border: `1px solid ${on ? "#67e8f9" : "#475569"}`, background: on ? "#0e7490" : "#1e293b", color: "#fff", cursor: "pointer", fontSize: 14 });
  const label: React.CSSProperties = { fontSize: 12, color: "#94a3b8", margin: "14px 0 6px" };
  const row: React.CSSProperties = { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" };
  const setPlayer = (i: number, patch: Partial<LCPlayer>) => setSt(s => ({ ...s, players: s.players.map((p, k) => (k === i ? { ...p, ...patch } : p)) }));
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.78)", zIndex: 110, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onPointerDown={e => e.stopPropagation()}>
      <div style={{ background: "#0f172a", color: "#e2e8f0", border: "1px solid #334155", borderRadius: 16, padding: 20, width: "100%", maxWidth: 460, maxHeight: "92vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <b style={{ fontSize: 20 }}>ตั้งค่า Life Counter</b>
          <button type="button" onClick={onClose} aria-label="ปิด" style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer" }}><X size={22} /></button>
        </div>

        <div style={label}>จำนวนผู้เล่น</div>
        <div style={row}>
          <button type="button" style={chip(st.count === 1)} onClick={() => setSt(s => ({ ...s, count: 1 }))}>1 คน (เต็มจอ)</button>
          <button type="button" style={chip(st.count === 2)} onClick={() => setSt(s => ({ ...s, count: 2 }))}>2 คน (แบ่งบน/ล่าง)</button>
        </div>

        <div style={label}>Life เริ่มต้น (กด “เริ่มใหม่” เพื่อใช้ค่านี้)</div>
        <div style={row}>
          {[10, 20, 30, 40].map(n => <button type="button" key={n} style={chip(st.startLife === n)} onClick={() => setSt(s => ({ ...s, startLife: n }))}>{n}</button>)}
          <input type="number" min={1} max={999} value={st.startLife} onChange={e => setSt(s => ({ ...s, startLife: Math.max(1, Math.min(999, parseInt(e.target.value) || 1)) }))}
            style={{ width: 80, padding: "6px 10px", borderRadius: 8, border: "1px solid #475569", background: "#1e293b", color: "#fff", fontSize: 14 }} />
        </div>

        {st.players.slice(0, st.count).map((p, i) => (
          <div key={i}>
            <div style={label}>ผู้เล่น {i + 1}{st.count === 2 ? (i === 0 ? " (ฝั่งบน — กลับหัว)" : " (ฝั่งล่าง)") : ""}</div>
            <div style={row}>
              <input value={p.name} maxLength={14} onChange={e => setPlayer(i, { name: e.target.value })} placeholder="ชื่อ"
                style={{ width: 130, padding: "6px 10px", borderRadius: 8, border: "1px solid #475569", background: "#1e293b", color: "#fff", fontSize: 14 }} />
              {COLORS.map(c => (
                <button type="button" key={c} onClick={() => setPlayer(i, { color: c })} aria-label={`สี ${c}`}
                  style={{ width: 28, height: 28, borderRadius: 14, background: c, border: p.color === c ? "3px solid #fff" : "2px solid transparent", cursor: "pointer" }} />
              ))}
            </div>
          </div>
        ))}

        <div style={label}>อื่น ๆ</div>
        <div style={row}>
          <button type="button" style={chip(st.haptic)} onClick={() => setSt(s => ({ ...s, haptic: !s.haptic }))}>{st.haptic ? "✔ " : ""}สั่นเมื่อแตะ</button>
          <button type="button" style={chip(st.wake)} onClick={() => setSt(s => ({ ...s, wake: !s.wake }))}>{st.wake ? "✔ " : ""}ไม่ให้จอดับ</button>
          <button type="button" style={chip(false)} onClick={onFullscreen}><Maximize2 size={14} style={{ verticalAlign: -2 }} /> เต็มจอ</button>
        </div>

        <div style={{ display: "flex", gap: 8, marginTop: 20 }}>
          <button type="button" onClick={() => { if (window.confirm(`เริ่มใหม่ ทุกคนกลับมา Life ${st.startLife} และล้างประวัติ?`)) onReset(); }}
            style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: "none", background: "#b91c1c", color: "#fff", fontWeight: 700, cursor: "pointer" }}>เริ่มใหม่ (Life {st.startLife})</button>
          <button type="button" onClick={onClose} style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: "none", background: "#0e7490", color: "#fff", fontWeight: 700, cursor: "pointer" }}>เสร็จสิ้น</button>
        </div>
      </div>
    </div>
  );
}

// ---------- ประวัติ ----------
function HistoryModal({ st, onClose }: { st: LCState; onClose: () => void }) {
  const list = st.history.slice().reverse();
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.78)", zIndex: 110, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onPointerDown={e => e.stopPropagation()}>
      <div style={{ background: "#0f172a", color: "#e2e8f0", border: "1px solid #334155", borderRadius: 16, padding: 20, width: "100%", maxWidth: 420, maxHeight: "88vh", display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <b style={{ fontSize: 20 }}>ประวัติ Life</b>
          <button type="button" onClick={onClose} aria-label="ปิด" style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer" }}><X size={22} /></button>
        </div>
        <div style={{ overflowY: "auto", flex: 1 }}>
          {list.length === 0 && <div style={{ color: "#94a3b8", textAlign: "center", padding: 24 }}>ยังไม่มีการเปลี่ยนแปลง</div>}
          {list.map((h, i) => {
            const pl = st.players[h.p];
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 4px", borderBottom: "1px solid #1e293b", fontSize: 14 }}>
                <span style={{ width: 10, height: 10, borderRadius: 5, background: pl?.color ?? "#fff", flexShrink: 0 }} />
                <span style={{ color: "#94a3b8", fontSize: 12, width: 62 }}>{fmtTime(h.t)}</span>
                <span style={{ flex: 1 }}>{pl?.name ?? `ผู้เล่น ${h.p + 1}`}</span>
                <b style={{ color: h.d > 0 ? "#86efac" : "#fca5a5", width: 44, textAlign: "right" }}>{h.d > 0 ? "+" : ""}{h.d}</b>
                <span style={{ width: 48, textAlign: "right" }}>→ {h.life}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
