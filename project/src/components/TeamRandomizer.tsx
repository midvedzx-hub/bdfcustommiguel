import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Copy, Dices, RotateCcw, Trash2, Users, X } from "lucide-react";

import { kv } from "@/kv";
/* สุ่มทีม / สุ่มผู้เล่นในทีม / สุ่มฝั่ง-ใครเริ่มก่อน — ไว้ใช้เล่นจริงกับเพื่อน (แทนการโอน้อยออก)
 *  ① ใส่รายชื่อผู้เล่น  ② สุ่มแบ่งทีม (จำนวนคนต่างกันไม่เกิน 1)
 *  ③ สุ่มผู้เล่นตัวแทนของแต่ละทีมในรอบนี้ (ไม่ซ้ำคนจนกว่าทีมจะครบทุกคน)
 *  ④ สุ่มว่าฝั่งไหนเริ่มก่อน + สุ่มฝั่งโต๊ะ ซ้าย/ขวา (2 ฝั่งโยนเหรียญ, มากกว่า 2 หมุนสล็อต)
 * ใช้ crypto.getRandomValues (สุ่มจริงของเบราว์เซอร์) และจำข้อมูลไว้ในเครื่อง (ปิดหน้าแล้วเปิดใหม่ยังอยู่)
 * สไตล์เขียนแบบ inline ทั้งหมด จึงไม่ขึ้นกับ Tailwind
 */

interface Match { teams: number[]; picks: Record<number, string> }
interface RollResult { order: string[]; sides: string[] | null; t: number }
interface TRState {
  players: string[];
  teamCount: number;
  teamNames: string[];
  teams: string[][] | null;
  played: string[];
  round: number;
  match: Match | null;
  result: RollResult | null;
  history: { t: number; text: string }[];
}

const KEY = "cbf_team_random_v1";
const TEAM_COLORS = ["#5eead4", "#fb7185", "#a78bfa", "#fbbf24", "#60a5fa", "#4ade80", "#f472b6", "#fb923c"];
const LETTERS = "ABCDEFGH";
const defaultNames = () => Array.from({ length: 8 }, (_, i) => `ทีม ${LETTERS[i]}`);
const defaults = (): TRState => ({ players: [], teamCount: 2, teamNames: defaultNames(), teams: null, played: [], round: 0, match: null, result: null, history: [] });

function load(): TRState {
  try {
    const raw = JSON.parse(kv.getItem(KEY) ?? "null");
    if (raw && Array.isArray(raw.players)) return { ...defaults(), ...raw };
  } catch { /* ใช้ค่าเริ่มต้น */ }
  return defaults();
}

/* ---------- ตัวสุ่ม (crypto) ---------- */
function randInt(n: number): number {
  if (n <= 1) return 0;
  const lim = Math.floor(0x100000000 / n) * n; // ตัดค่าที่ทำให้เอนเอียง (rejection sampling)
  const a = new Uint32Array(1);
  do { crypto.getRandomValues(a); } while (a[0] >= lim);
  return a[0] % n;
}
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function pickOne<T>(arr: T[]): T { return arr[randInt(arr.length)]; }

// แบ่งทีม: สับรายชื่อ แล้วแจกวนทีละคน (ขนาดต่างกันไม่เกิน 1) และสุ่มด้วยว่าทีมไหนได้คนเกิน
function makeTeams(players: string[], k: number): string[][] {
  const teams: string[][] = Array.from({ length: k }, () => []);
  const order = shuffle(Array.from({ length: k }, (_, i) => i));
  shuffle(players).forEach((p, i) => teams[order[i % k]].push(p));
  return teams;
}

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const fmtTime = (t: number) => new Date(t).toLocaleTimeString("th-TH", { hour12: false });

