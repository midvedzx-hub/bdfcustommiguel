import type { Card, Flag, Deck, RuleSet, CustomKeyword } from "./types";
import { DEFAULT_RULES, deckBuddies, cardWorldIds } from "./types";

import { kv, kvLimitBytes, kvMode, kvUsedBytes } from "@/kv";
// ให้ระบบคลาวด์รู้ว่ามีการบันทึกข้อมูลในเครื่อง (ซิงก์เบื้องหลัง)
export type SaveKind = "card" | "deck" | "flag" | "keyword" | "rules";
let saveListener: ((k: SaveKind) => void) | null = null;
export function setSaveListener(fn: ((k: SaveKind) => void) | null) { saveListener = fn; }
const notify = (k: SaveKind) => { try { saveListener?.(k); } catch { /* ignore */ } };

const KEYS = {
  flags: "cbf_flags",
  cards: "cbf_cards",
  decks: "cbf_decks",
};

function load<T>(key: string): T[] {
  try {
    const raw = kv.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function save<T>(key: string, data: T[]): boolean {
  try {
    kv.setItem(key, JSON.stringify(data));
    try { kv.setItem("cbf_last_change", String(Date.now())); } catch { /* ignore */ }
    return true;
  } catch (e) {
    console.error("Save failed", e);
    return false;
  }
}

export function getFlags(): Flag[] {
  return load<Flag>(KEYS.flags);
}

// Flag ของฝั่งตรงข้ามที่ได้รับระหว่างเล่นออนไลน์ (ใช้แสดงชื่อ/สี World บนการ์ดของเขา)
export const remoteFlags: { [id: string]: Flag } = {};
// หา Flag จาก id: ในเครื่องก่อน ไม่มีค่อยดูของเพื่อน — แคชตามข้อความที่เก็บไว้ เพราะ CardView เรียกบ่อยมาก
let _flagCacheRaw: string | null = null;
let _flagCache: Map<string, Flag> = new Map();
export function lookupFlag(id: string): Flag | undefined {
  try {
    const raw = kv.getItem(KEYS.flags);
    if (raw !== _flagCacheRaw) {
      _flagCacheRaw = raw;
      _flagCache = new Map((raw ? (JSON.parse(raw) as Flag[]) : []).map(f => [f.id, f]));
    }
  } catch { /* ignore */ }
  return _flagCache.get(id) ?? remoteFlags[id];
}

export function saveFlags(flags: Flag[]): boolean {
  const ok = save(KEYS.flags, flags);
  if (ok) notify("flag");
  return ok;
}

// ย้ายการ์ดเก่า: เดิม Counter ทุกแบบใช้ trigger เดียว ตอนนี้แยก 【Counter】 (มือ/Set) กับ Counter 【Act】 (บนสนาม)
// มอนสเตอร์/ไอเทมที่ใช้ "ถอด Soul / Stand ตัวเอง" เป็น Counter ถือเป็น Counter 【Act】 ทำครั้งเดียวแล้วจำไว้
function migrateCounterAct(cards: Card[]): Card[] {
  try {
    if (kv.getItem("cbf_mig_counter_act") === "1") return cards;
    let changed = false;
    const out = cards.map(c => {
      if (c.type !== "Monster" && c.type !== "Item") return c;
      const skills = (c.autoSkills ?? []).map(sk => {
        if (sk.trigger === "onCounter" && sk.effects.some(e => e.type === "removeSoul" || e.type === "standSelf")) {
          changed = true;
          return { ...sk, trigger: "onCounterAct" as const };
        }
        return sk;
      });
      return changed ? { ...c, autoSkills: skills } : c;
    });
    kv.setItem("cbf_mig_counter_act", "1");
    if (changed) kv.setItem(KEYS.cards, JSON.stringify(out));
    return out;
  } catch { return cards; }
}

export function getCards(): Card[] {
  return migrateCounterAct(load<Card>(KEYS.cards));
}

export function saveCards(cards: Card[]): boolean {
  const ok = save(KEYS.cards, cards);
  if (ok) notify("card");
  return ok;
}

export function getDecks(): Deck[] {
  return load<Deck>(KEYS.decks);
}

// ---- อ่านแบบแคช (สำหรับหน้าจอที่ "อ่านอย่างเดียว" และเรียกทุกครั้งที่เรนเดอร์) ----
// การ์ดมีรูป/ข้อความเยอะ การ parse JSON ทุกครั้งที่เรนเดอร์ทำให้หน้าช้ามาก — ถ้าข้อมูลที่เก็บไว้ไม่เปลี่ยนจะคืนอาร์เรย์ชุดเดิม
// ⚠️ ห้ามแก้ไข (push/splice/ฯลฯ) ผลลัพธ์ตรง ๆ — ถ้าจะแก้ให้ใช้ getCards()/getDecks()/getFlags() แบบปกติ
const _readCache = new Map<string, { raw: string | null; val: unknown }>();
function loadCached<T>(key: string, parse: () => T[]): T[] {
  let raw: string | null = null;
  try { raw = kv.getItem(key); } catch { /* ignore */ }
  const hit = _readCache.get(key);
  if (hit && hit.raw === raw) return hit.val as T[];
  const val = parse();
  _readCache.set(key, { raw, val });
  return val;
}
export const getCardsCached = (): Card[] => loadCached<Card>(KEYS.cards, getCards);
export const getDecksCached = (): Deck[] => loadCached<Deck>(KEYS.decks, getDecks);
export const getFlagsCached = (): Flag[] => loadCached<Flag>(KEYS.flags, getFlags);

export function saveDecks(decks: Deck[]): boolean {
  const ok = save(KEYS.decks, decks);
  if (ok) notify("deck");
  return ok;
}

export function getRules(): RuleSet {
  try {
    const raw = kv.getItem("cbf_rules");
    return raw ? { ...DEFAULT_RULES, ...(JSON.parse(raw) as Partial<RuleSet>) } : { ...DEFAULT_RULES };
  } catch {
    return { ...DEFAULT_RULES };
  }
}

export function saveRules(rules: RuleSet): void {
  try { kv.setItem("cbf_rules", JSON.stringify(rules)); notify("rules"); } catch { /* ignore */ }
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function getCustomKeywords(): CustomKeyword[] {
  try {
    const raw = kv.getItem("cbf_custom_kw");
    return raw ? (JSON.parse(raw) as CustomKeyword[]) : [];
  } catch { return []; }
}

export function saveCustomKeywords(list: CustomKeyword[]): void {
  try { kv.setItem("cbf_custom_kw", JSON.stringify(list)); notify("keyword"); } catch { /* ignore */ }
}

export function exportAll(): string {
  return JSON.stringify(
    { flags: getFlags(), cards: getCards(), decks: getDecks(), customKeywords: getCustomKeywords() },
    null,
    2
  );
}

// ส่งออกเฉพาะส่วน (ใส่ของที่เกี่ยวข้องมาด้วย เพื่อนำเข้าที่เครื่องอื่นแล้วไม่ขาด)
export function exportCards(cards: Card[]): string {
  const flagIds = new Set(cards.flatMap(c => cardWorldIds(c)));
  return JSON.stringify({ flags: getFlags().filter(f => flagIds.has(f.id)), cards }, null, 2);
}
export function exportDecks(decks: Deck[]): string {
  const cardIds = new Set(decks.flatMap(d => [...d.cardIds, ...deckBuddies(d)]));
  const cards = getCards().filter(c => cardIds.has(c.id));
  const flagIds = new Set([...decks.map(d => d.flagId), ...cards.flatMap(c => cardWorldIds(c))]);
  return JSON.stringify({ flags: getFlags().filter(f => flagIds.has(f.id)), cards, decks }, null, 2);
}
export function exportFlags(flags: Flag[]): string {
  return JSON.stringify({ flags }, null, 2);
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;

// รวมของเดิมกับของที่นำเข้า โดยใช้ id (id ซ้ำ = ทับของเดิม) ไม่ลบของที่มีอยู่
function mergeById<T extends { id: string }>(old: T[], incoming: T[]): T[] {
  const map = new Map(old.map(x => [x.id, x]));
  incoming.forEach(x => map.set(x.id, x));
  return [...map.values()];
}

export interface ImportResult { flags: number; cards: number; decks: number }
export interface ParsedImport { flags: Flag[]; cards: Card[]; decks: Deck[]; kws: CustomKeyword[] | null }
export interface ImportSelection { flags?: Set<string>; cards?: Set<string>; decks?: Set<string> }

// อ่านไฟล์ที่ Export ไว้ (รับได้ทั้งไฟล์รวม {flags,cards,decks} และอาร์เรย์เดี่ยว ๆ) โดยยังไม่บันทึกอะไร
export function parseImport(json: string): ParsedImport {
  const data: unknown = JSON.parse(json.replace(/^\uFEFF/, ""));
  let flags: Flag[] = [];
  let cards: Card[] = [];
  let decks: Deck[] = [];
  let kws: CustomKeyword[] | null = null;

  if (Array.isArray(data)) {
    const items = data.filter(isObj);
    cards = items.filter(x => "type" in x && "flagId" in x && !("cardIds" in x)) as unknown as Card[];
    decks = items.filter(x => Array.isArray(x.cardIds)) as unknown as Deck[];
    flags = items.filter(x => "color" in x && "startHand" in x && !("type" in x)) as unknown as Flag[];
  } else if (isObj(data)) {
    if (Array.isArray(data.flags)) flags = data.flags as Flag[];
    if (Array.isArray(data.cards)) cards = data.cards as Card[];
    if (Array.isArray(data.decks)) decks = data.decks as Deck[];
    if (Array.isArray(data.customKeywords)) kws = data.customKeywords as CustomKeyword[];
  }
  flags = flags.filter(x => isObj(x) && typeof x.id === "string");
  cards = cards.filter(x => isObj(x) && typeof x.id === "string");
  decks = decks.filter(x => isObj(x) && typeof x.id === "string");

  if (flags.length === 0 && cards.length === 0 && decks.length === 0 && !kws)
    throw new Error("ไม่พบข้อมูล Flag / การ์ด / เด็ค ในไฟล์นี้");
  return { flags, cards, decks, kws };
}

// บันทึกเข้าเครื่อง ถ้าระบุ sel = นำเข้าเฉพาะที่เลือก (เด็คที่เลือกจะพ่วงการ์ดของเด็คนั้น และการ์ด/เด็คจะพ่วง Flag ที่ใช้ ถ้ามีอยู่ในไฟล์)
export function applyImport(p: ParsedImport, sel?: ImportSelection): ImportResult {
  let { flags, cards, decks } = p;
  let kws = p.kws;
  if (sel) {
    const deckSet = sel.decks ?? new Set<string>();
    decks = decks.filter(d => deckSet.has(d.id));
    const cardIds = new Set(sel.cards ?? []);
    decks.forEach(d => { d.cardIds.forEach(id => cardIds.add(id)); deckBuddies(d).forEach(b => cardIds.add(b)); });
    cards = cards.filter(c => cardIds.has(c.id));
    const flagIds = new Set(sel.flags ?? []);
    [...cards.flatMap(c => cardWorldIds(c)), ...decks.map(d => d.flagId)].forEach(id => id && flagIds.add(id));
    flags = flags.filter(f => flagIds.has(f.id));
    kws = null;
  }
  let ok = true;
  if (flags.length) ok = saveFlags(mergeById(getFlags(), flags)) && ok;
  if (cards.length) ok = saveCards(mergeById(getCards(), cards)) && ok;
  if (decks.length) ok = saveDecks(mergeById(getDecks(), decks)) && ok;
  if (kws) saveCustomKeywords(mergeById(getCustomKeywords(), kws));
  if (!ok) throw new Error("พื้นที่เก็บข้อมูลของเบราว์เซอร์เต็ม (รูปการ์ดใหญ่เกินไป) บันทึกไม่ครบ");
  return { flags: flags.length, cards: cards.length, decks: decks.length };
}

export function importAll(json: string): ImportResult {
  return applyImport(parseImport(json));
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/* ---------------- สำรองข้อมูล ---------------- */
// การ์ด/เด็ค/Flag ทั้งหมดอยู่ใน localStorage ของเบราว์เซอร์ — ล้างข้อมูลเว็บ/เปลี่ยนเครื่อง/พื้นที่เต็ม = หายหมด จึงเตือนให้ Export เป็นไฟล์เก็บไว้
const num = (k: string) => { try { const v = parseInt(kv.getItem(k) ?? "", 10); return isNaN(v) ? 0 : v; } catch { return 0; } };
export function backupAll(): void {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  downloadJSON(exportAll(), `custom-buddyfight-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`);
  try { kv.setItem("cbf_last_backup", String(Date.now())); kv.removeItem("cbf_backup_snooze"); } catch { /* ignore */ }
}
export function snoozeBackupReminder(days = 1): void {
  try { kv.setItem("cbf_backup_snooze", String(Date.now() + days * 86400000)); } catch { /* ignore */ }
}
// ขนาดข้อมูลของเกมใน localStorage (ตัวอักษร ≈ ไบต์ x2; โควตามาตรฐานประมาณ 5 MB)
export function storageUsageBytes(): number {
  let total = 0;
  try {
    for (let i = 0; i < kv.length; i++) {
      const k = kv.key(i);
      if (k && k.startsWith("cbf_")) total += (k.length + (kv.getItem(k)?.length ?? 0)) * 2;
    }
  } catch { /* ignore */ }
  return total;
}
// เพดานพื้นที่เก็บข้อมูล: ใช้ IndexedDB จึงจุได้มาก (ตามพื้นที่ว่างของเครื่อง) · ถ้าเบราว์เซอร์ใช้ IndexedDB ไม่ได้จะเป็น ~5 MB แบบ localStorage เดิม
export const STORAGE_QUOTA_BYTES = kvLimitBytes();
export interface BackupStatus {
  hasData: boolean;
  lastBackup: number;      // 0 = ไม่เคยสำรอง
  changedSince: boolean;   // มีการแก้ข้อมูลหลังสำรองครั้งล่าสุด
  needsReminder: boolean;
  usageBytes: number;
  nearFull: boolean;
}
export function getBackupStatus(): BackupStatus {
  const hasData = getCards().length + getDecks().length + getFlags().length > 0;
  const lastBackup = num("cbf_last_backup");
  const lastChange = num("cbf_last_change");
  const changedSince = lastBackup === 0 ? hasData : lastChange > lastBackup;
  const snoozed = num("cbf_backup_snooze") > Date.now();
  const stale = lastBackup === 0 || Date.now() - lastBackup > 3 * 86400000;
  const usageBytes = storageUsageBytes();
  const nearFull = usageBytes > STORAGE_QUOTA_BYTES * 0.8;
  return { hasData, lastBackup, changedSince, needsReminder: hasData && changedSince && stale && !snoozed, usageBytes, nearFull };
}
// ขอให้เบราว์เซอร์เก็บข้อมูลแบบถาวร (ลดโอกาสโดนล้างเองตอนพื้นที่ไม่พอ) — เงียบ ๆ ไม่รบกวนผู้เล่น
export async function requestPersistentStorage(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}
export async function isStoragePersistent(): Promise<boolean> {
  try { return (await navigator.storage?.persisted?.()) ?? false; } catch { return false; }
}

export function downloadJSON(data: string, filename: string): void {
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000); // ถ้าเพิกถอนทันที บางเบราว์เซอร์/มือถือโหลดไฟล์ไม่ได้
}

// ย่อรูปก่อนเก็บ: รูปจากมือถือใหญ่หลาย MB ทำให้ localStorage (~5MB) เต็มแล้วบันทึกการ์ดไม่ได้
export function compressImage(file: File, maxDim = 480, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("canvas unavailable"));
        return;
      }
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("load image failed"));
    };
    img.src = url;
  });
}

