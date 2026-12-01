import Peer, { type DataConnection } from "peerjs";

/* Life Counter ออนไลน์ (หลายคน/หลายเครื่อง)
 * - เจ้าของห้องเป็นศูนย์กลาง: ทุกเครื่องส่ง "การกด" ไปให้เจ้าของห้อง → เจ้าของห้องคำนวณแล้วกระจายสถานะล่าสุดให้ทุกคน
 * - ทุกคนแตะแก้ Life ของใครก็ได้ (เจ้าของห้องเลือกล็อกให้แก้ได้เฉพาะของตัวเองก็ได้) และ History บอกว่าใครกดอะไร
 * - เครื่องที่กด จะเห็นผลทันที (optimistic) แล้วค่อยปรับให้ตรงกับเจ้าของห้อง โดยไม่กระตุก
 */

export const LR_MAX_PLAYERS = 8;
export const LR_MIN_LIFE = -99;
export const LR_MAX_LIFE = 999;
export const LR_COLORS = ["#5cac9f", "#c9805f", "#7a8fd6", "#d1a840", "#b57acb", "#6bb06b", "#d96a7e", "#8a8f98"];

export interface LRPlayer { id: string; name: string; life: number; color: string; online: boolean }
export interface LRLog { t: number; pid: string; by: string; d: number; life: number }
export interface LRState {
  room: string;
  hostId: string;
  players: LRPlayer[];
  startLife: number;
  lockOwn: boolean;             // true = แก้ได้เฉพาะ Life ของตัวเอง (เจ้าของห้องแก้ได้ทุกคน)
  history: LRLog[];
  acks: Record<string, number>; // actor id -> seq ล่าสุดที่เจ้าของห้องรับแล้ว (ไว้ให้เครื่องผู้กดตัด optimistic ที่ยืนยันแล้ว)
}

export type LRMsg =
  | { t: "join"; pid: string; name: string; color?: string }
  | { t: "delta"; actor: string; pid: string; d: number; seq: number }
  | { t: "rename"; pid: string; name: string }
  | { t: "color"; pid: string; color: string }
  | { t: "leave"; pid: string }
  | { t: "state"; state: LRState }
  | { t: "reject"; reason: string }
  | { t: "kicked" };

export type LREvent =
  | { k: "join"; pid: string; name: string; color?: string }
  | { k: "offline"; pid: string }
  | { k: "delta"; actor: string; pid: string; d: number; seq: number; now: number }
  | { k: "rename"; pid: string; name: string }
  | { k: "color"; pid: string; color: string }
  | { k: "kick"; pid: string }
  | { k: "settings"; startLife?: number; lockOwn?: boolean }
  | { k: "reset" };

export const clampLife = (n: number) => Math.max(LR_MIN_LIFE, Math.min(LR_MAX_LIFE, Math.round(n)));
const cleanName = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 14);

export function newState(room: string, hostId: string, hostName: string, startLife = 20): LRState {
  return {
    room, hostId, startLife, lockOwn: false, history: [], acks: {},
    players: [{ id: hostId, name: cleanName(hostName) || "เจ้าของห้อง", life: startLife, color: LR_COLORS[0], online: true }],
  };
}

// ตัวลดรูป (pure) — เจ้าของห้องเรียกกับทุกเหตุการณ์ คืนสถานะใหม่ (ไม่แก้ของเดิม) หรือ { rejected } ถ้าทำไม่ได้
export function lrReduce(s: LRState, ev: LREvent): LRState | { rejected: string } {
  switch (ev.k) {
    case "join": {
      const name = cleanName(ev.name);
      const ex = s.players.find(p => p.id === ev.pid);
      if (ex) return { ...s, players: s.players.map(p => (p.id === ev.pid ? { ...p, online: true, name: name || p.name } : p)) };
      if (s.players.length >= LR_MAX_PLAYERS) return { rejected: `ห้องเต็มแล้ว (สูงสุด ${LR_MAX_PLAYERS} คน)` };
      const used = new Set(s.players.map(p => p.color));
      const color = ev.color && !used.has(ev.color) ? ev.color : LR_COLORS.find(c => !used.has(c)) ?? LR_COLORS[s.players.length % LR_COLORS.length];
      let nm = name || `ผู้เล่น ${s.players.length + 1}`;
      let i = 2;
      while (s.players.some(p => p.name === nm)) nm = `${name || "ผู้เล่น"} (${i++})`; // ชื่อซ้ำ = ต่อเลข
      return { ...s, players: [...s.players, { id: ev.pid, name: nm, life: s.startLife, color, online: true }] };
    }
    case "offline":
      return { ...s, players: s.players.map(p => (p.id === ev.pid ? { ...p, online: false } : p)) };
    case "delta": {
      const t = s.players.find(p => p.id === ev.pid);
      const actor = s.players.find(p => p.id === ev.actor);
      if (!t || !actor) return s;
      const acks = { ...s.acks, [ev.actor]: Math.max(s.acks[ev.actor] ?? 0, ev.seq) };
      if (s.lockOwn && ev.actor !== ev.pid && ev.actor !== s.hostId) return { ...s, acks }; // ล็อกอยู่: ไม่แก้ แต่รับทราบ seq แล้ว
      const next = clampLife(t.life + ev.d);
      if (next === t.life) return { ...s, acks };
      const applied = next - t.life;
      const hist = s.history.slice();
      const last = hist[hist.length - 1];
      // คนเดียวกันกดเป้าหมายเดียวกันภายใน 1.5 วินาที รวมเป็นรายการเดียว
      if (last && last.pid === ev.pid && last.by === ev.actor && ev.now - last.t < 1500) hist[hist.length - 1] = { ...last, t: ev.now, d: last.d + applied, life: next };
      else hist.push({ t: ev.now, pid: ev.pid, by: ev.actor, d: applied, life: next });
      return { ...s, acks, players: s.players.map(p => (p.id === ev.pid ? { ...p, life: next } : p)), history: hist.slice(-300) };
    }
    case "rename": {
      const name = cleanName(ev.name);
      if (!name) return s;
      return { ...s, players: s.players.map(p => (p.id === ev.pid ? { ...p, name } : p)) };
    }
    case "color":
      if (s.players.some(p => p.id !== ev.pid && p.color === ev.color)) return s; // สีซ้ำ ไม่เปลี่ยน
      return { ...s, players: s.players.map(p => (p.id === ev.pid ? { ...p, color: ev.color } : p)) };
    case "kick":
      if (ev.pid === s.hostId) return s;
      return { ...s, players: s.players.filter(p => p.id !== ev.pid) };
    case "settings":
      return { ...s, startLife: ev.startLife !== undefined ? Math.max(1, Math.min(LR_MAX_LIFE, Math.round(ev.startLife))) : s.startLife, lockOwn: ev.lockOwn ?? s.lockOwn };
    case "reset":
      return { ...s, players: s.players.map(p => ({ ...p, life: s.startLife })), history: [] };
  }
}