const css = `
@keyframes tr-pop { 0% { transform: scale(.3) translateY(10px); opacity: 0 } 70% { transform: scale(1.12); opacity: 1 } 100% { transform: scale(1); opacity: 1 } }
@keyframes tr-flip { from { transform: rotateY(0deg) } to { transform: rotateY(var(--end)) } }
@keyframes tr-fall { 0% { transform: translateY(-20px) rotate(0); opacity: 1 } 100% { transform: translateY(260px) rotate(540deg); opacity: 0 } }
@keyframes tr-glow { 0%,100% { box-shadow: 0 0 0 0 rgba(251,191,36,.6) } 50% { box-shadow: 0 0 26px 6px rgba(251,191,36,.55) } }
@keyframes tr-shake { 0%,100% { transform: translateX(0) } 25% { transform: translateX(-3px) } 75% { transform: translateX(3px) } }
.tr-btn:active { transform: scale(.97) }
.tr-chip:hover { border-color: #5eead4 }
@media (prefers-reduced-motion: reduce) { .tr-anim { animation: none !important } }
`;

export function TeamRandomizer({ onExit }: { onExit: () => void }) {
  const [st, setSt] = useState<TRState>(load);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<null | "teams" | "roll">(null);
  const [tick, setTick] = useState<string[]>([]);       // ชื่อที่กระพริบระหว่างสุ่ม
  const [rolling, setRolling] = useState<string>("");   // ชื่อที่กำลังหมุนในสล็อต
  const [coin, setCoin] = useState<null | { a: string; b: string; end: number }>(null);
  const [burst, setBurst] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const [copied, setCopied] = useState(false);
  const alive = useRef(true);

  useEffect(() => { try { kv.setItem(KEY, JSON.stringify(st)); } catch { /* ignore */ } }, [st]);
  useEffect(() => () => { alive.current = false; }, []);

  const upd = (f: (s: TRState) => TRState) => setSt(s => f(s));
  const log = (text: string) => upd(s => ({ ...s, history: [{ t: Date.now(), text }, ...s.history].slice(0, 40) }));
  const buzz = (ms = 25) => { try { navigator.vibrate?.(ms); } catch { /* ignore */ } };

  /* ---------- ① ผู้เล่น ---------- */
  function addPlayers(raw: string) {
    const names = raw.split(/[\n,]+/).map(x => x.trim()).filter(Boolean);
    if (!names.length) return;
    upd(s => {
      const list = [...s.players];
      names.forEach(n => {
        let name = n, i = 2;
        while (list.includes(name)) name = `${n} (${i++})`; // ชื่อซ้ำ = ต่อท้ายเลข เพื่อให้แยกกันได้
        list.push(name);
      });
      return { ...s, players: list, teams: null, match: null, result: null, played: [] };
    });
    setDraft("");
  }
  const removePlayer = (n: string) => upd(s => ({ ...s, players: s.players.filter(p => p !== n), teams: null, match: null, result: null, played: [] }));

  /* ---------- ② สุ่มทีม ---------- */
  async function randomTeams() {
    if (busy) return;
    const k = Math.min(st.teamCount, st.players.length);
    if (st.players.length < 2) return;
    setBusy("teams");
    buzz(15);
    for (let i = 0; i < 14; i++) { // สลับชื่อกระพริบ แล้วค่อยๆ ช้าลง
      setTick(Array.from({ length: k }, () => pickOne(st.players)));
      await sleep(60 + i * 14);
      if (!alive.current) return;
    }
    const teams = makeTeams(st.players, k);
    setTick([]);
    upd(s => ({ ...s, teams, played: [], round: 0, match: null, result: null }));
    log(`สุ่มทีม (${k} ทีม): ${teams.map((t, i) => `${st.teamNames[i]} = ${t.join(", ")}`).join(" | ")}`);
    setBusy(null);
    buzz(40);
  }

  /* ---------- ③ ผู้เล่นรอบนี้ ---------- */
  function pickTeamsPair() {
    if (!st.teams || st.teams.length < 2) return;
    const idx = shuffle(st.teams.map((_, i) => i)).slice(0, 2).sort((a, b) => a - b);
    upd(s => ({ ...s, match: { teams: idx, picks: {} }, result: null }));
  }
  function toggleMatchTeam(i: number) {
    upd(s => {
      const cur = s.match?.teams ?? (s.teams ?? []).map((_, k) => k).slice(0, 2);
      const has = cur.includes(i);
      const next = has ? cur.filter(x => x !== i) : [...cur, i].sort((a, b) => a - b);
      if (next.length < 2) return s; // ต้องมีอย่างน้อย 2 ฝั่ง
      return { ...s, match: { teams: next, picks: {} }, result: null };
    });
  }
  function randomReps() {
    if (!st.teams) return;
    const teamsIdx = st.match?.teams ?? st.teams.map((_, i) => i).slice(0, 2);
    const picks: Record<number, string> = {};
    teamsIdx.forEach(ti => {
      const members = st.teams![ti];
      const fresh = members.filter(m => !st.played.includes(m));
      picks[ti] = pickOne(fresh.length ? fresh : members); // ครบทุกคนแล้ว = เริ่มวนรอบใหม่
    });
    upd(s => ({ ...s, match: { teams: teamsIdx, picks }, result: null }));
    buzz(20);
  }
  function confirmRound() {
    if (!st.match || !st.teams) return;
    const picks = Object.values(st.match.picks);
    if (picks.length === 0) return;
    upd(s => {
      let played = [...s.played, ...picks];
      s.match!.teams.forEach(ti => { // ทีมไหนเล่นครบทุกคนแล้ว เริ่มนับใหม่
        if (s.teams![ti].every(m => played.includes(m))) played = played.filter(p => !s.teams![ti].includes(p));
      });
      return { ...s, played, round: s.round + 1 };
    });
    log(`รอบ ${st.round + 1}: ${st.match.teams.map(ti => `${st.teamNames[ti]} - ${st.match!.picks[ti] ?? "?"}`).join("  vs  ")}${st.result ? ` · เริ่มก่อน: ${st.result.order[0]}` : ""}`);
  }

  /* ---------- ④ ใครเริ่มก่อน / ฝั่งโต๊ะ ---------- */
  const contenders: string[] = (() => {
    if (!st.teams) return [];
    const idx = st.match?.teams ?? st.teams.map((_, i) => i).slice(0, 2);
    return idx.map(ti => {
      const p = st.match?.picks[ti];
      return p ? `${p} (${st.teamNames[ti]})` : st.teamNames[ti];
    });
  })();

  async function rollFirst() {
    if (busy || contenders.length < 2) return;
    setBusy("roll");
    buzz(15);
    setCoin(null); setRolling("");
    const order = shuffle(contenders);
    const sides = contenders.length === 2 ? shuffle(["ฝั่งซ้าย", "ฝั่งขวา"]) : null; // sides[i] = ฝั่งของ order[i]
    if (contenders.length === 2) {
      // โยนเหรียญ: หน้าหน้า = ผู้ชนะ (order[0]) หน้าหลัง = อีกฝั่ง ; ผลสุ่มไว้ล่วงหน้า อนิเมชันแค่โชว์
      const spins = 5 * 360;
      setCoin({ a: order[0], b: order[1], end: spins });
      await sleep(2100);
    } else {
      let delay = 55;
      for (let i = 0; i < 26; i++) {
        setRolling(pickOne(contenders));
        await sleep(delay);
        delay += 12;
        if (!alive.current) return;
      }
      setRolling(order[0]);
      await sleep(300);
    }
    if (!alive.current) return;
    upd(s => ({ ...s, result: { order, sides, t: Date.now() } }));
    log(`สุ่มเริ่มก่อน: ${order[0]} เริ่มก่อน${sides ? ` (ฝั่ง: ${order.map((o, i) => `${o} = ${sides[i]}`).join(" · ")})` : ` · ลำดับ: ${order.join(" → ")}`}`);
    setBurst(b => b + 1);
    setCoin(null); setRolling("");
    setBusy(null);
    buzz(60);
  }
  async function rollSidesOnly() {
    if (contenders.length !== 2 || busy) return;
    const first = st.result?.order ?? contenders;
    const sides = shuffle(["ฝั่งซ้าย", "ฝั่งขวา"]);
    upd(s => ({ ...s, result: { order: first, sides, t: Date.now() } }));
    log(`สุ่มฝั่งโต๊ะ: ${first.map((o, i) => `${o} = ${sides[i]}`).join(" · ")}`);
    buzz(30);
  }

  /* ---------- อื่นๆ ---------- */
  function resetAll() {
    if (!confirm("ล้างข้อมูลทั้งหมด (รายชื่อ ทีม ผลสุ่ม ประวัติ)?")) return;
    setSt(defaults());
  }
  function resetRounds() { upd(s => ({ ...s, played: [], round: 0, match: null, result: null })); }
  async function copyResult() {
    const lines: string[] = [];
    if (st.teams) st.teams.forEach((t, i) => lines.push(`${st.teamNames[i]}: ${t.join(", ")}`));
    if (st.match) lines.push(`รอบ ${st.round + 1}: ${st.match.teams.map(ti => `${st.teamNames[ti]} - ${st.match!.picks[ti] ?? "?"}`).join(" vs ")}`);
    if (st.result) lines.push(`เริ่มก่อน: ${st.result.order[0]}${st.result.sides ? ` | ${st.result.order.map((o, i) => `${o} = ${st.result!.sides![i]}`).join(" · ")}` : ""}`);
    try { await navigator.clipboard.writeText(lines.join("\n")); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  }

  /* ---------- สไตล์ ---------- */
  const card: React.CSSProperties = { background: "#0f172a", border: "1px solid #1e293b", borderRadius: 16, padding: 16, marginBottom: 14 };
  const h2: React.CSSProperties = { margin: "0 0 10px", fontSize: 16, fontWeight: 700, color: "#e2e8f0", display: "flex", alignItems: "center", gap: 8 };
  const btn = (bg: string, extra: React.CSSProperties = {}): React.CSSProperties => ({ background: bg, color: "#fff", border: "none", borderRadius: 12, padding: "11px 16px", fontSize: 15, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, ...extra });
  const ghost: React.CSSProperties = { background: "#1e293b", color: "#cbd5e1", border: "1px solid #334155", borderRadius: 10, padding: "7px 12px", fontSize: 13, cursor: "pointer" };
  const input: React.CSSProperties = { background: "#020617", color: "#f1f5f9", border: "1px solid #334155", borderRadius: 10, padding: "10px 12px", fontSize: 15, outline: "none" };
  const numStep: React.CSSProperties = { ...ghost, width: 38, height: 38, padding: 0, fontSize: 20, fontWeight: 700 };
  const maxTeams = Math.max(2, Math.min(8, st.players.length));
  const teamCount = Math.min(st.teamCount, maxTeams);
  const colorOf = (i: number) => TEAM_COLORS[i % TEAM_COLORS.length];

  return (
    <div className="life-root" style={{ minHeight: "100vh", background: "radial-gradient(900px 500px at 50% -10%, rgba(94,234,212,.12), transparent 60%), #020617", color: "#f1f5f9", fontFamily: "'Noto Sans Thai', 'Noto Sans', sans-serif", padding: "14px 12px 60px" }}>
      <style>{css}</style>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <button onClick={onExit} className="tr-btn" style={{ ...ghost, padding: "9px 12px", display: "flex", alignItems: "center", gap: 6 }}><ArrowLeft size={16} /> กลับ</button>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, flex: 1 }}>🎲 สุ่มทีม · สุ่มผู้เล่น · สุ่มฝั่ง</h1>
          <button onClick={resetAll} className="tr-btn" title="ล้างทั้งหมด" style={{ ...ghost, padding: "9px 10px" }}><Trash2 size={16} /></button>
        </div>

        {/* ① ผู้เล่น */}
        <section style={card}>
          <h2 style={h2}><Users size={18} color="#5eead4" /> ① รายชื่อผู้เล่น ({st.players.length} คน)</h2>
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter") addPlayers(draft); }}
              onPaste={e => { const t = e.clipboardData.getData("text"); if (/[\n,]/.test(t)) { e.preventDefault(); addPlayers(t); } }}
              placeholder="พิมพ์ชื่อแล้วกด Enter (วางหลายชื่อคั่นด้วยบรรทัด/คอมมาได้)" style={{ ...input, flex: 1, minWidth: 0 }} />
            <button onClick={() => addPlayers(draft)} className="tr-btn" style={btn("#0d9488", { padding: "10px 16px" })}>เพิ่ม</button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {st.players.length === 0 && <span style={{ color: "#64748b", fontSize: 13 }}>ยังไม่มีผู้เล่น — เพิ่มอย่างน้อย 2 คน</span>}
            {st.players.map(p => (
              <span key={p} className="tr-chip" style={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 999, padding: "5px 6px 5px 12px", fontSize: 14, display: "inline-flex", alignItems: "center", gap: 6 }}>
                {p}
                <button onClick={() => removePlayer(p)} aria-label={`ลบ ${p}`} style={{ background: "#334155", border: "none", borderRadius: 999, width: 20, height: 20, color: "#cbd5e1", cursor: "pointer", display: "grid", placeItems: "center", padding: 0 }}><X size={12} /></button>
              </span>
            ))}
          </div>
        </section>

        {/* ② สุ่มทีม */}
        <section style={card}>
          <h2 style={h2}><Dices size={18} color="#fbbf24" /> ② สุ่มแบ่งทีม</h2>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
            <span style={{ fontSize: 14, color: "#94a3b8" }}>จำนวนทีม</span>
            <button className="tr-btn" style={numStep} onClick={() => upd(s => ({ ...s, teamCount: Math.max(2, s.teamCount - 1) }))}>−</button>
            <b style={{ minWidth: 24, textAlign: "center", fontSize: 18 }}>{teamCount}</b>
            <button className="tr-btn" style={numStep} onClick={() => upd(s => ({ ...s, teamCount: Math.min(maxTeams, s.teamCount + 1) }))}>+</button>
            <span style={{ fontSize: 12, color: "#64748b" }}>{st.players.length >= 2 ? `ทีมละประมาณ ${(st.players.length / teamCount).toFixed(1).replace(".0", "")} คน` : ""}</span>
            <button onClick={randomTeams} disabled={st.players.length < 2 || !!busy} className="tr-btn" style={btn("linear-gradient(135deg,#f59e0b,#ef4444)", { marginLeft: "auto", opacity: st.players.length < 2 || busy ? 0.5 : 1 })}>🎲 สุ่มทีม!</button>
          </div>

          {(st.teams || busy === "teams") && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
              {Array.from({ length: busy === "teams" ? teamCount : st.teams!.length }).map((_, ti) => {
                const members = busy === "teams" ? [tick[ti] ?? "…"] : st.teams![ti];
                return (
                  <div key={ti} style={{ border: `2px solid ${colorOf(ti)}`, borderRadius: 14, padding: 10, background: "rgba(2,6,23,.6)" }}>
                    <input value={st.teamNames[ti]} onChange={e => upd(s => { const n = [...s.teamNames]; n[ti] = e.target.value; return { ...s, teamNames: n }; })}
                      style={{ ...input, padding: "4px 8px", fontSize: 15, fontWeight: 700, color: colorOf(ti), width: "100%", boxSizing: "border-box", marginBottom: 8, background: "transparent", border: "1px dashed #334155" }} />
                    {members.map((m, mi) => (
                      <div key={busy === "teams" ? `t${ti}-${m}-${tick.join()}` : `${ti}-${m}`} className="tr-anim"
                        style={{ background: busy === "teams" ? "#1e293b" : `${colorOf(ti)}22`, borderRadius: 10, padding: "8px 10px", marginBottom: 6, fontSize: 15, fontWeight: 600, animation: busy === "teams" ? "tr-shake .25s infinite" : `tr-pop .45s ${mi * 0.12}s both` }}>
                        {m}{!busy && st.played.includes(m) && <span style={{ float: "right", fontSize: 11, color: "#94a3b8" }}>เล่นแล้ว</span>}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ③ ผู้เล่นรอบนี้ */}
        {st.teams && (
          <section style={card}>
            <h2 style={h2}>③ สุ่มผู้เล่นตัวแทนรอบนี้ <span style={{ fontSize: 12, color: "#64748b", fontWeight: 400 }}>(รอบที่ {st.round + 1})</span></h2>
            {st.teams.length > 2 && (
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 13, color: "#94a3b8", marginBottom: 6 }}>ทีมที่แข่งรอบนี้ (แตะเพื่อเลือก/ยกเลิก อย่างน้อย 2 ทีม)</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {st.teams.map((_, i) => {
                    const on = (st.match?.teams ?? [0, 1]).includes(i);
                    return <button key={i} onClick={() => toggleMatchTeam(i)} className="tr-btn" style={{ ...ghost, borderColor: on ? colorOf(i) : "#334155", color: on ? colorOf(i) : "#94a3b8", fontWeight: on ? 700 : 400 }}>{st.teamNames[i]}</button>;
                  })}
                  <button onClick={pickTeamsPair} className="tr-btn" style={{ ...ghost, color: "#fbbf24" }}>🎲 สุ่มคู่ทีม</button>
                </div>
              </div>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              <button onClick={randomReps} className="tr-btn" style={btn("linear-gradient(135deg,#0d9488,#0ea5e9)")}>🎲 สุ่มผู้เล่นของแต่ละทีม</button>
              <button onClick={confirmRound} disabled={!st.match || Object.keys(st.match.picks).length === 0} className="tr-btn" style={btn("#475569", { opacity: !st.match || !Object.keys(st.match.picks).length ? 0.5 : 1 })}>✓ ยืนยันรอบนี้ (นับว่าเล่นแล้ว)</button>
              <button onClick={resetRounds} className="tr-btn" style={{ ...ghost, display: "inline-flex", alignItems: "center", gap: 4 }}><RotateCcw size={14} /> เริ่มนับรอบใหม่</button>
            </div>
            {st.match && Object.keys(st.match.picks).length > 0 && (
              <div style={{ display: "flex", alignItems: "stretch", gap: 8, flexWrap: "wrap" }}>
                {st.match.teams.map((ti, k) => (
                  <div key={ti} style={{ display: "flex", alignItems: "center", gap: 8, flex: "1 1 160px" }}>
                    {k > 0 && <b style={{ color: "#64748b" }}>VS</b>}
                    <div className="tr-anim" key={st.match!.picks[ti]} style={{ flex: 1, textAlign: "center", border: `2px solid ${colorOf(ti)}`, borderRadius: 14, padding: "12px 8px", background: `${colorOf(ti)}18`, animation: "tr-pop .45s both" }}>
                      <div style={{ fontSize: 12, color: colorOf(ti) }}>{st.teamNames[ti]}</div>
                      <div style={{ fontSize: 20, fontWeight: 800 }}>{st.match!.picks[ti]}</div>
                      <div style={{ fontSize: 11, color: "#64748b" }}>เล่นแล้ว {st.teams![ti].filter(m => st.played.includes(m)).length}/{st.teams![ti].length}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ④ ใครเริ่มก่อน / ฝั่ง */}
        {st.teams && (
          <section style={card}>
            <h2 style={h2}>④ สุ่มว่าใครเริ่มก่อน / สุ่มฝั่งโต๊ะ</h2>
            <div style={{ fontSize: 13, color: "#94a3b8", marginBottom: 10 }}>ผู้เข้าแข่ง: {contenders.join("  vs  ") || "—"}</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              <button onClick={rollFirst} disabled={!!busy || contenders.length < 2} className="tr-btn" style={btn("linear-gradient(135deg,#a855f7,#ec4899)", { opacity: busy ? 0.5 : 1 })}>🪙 สุ่มใครเริ่มก่อน{contenders.length === 2 ? " + ฝั่ง" : ""}</button>
              {contenders.length === 2 && st.result && <button onClick={rollSidesOnly} disabled={!!busy} className="tr-btn" style={ghost}>สุ่มฝั่งซ้าย/ขวาใหม่ (ไม่เปลี่ยนคนเริ่ม)</button>}
            </div>

            {coin && (
              <div style={{ display: "grid", placeItems: "center", padding: "10px 0 18px", perspective: 700 }}>
                <div className="tr-anim" style={{ width: 150, height: 150, position: "relative", transformStyle: "preserve-3d", animation: "tr-flip 2s cubic-bezier(.2,.7,.3,1) forwards", ["--end" as string]: `${coin.end}deg` } as React.CSSProperties}>
                  {[coin.a, coin.b].map((n, i) => (
                    <div key={i} style={{ position: "absolute", inset: 0, borderRadius: "50%", backfaceVisibility: "hidden", transform: i ? "rotateY(180deg)" : "none", display: "grid", placeItems: "center", textAlign: "center", padding: 12, fontWeight: 800, fontSize: 16,
                      background: i ? "radial-gradient(circle at 30% 30%, #c4b5fd, #6d28d9)" : "radial-gradient(circle at 30% 30%, #fde68a, #d97706)", border: "5px solid rgba(255,255,255,.55)", boxShadow: "0 8px 30px rgba(0,0,0,.5)", color: "#1c1917" }}>{n}</div>
                  ))}
                </div>
              </div>
            )}
            {busy === "roll" && !coin && (
              <div style={{ textAlign: "center", fontSize: 26, fontWeight: 800, color: "#fbbf24", padding: "16px 0", minHeight: 40 }}>{rolling || "…"}</div>
            )}

            {st.result && !busy && (
              <div key={st.result.t} style={{ position: "relative", textAlign: "center", border: "2px solid #fbbf24", borderRadius: 16, padding: "16px 10px", background: "rgba(251,191,36,.08)" }}>
                {burst > 0 && Array.from({ length: 22 }).map((_, i) => (
                  <span key={`${burst}-${i}`} className="tr-anim" style={{ position: "absolute", top: 0, left: `${(i * 37) % 100}%`, width: 8, height: 14, borderRadius: 2, background: ["#fbbf24", "#f472b6", "#5eead4", "#a78bfa", "#fb7185"][i % 5], animation: `tr-fall ${1.4 + (i % 5) * 0.25}s ${(i % 7) * 0.08}s ease-in forwards`, pointerEvents: "none" }} />
                ))}
                <div style={{ fontSize: 13, color: "#fbbf24" }}>เริ่มก่อน</div>
                <div className="tr-anim" style={{ fontSize: 28, fontWeight: 900, animation: "tr-pop .5s both, tr-glow 1.6s .5s 2" , display: "inline-block", padding: "2px 14px", borderRadius: 12 }}>{st.result.order[0]}</div>
                {st.result.sides ? (
                  <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: 12, flexWrap: "wrap" }}>
                    {st.result.order.map((o, i) => (
                      <div key={o} style={{ background: "#1e293b", borderRadius: 12, padding: "8px 14px", minWidth: 120 }}>
                        <div style={{ fontSize: 12, color: i === 0 ? "#fbbf24" : "#94a3b8" }}>{i === 0 ? "▶ เริ่มก่อน" : "เริ่มทีหลัง"}</div>
                        <div style={{ fontWeight: 700 }}>{o}</div>
                        <div style={{ fontSize: 14, color: "#5eead4", fontWeight: 700 }}>{st.result!.sides![i]}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <ol style={{ listStyle: "none", padding: 0, margin: "12px 0 0", display: "grid", gap: 6 }}>
                    {st.result.order.map((o, i) => <li key={o} style={{ background: "#1e293b", borderRadius: 10, padding: "7px 12px", fontWeight: 600 }}><span style={{ color: "#fbbf24", marginRight: 8 }}>ลำดับ {i + 1}</span>{o}</li>)}
                  </ol>
                )}
              </div>
            )}
          </section>
        )}

        {/* สรุป / ประวัติ */}
        {(st.teams || st.history.length > 0) && (
          <section style={{ ...card, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button onClick={copyResult} className="tr-btn" style={{ ...ghost, display: "inline-flex", alignItems: "center", gap: 6 }}><Copy size={14} /> {copied ? "คัดลอกแล้ว ✓" : "คัดลอกผลเป็นข้อความ"}</button>
            <button onClick={() => setShowHistory(v => !v)} className="tr-btn" style={ghost}>{showHistory ? "ซ่อน" : "ดู"}ประวัติ ({st.history.length})</button>
            {showHistory && (
              <div style={{ flexBasis: "100%", maxHeight: 220, overflowY: "auto", fontSize: 13, color: "#cbd5e1" }}>
                {st.history.map((h, i) => <div key={i} style={{ padding: "4px 0", borderBottom: "1px solid #1e293b" }}><span style={{ color: "#64748b", marginRight: 8 }}>{fmtTime(h.t)}</span>{h.text}</div>)}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