/* ---------------- รูปเคลื่อนไหว (GIF / WebP เคลื่อนไหว / APNG) ---------------- */
// รูปทั้งหมดเก็บเป็นข้อความ (data URL) ใน localStorage ซึ่งมีเพดานรวมราว 5MB จึงต้องจำกัดขนาดไฟล์เคลื่อนไหว
export const MAX_ANIM_BYTES = (kvMode() === "idb" ? 50 : 1.5) * 1024 * 1024; // ไฟล์เคลื่อนไหวต่อรูป: สูงสุด 50 MB (เก็บใน IndexedDB) · ถ้าถอยไปใช้ localStorage จะเหลือ 1.5 MB
export const WARN_ANIM_BYTES = 20 * 1024 * 1024; // ใหญ่กว่านี้เตือนก่อนใช้ (กินแรม/ทำให้บันทึกช้าลง)

// เพดานของ localStorage ต่างกันตามเบราว์เซอร์/เครื่อง จึง "ลองเขียนจริง" ว่ามีที่ว่างพอสำหรับข้อความขนาดนี้ไหม (แล้วลบทิ้งทันที)
export function hasRoomFor(chars: number): boolean {
  if (kvMode() === "idb") return kvUsedBytes() + chars * 2 <= kvLimitBytes(); // IndexedDB: เทียบกับเพดานที่คำนวณไว้ ไม่ต้องลองเขียนจริง
  const probe = "cbf_probe_tmp";
  try {
    kv.removeItem(probe);
    kv.setItem(probe, "0".repeat(chars));
    kv.removeItem(probe);
    return true;
  } catch {
    try { kv.removeItem(probe); } catch { /* ignore */ }
    return false;
  }
}