// Life ที่แสดงบนเครื่องเรา = ค่าจากเจ้าของห้อง + การกดของเราที่เจ้าของห้องยังไม่ยืนยัน
export interface LRPending { seq: number; pid: string; d: number }
export function shownLife(s: LRState, pid: string, myId: string, pending: LRPending[]): number {
  const p = s.players.find(x => x.id === pid);
  if (!p) return 0;
  const ack = s.acks[myId] ?? 0;
  const extra = pending.filter(x => x.pid === pid && x.seq > ack).reduce((a, x) => a + x.d, 0);
  return clampLife(p.life + extra);
}

/* ---------- เครือข่าย (PeerJS) ---------- */
type Parse = (data: unknown) => LRMsg | null;
const parse: Parse = data => { try { return (typeof data === "string" ? JSON.parse(data) : data) as LRMsg; } catch { return null; } };

export const genRoomCode = (): string => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let id = "";
  for (let i = 0; i < 5; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
};

export class LifeNet {
  peer: Peer | null = null;
  conns = new Map<string, DataConnection>();   // เจ้าของห้อง: peerId -> สายของผู้เล่นแต่ละคน
  hostConn: DataConnection | null = null;      // ผู้เล่น: สายไปหาเจ้าของห้อง
  onMsg: (msg: LRMsg, from: string) => void = () => {};
  onClose: (from: string) => void = () => {};
  onStatus: (s: string) => void = () => {};

  host(code: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.destroy();
      const peer = new Peer(`cbf-life-${code}`, { debug: 0 });
      this.peer = peer;
      peer.on("open", () => { this.onStatus("เปิดห้องแล้ว"); resolve(); });
      peer.on("connection", conn => {
        conn.on("open", () => { this.conns.get(conn.peer)?.close(); this.conns.set(conn.peer, conn); });
        conn.on("data", d => { const m = parse(d); if (m) this.onMsg(m, conn.peer); });
        conn.on("close", () => { if (this.conns.get(conn.peer) === conn) { this.conns.delete(conn.peer); this.onClose(conn.peer); } });
      });
      peer.on("error", err => {
        this.onStatus(`ข้อผิดพลาด: ${err.message}`);
        reject(new Error((err as { type?: string }).type === "unavailable-id" ? "รหัสห้องนี้ถูกใช้อยู่ (ถ้าเพิ่งปิดห้องเดิม รอสักครู่แล้วลองใหม่)" : err.message));
      });
    });
  }

  join(code: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.destroy();
      const peer = new Peer(`cbf-life-${code}-p-${Math.random().toString(36).slice(2, 8)}`, { debug: 0 });
      this.peer = peer;
      let done = false;
      const fail = (e: Error) => { if (!done) { done = true; reject(e); } };
      const timer = setTimeout(() => fail(new Error("เชื่อมต่อห้องไม่สำเร็จ (ไม่พบห้องหรือเครือข่ายช้า)")), 12000);
      peer.on("open", () => {
        const conn = peer.connect(`cbf-life-${code}`, { reliable: true });
        this.hostConn = conn;
        conn.on("open", () => { clearTimeout(timer); done = true; resolve(); });
        conn.on("data", d => { const m = parse(d); if (m) this.onMsg(m, "host"); });
        conn.on("close", () => { if (this.hostConn === conn) { this.hostConn = null; this.onClose("host"); } });
        conn.on("error", e => fail(e as Error));
      });
      peer.on("error", err => { clearTimeout(timer); fail(new Error((err as { type?: string }).type === "peer-unavailable" ? "ไม่พบห้องรหัสนี้" : err.message)); });
    });
  }

  sendToHost(msg: LRMsg) { if (this.hostConn?.open) this.hostConn.send(JSON.stringify(msg)); }
  sendTo(peerId: string, msg: LRMsg) { const c = this.conns.get(peerId); if (c?.open) c.send(JSON.stringify(msg)); }
  broadcast(msg: LRMsg) { const s = JSON.stringify(msg); this.conns.forEach(c => { if (c.open) c.send(s); }); }
  get connected(): boolean { return !!this.hostConn?.open; }

  destroy() {
    this.conns.forEach(c => { try { c.close(); } catch { /* ignore */ } });
    this.conns.clear();
    if (this.hostConn) { try { this.hostConn.close(); } catch { /* ignore */ } this.hostConn = null; }
    if (this.peer) { try { this.peer.destroy(); } catch { /* ignore */ } this.peer = null; }
  }
}