export function storageUsedChars(): number {
  let n = 0;
  try { for (let i = 0; i < kv.length; i++) { const k = kv.key(i); if (k) n += k.length + (kv.getItem(k)?.length ?? 0); } } catch { /* ignore */ }
  return n;
}

// ตรวจว่าไฟล์รูปเคลื่อนไหวจริงไหม: GIF = มี Graphic Control Extension ตั้งแต่ 2 เฟรม, WebP = มีแฟล็กอนิเมชัน (VP8X), PNG = มีชังก์ acTL (APNG)
export function isAnimatedImage(buf: Uint8Array): boolean {
  const asc = (a: number, b: number) => String.fromCharCode(...buf.subarray(a, b));
  if (buf.length > 10 && asc(0, 3) === "GIF") {
    let frames = 0;
    for (let i = 0; i + 3 < buf.length; i++) {
      if (buf[i] === 0x21 && buf[i + 1] === 0xf9 && buf[i + 2] === 0x04 && ++frames >= 2) return true;
    }
    return false;
  }
  if (buf.length > 30 && asc(0, 4) === "RIFF" && asc(8, 12) === "WEBP") {
    if (asc(12, 16) === "VP8X") return (buf[20] & 0x02) !== 0; // บิตอนิเมชัน
    return false;
  }
  if (buf.length > 40 && buf[0] === 0x89 && asc(1, 4) === "PNG") {
    for (let i = 8; i + 8 < buf.length; ) {
      const len = (buf[i] << 24) | (buf[i + 1] << 16) | (buf[i + 2] << 8) | buf[i + 3];
      const type = asc(i + 4, i + 8);
      if (type === "acTL") return true;
      if (type === "IDAT" || type === "IEND") return false;
      i += 12 + len;
    }
  }
  return false;
}

export class AnimatedImageError extends Error {
  constructor(public kind: "too-big" | "no-space", public bytes: number, public detail: string) { super(detail); }
}

// เตรียมรูปที่ผู้ใช้เลือกก่อนเก็บ: ไฟล์เคลื่อนไหวเก็บไฟล์เดิม (ไม่ย่อ จึงยังขยับได้) ส่วนรูปนิ่งย่อเป็น JPEG เหมือนเดิม
export async function prepareImage(file: File, opts?: { forceStatic?: boolean }): Promise<{ data: string; animated: boolean }> {
  const READ_LIMIT = 256 * 1024 * 1024; // ไฟล์ใหญ่กว่านี้ไม่อ่านเข้าแรมมาตรวจ (กันเบราว์เซอร์ค้าง)
  if (!opts?.forceStatic && file.type === "image/gif" && file.size > READ_LIMIT)
    throw new AnimatedImageError("too-big", file.size, `ไฟล์ขนาด ${(file.size / 1048576).toFixed(1)} MB ใหญ่เกิน ${(MAX_ANIM_BYTES / 1048576).toFixed(1)} MB`);
  if (!opts?.forceStatic && /^image\/(gif|webp|png|apng)/.test(file.type) && file.size <= READ_LIMIT) {
    const buf = new Uint8Array(await file.arrayBuffer());
    if (isAnimatedImage(buf)) {
      if (file.size > MAX_ANIM_BYTES) throw new AnimatedImageError("too-big", file.size, `ไฟล์ขนาด ${(file.size / 1048576).toFixed(1)} MB ใหญ่เกิน ${(MAX_ANIM_BYTES / 1048576).toFixed(1)} MB`);
      const data = await fileToBase64(file);
      if (!hasRoomFor(data.length + 80_000)) { // เผื่อที่ให้ข้อมูลการ์ดอื่น/ข้อความที่ต้องบันทึกตามหลังด้วย
        throw new AnimatedImageError("no-space", file.size, "พื้นที่เก็บข้อมูลของเบราว์เซอร์เหลือไม่พอสำหรับรูปเคลื่อนไหวนี้ (ลองลบรูป/การ์ดเก่า หรือ Export สำรองแล้วล้างข้อมูล)");
      }
      return { data, animated: true };
    }
  }
  return { data: await compressImage(file), animated: false };
}

// ชื่อผู้เล่น (แสดงในเกม / แชท)
const NAME_KEY = "cbf_player_name";
export const cleanPlayerName = (n: string) => n.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, 14);
export function getPlayerName(): string {
  try { return cleanPlayerName(kv.getItem(NAME_KEY) ?? ""); } catch { return ""; }
}
export function savePlayerName(name: string): void {
  try { kv.setItem(NAME_KEY, cleanPlayerName(name)); } catch { /* ignore */ }
}
