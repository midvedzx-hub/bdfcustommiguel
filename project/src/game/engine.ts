import { condBuffAmounts, deckBuddies, isOptionalSkill, SOUL_GRANT_KEYWORDS } from "@/types";
import type {
  AbilityOffer, CallZone, StatSrc, GameState, PlayerState, HandMod, Card, Flag, Deck, FieldCard, AutoEffectType, AutoTrigger, RuleSet, AttackTarget, FxEvent, FxInput, AutoSkill, CounterTiming, AutoEffect, SkillCond, CounterKey,
} from "@/types";
import { DEFAULT_RULES, TRIGGER_LABELS, callCostAmounts, canTransform, transformCostAmounts, isMonsterImpact, matchesType, callSelfEffect, withCallCostReduced, cardWorldIds } from "@/types";
import { uid } from "@/storage";
import { skillLines, condText } from "@/game/helpers";

export type Side = "host" | "guest";
export type { AttackTarget };
export type Result = { state: GameState; ok: boolean; msg: string };
export type CounterOption = (
  | { zone: "hand"; index: number }
  | { zone: "set"; index: number }       // การ์ดคว่ำในช่อง Set ใช้เป็น 【Counter】 (ใช้แล้วลงสุสาน)
  | { zone: "setAct"; index: number }    // การ์ด Set ที่เปิดอยู่: ใช้ Counter 【Act】 ของมัน (การ์ดยังอยู่ในช่อง Set ใช้ได้ 1 ครั้งต่อเทิร์น)
  | { zone: "field"; uid: string }
) & { discard?: number[]; skill?: number; position?: number }; // skill = ดัชนีสกิล Counter Act (ใน autoSkills) เมื่อการ์ดมี Act หลายอัน // position = ช่องมอนสเตอร์ที่เลือกลง (ใช้กับ Counter "คอลการ์ดใบนี้จากมือ" callSelf) // discard = ตำแหน่งการ์ดในมือที่เลือกทิ้งเป็นค่าใช้จ่าย (เมื่อสกิลมี "ทิ้งการ์ดบนมือ")

export const POSITION_NAMES = ["ซ้าย", "กลาง", "ขวา"];
const other = (s: Side): Side => (s === "host" ? "guest" : "host");
// ชื่อผู้เล่นที่แสดงใน log: ตั้งจากหน้าสนามเมื่อรู้ชื่อ (ว่าง = ใช้ชื่อเริ่มต้น)
const _names: Record<Side, string> = { host: "", guest: "" };
export function setPlayerNames(host: string, guest: string) { _names.host = host.trim(); _names.guest = guest.trim(); }
export const nameOf = (s: Side) => _names[s] || (s === "host" ? "ผู้สร้างห้อง" : "ผู้เข้าร่วม");

/* ------------------------------------------------------------------ */
/* Card cache                                                          */
/* ------------------------------------------------------------------ */
let _sizeCache: { [id: string]: number } = {};
export function setCardSizeCache(cards: Card[]) {
  _sizeCache = {};
  cards.forEach(c => { _sizeCache[c.id] = c.size; });
}

let _cardCache: { [id: string]: Card } = {};
export function setCardCache(cards: Card[]) {
  _cardCache = {};
  cards.forEach(c => { _cardCache[c.id] = c; });
}

export function getCard(cardId: string): Card | undefined {
  return _cardCache[cardId];
}

// การ์ดของ FieldCard รวมความสามารถที่ได้รับจาก Soul (soulGrant) — ใช้เมื่อต้องอ่านสกิลของการ์ดบนสนาม
export function cardOfFc(fc: FieldCard): Card | undefined {
  const c = getCard(fc.cardId);
  const extra = [...(fc.grantedSkills ?? []), ...(fc.tempGrantedSkills ?? [])];
  if (!c || extra.length === 0) return c;
  return { ...c, autoSkills: [...(c.autoSkills ?? []), ...extra] };
}

export function registerCards(cards: Card[]) {
  cards.forEach(c => {
    const existing = _cardCache[c.id];
    if (!existing) {
      _cardCache[c.id] = c;
    } else if (!existing.image && c.image) {
      _cardCache[c.id] = { ...existing, image: c.image };
    }
    if (_sizeCache[c.id] === undefined) _sizeCache[c.id] = c.size;
  });
}

export function setCardImage(id: string, image: string) {
  const c = _cardCache[id];
  if (c && !c.image) _cardCache[id] = { ...c, image };
}

export function missingImageIds(ids: string[]): string[] {
  return ids.filter(id => _cardCache[id] && !_cardCache[id].image);
}

/* ------------------------------------------------------------------ */
/* Internal mutable helpers (ทำงานบน state ที่ clone มาแล้วเท่านั้น)     */
/* ------------------------------------------------------------------ */
function fx(g: GameState, e: FxInput) {
  const id = (g.fxSeq ?? 0) + 1;
  g.fxSeq = id;
  g.fx = [...(g.fx ?? []), { ...e, id } as FxEvent].slice(-30);
}
// ไอเทมของผู้เล่น: ช่องไอเทมหลัก (item) + ไอเทมเพิ่มเติมที่ได้จากความสามารถ (extraItems) — ถ้า item ว่างก็ไม่มี extraItems (ตัวแรกจะเลื่อนขึ้นมาเป็นช่องหลักเอง)
export const itemsOf = (p: PlayerState): FieldCard[] => [...(p.item ? [p.item] : []), ...(p.extraItems ?? [])];
export const isItemUid = (p: PlayerState, uid: string): boolean => itemsOf(p).some(i => i.uid === uid);
// เอาไอเทมใบนั้นออกจากสนาม (ไม่ยุ่งกับ Soul/สุสาน — ผู้เรียกจัดการเอง) คืนค่าไอเทมที่เอาออก
function detachItem(p: PlayerState, uid: string): FieldCard | null {
  let out: FieldCard | null = null;
  if (p.item?.uid === uid) { out = p.item; p.item = null; }
  else if (p.extraItems) {
    const i = p.extraItems.findIndex(x => x.uid === uid);
    if (i >= 0) out = p.extraItems.splice(i, 1)[0];
  }
  // ช่องหลักว่าง: ไอเทมเพิ่มเติมตัวแรกเลื่อนขึ้นมาแทน
  if (!p.item && p.extraItems && p.extraItems.length > 0) p.item = p.extraItems.shift()!;
  if (p.extraItems && p.extraItems.length === 0) p.extraItems = undefined;
  return out;
}
const posOf = (g: GameState, side: Side, fc: FieldCard) => (isItemUid(g[side], fc.uid) ? -1 : fc.position);

function log(g: GameState, msg: string) {
  g.log = [...g.log, msg].slice(-80);
}

// การ์ดบนสนามที่ทำให้ฝั่งนี้ "ไม่แพ้ด้วยอะไรทั้งสิ้น" (ความสามารถ cannotLose — ถ้าถูก Nullify จะไม่มีผล) คืนชื่อการ์ดใบแรกที่เจอ
function loseProofBy(g: GameState, side: Side): string | null {
  const p = g[side];
  for (const fc of [...p.monsters, ...itemsOf(p)]) {
    const c = cardOfFc(fc);
    if (c && hasKeywordActive(fc, c, "cannotLose")) return c.name;
  }
  return null;
}

// quiet = ตรวจเงียบ ๆ (ตอนคำนวณสนามใหม่ — เผื่อการ์ดที่กันแพ้ออกจากสนามขณะ Life เป็น 0 จะแพ้ทันที)
function checkWin(g: GameState, quiet = false) {
  if (g.winner) return;
  for (const [side, label] of [["host", "ผู้สร้างห้อง"], ["guest", "ผู้เข้าร่วม"]] as [Side, string][]) {
    if (g[side].life > 0) continue;
    const by = loseProofBy(g, side);
    if (by) { if (!quiet) log(g, `${label} Life เหลือ 0 แต่ไม่แพ้ — ${by} ทำให้ไม่แพ้ด้วยอะไรทั้งสิ้น!`); continue; }
    g.winner = other(side);
    log(g, `${label} แพ้! Life เหลือ 0`);
    return;
  }
}

function syncGauge(p: PlayerState) {
  p.gauge = p.gaugePile.length;
}

function deckOut(g: GameState, side: Side) {
  if (g.winner || !g.rules.deckOutLose) return;
  const by = loseProofBy(g, side);
  if (by) { log(g, `${nameOf(side)} เด็คหมด แต่ไม่แพ้ — ${by} ทำให้ไม่แพ้ด้วยอะไรทั้งสิ้น!`); return; }
  g.winner = other(side);
  log(g, `${nameOf(side)} เด็คหมด! แพ้ทันที`);
}

function mDraw(g: GameState, side: Side, n: number, canLose = true): number {
  const p = g[side];
  let drawn = 0;
  for (let i = 0; i < n; i++) {
    if (p.deck.length === 0) {
      if (canLose) deckOut(g, side);
      break;
    }
    p.hand.push(p.deck.shift()!);
    drawn++;
  }
  if (drawn > 0) { log(g, `${nameOf(side)} จั่วการ์ด ${drawn} ใบ`); fx(g, { k: "draw", side, n: drawn }); }
  return drawn;
}

function mCharge(g: GameState, side: Side, n: number, canLose = true): number {
  const p = g[side];
  let moved = 0;
  for (let i = 0; i < n; i++) {
    if (p.deck.length === 0) {
      if (canLose) deckOut(g, side);
      break;
    }
    p.gaugePile.push(p.deck.shift()!);
    moved++;
  }
  syncGauge(p);
  if (moved > 0) { log(g, `${nameOf(side)} Charge เกจ +${moved}`); fx(g, { k: "charge", side, n: moved }); }
  return moved;
}

function mPayGauge(g: GameState, side: Side, n: number) {
  const p = g[side];
  for (let i = 0; i < n && p.gaugePile.length > 0; i++) {
    p.dropZone.push(p.gaugePile.shift()!);
  }
  syncGauge(p);
}

function mLife(g: GameState, side: Side, delta: number) {
  const p = g[side];
  p.life = Math.max(0, p.life + delta);
  log(g, `${nameOf(side)} ${delta >= 0 ? "ฟื้น" : "เสีย"} Life ${Math.abs(delta)} (เหลือ ${p.life})`);
  if (delta !== 0) fx(g, { k: "life", side, delta });
  checkWin(g);
}

/* ------------------------------------------------------------------ */
/* Stats / keywords                                                    */
/* ------------------------------------------------------------------ */
function continuousSum(card: Card, type: AutoEffectType): number {
  let sum = 0;
  card.autoSkills?.forEach(s => {
    if (s.trigger !== "continuous") return;
    s.effects.forEach(e => { if (e.type === type) sum += e.value; });
  });
  return sum;
}

export function statsOf(fc: FieldCard): { power: number; defense: number; critical: number } {
  const c = cardOfFc(fc);
  if (!c) return { power: 0, defense: 0, critical: 0 };
  return {
    power: c.power + fc.tempPower + (fc.manualPower ?? 0) + (fc.auraPower ?? 0) + continuousSum(c, "buffPower") + continuousSum(c, "powerPerSoul") * fc.soul.length,
    defense: c.defense + (fc.tempDefense ?? 0) + (fc.manualDefense ?? 0) + (fc.auraDefense ?? 0) + continuousSum(c, "buffDefense"),
    critical: c.critical + (fc.tempCritical ?? 0) + (fc.manualCritical ?? 0) + (fc.auraCritical ?? 0) + continuousSum(c, "buffCritical") + continuousSum(c, "criticalPerSoul") * fc.soul.length,
  };
}

// ---- อธิบายที่มาของตัวเลข (วางเมาส์ที่ Power/Defense/Critical/Size) ----
export type StatLine = { label: string; value: number };
export type StatExplain = { total: number; lines: StatLine[] };
export type AbilityInfo = { skill: AutoSkill; idx: number; source: string | null; temp: boolean; act?: { used: number; max: number } };
export type FcExplain = { power: StatExplain; defense: StatExplain; critical: StatExplain; size: StatExplain; abilities: AbilityInfo[] };

export function explainFc(fc: FieldCard, turn: number): FcExplain | null {
  const base = getCard(fc.cardId);
  const merged = cardOfFc(fc);
  if (!base || !merged) return null;
  const st = statsOf(fc);
  const ownN = base.autoSkills?.length ?? 0;
  const grantedN = fc.grantedSkills?.length ?? 0;
  const skills = merged.autoSkills ?? [];
  const build = (stat: "power" | "defense" | "critical" | "size", total: number, baseVal: number, buffType?: AutoEffectType, perType?: AutoEffectType, manual?: number): StatExplain => {
    const lines: StatLine[] = [{ label: "พื้นฐาน", value: baseVal }];
    skills.forEach((sk, i) => {
      if (sk.trigger !== "continuous") return;
      const who = sk.grantedBy ? `${sk.grantedBy} (ความสามารถที่ได้จากโซล)` : i >= ownN ? "ความสามารถที่ได้รับ" : `${base.name} (ความสามารถของการ์ดนี้)`;
      sk.effects.forEach(e => {
        if (buffType && e.type === buffType && e.value) lines.push({ label: who, value: e.value });
        if (perType && e.type === perType && e.value && fc.soul.length > 0) lines.push({ label: `${who} · ${e.value} ต่อโซล ${fc.soul.length} ใบ`, value: e.value * fc.soul.length });
      });
    });
    (fc.auraSrc ?? []).filter(x => x.stat === stat).forEach(x => lines.push({ label: x.label, value: x.v }));
    (fc.tempSrc ?? []).filter(x => x.stat === stat).forEach(x => lines.push({ label: `${x.label} (จนจบเทิร์น)`, value: x.v }));
    if (manual) lines.push({ label: "Sandbox ปรับเอง", value: manual });
    const sum = lines.reduce((a, l) => a + l.value, 0);
    if (sum !== total) lines.push({ label: "ส่วนอื่น/ปรับให้ไม่ต่ำกว่า 0", value: total - sum });
    return { total, lines };
  };
  const abilities: AbilityInfo[] = skills.map((sk, idx) => ({
    skill: sk,
    idx,
    source: sk.grantedBy ?? (idx >= ownN ? "ความสามารถที่ได้รับชั่วคราว" : null),
    temp: idx >= ownN + grantedN,
    act: sk.trigger === "onCounterAct" ? { used: actUses(fc, turn, idx), max: maxUses(sk) } : undefined,
  }));
  return {
    power: build("power", st.power, base.power, "buffPower", "powerPerSoul", fc.manualPower),
    defense: build("defense", st.defense, base.defense, "buffDefense", undefined, fc.manualDefense),
    critical: build("critical", st.critical, base.critical, "buffCritical", "criticalPerSoul", fc.manualCritical),
    size: build("size", sizeOfFc(fc), base.size, undefined, undefined, fc.manualSize),
    abilities,
  };
}

// ค่าของคีย์เวิร์ด (เช่น Soulguard 2 / Lifelink 3) = ค่าสูงสุดที่ตั้งไว้ในการ์ด, 0 = ไม่มีคีย์เวิร์ดนี้
export function keywordValue(card: Card, type: AutoEffectType): number {
  let v = 0;
  card.autoSkills?.forEach(s => {
    if (s.trigger !== "continuous" && s.trigger !== "onAttack") return;
    s.effects.forEach(e => { if (e.type === type) v = Math.max(v, Math.max(1, Math.floor(e.value))); });
  });
  return v;
}

// คีย์เวิร์ดอ่านได้จากสกิลถาวร และจาก "เมื่อโจมตี" (รองรับการ์ดเก่าที่สร้างไว้แล้ว)
export function hasKeyword(card: Card, type: AutoEffectType): boolean {
  return !!card.autoSkills?.some(
    s => (s.trigger === "continuous" || s.trigger === "onAttack") && s.effects.some(e => e.type === type)
  );
}

// สกิลนี้ยังทำงานอยู่ไหม: ปกติทำงานเมื่อการ์ดไม่ถูก Nullify แต่สกิลที่ติดธง "ไม่สามารถถูกยกเลิกได้" ทำงานเสมอ
// สกิลที่กัน Nullify: ติ๊กช่อง nullifyProof หรือมีเอฟเฟกต์ "ความสามารถนี้ไม่สามารถถูกยกเลิกด้วยความสามารถได้" อยู่ในสกิล
const skillWorks = (fc: FieldCard | null | undefined, sk: AutoSkill) => !fc?.nullified || !!sk.nullifyProof || sk.effects.some(e => e.type === "nullifyProofSelf");
// คีย์เวิร์ด (สกิลถาวร / เมื่อโจมตี) ที่ยังมีผลอยู่ — คำนึงถึง Nullify รายสกิล
function hasKeywordActive(fc: FieldCard | null | undefined, card: Card, type: AutoEffectType): boolean {
  return !!card.autoSkills?.some(s => (s.trigger === "continuous" || s.trigger === "onAttack") && skillWorks(fc, s) && s.effects.some(e => e.type === type));
}
function keywordValueActive(fc: FieldCard | null | undefined, card: Card, type: AutoEffectType): number {
  let v = 0;
  card.autoSkills?.forEach(s => {
    if ((s.trigger !== "continuous" && s.trigger !== "onAttack") || !skillWorks(fc, s)) return;
    s.effects.forEach(e => { if (e.type === type) v = Math.max(v, Math.max(1, Math.floor(e.value))); });
  });
  return v;
}
// ไม่สามารถถูกทำลายจากความสามารถของการ์ดคู่แข่งได้ (ไม่รวมการต่อสู้): ใช้ได้ตราบที่สกิลนี้ไม่ถูก Nullify
function isIndestructible(fc: FieldCard, card?: Card): boolean {
  return !!card && hasKeywordActive(fc, card, "indestructible");
}
// ไม่สามารถถูกยกเลิกความสามารถได้: Nullify ไม่มีผล
function isNullifyProof(card?: Card): boolean {
  return !!card && hasKeyword(card, "unnullifiable");
}
function nullifyMonster(g: GameState, m: FieldCard, srcName: string) {
  const c = cardOfFc(m);
  const nm = c?.name ?? "มอนสเตอร์";
  if (isNullifyProof(c)) { log(g, `${srcName} Nullify ${nm} ไม่ได้ — ความสามารถของ ${nm} ไม่สามารถถูกยกเลิกได้`); return; }
  m.nullified = true;
  log(g, `${srcName} Nullify! ความสามารถของ ${nm} ถูกยกเลิกจนจบเทิร์น`);
}

export function maxAttacks(card: Card): number {
  let n = 1;
  card.autoSkills?.forEach(s => {
    if (s.trigger !== "continuous" && s.trigger !== "onAttack") return;
    s.effects.forEach(e => {
      if (e.type === "doubleAttack") n = Math.max(n, 2);
      if (e.type === "tripleAttack") n = Math.max(n, 3);
      if (e.type === "quadrupleAttack") n = Math.max(n, 4);
      if (e.type === "hextupleAttack") n = Math.max(n, 6);
      if (e.type === "multiAttack") n = Math.max(n, Math.floor(e.value) || 1);
    });
  });
  return n;
}

function newFieldCard(cardId: string, position: number): FieldCard {
  return {
    uid: uid(), cardId, position, state: "stand",
    tempPower: 0, tempCritical: 0, tempDefense: 0, attacks: 0, soul: [],
  };
}

function findFc(p: PlayerState, fcUid: string): FieldCard | null {
  return p.monsters.find(m => m.uid === fcUid) ?? itemsOf(p).find(i => i.uid === fcUid) ?? null;
}

/* ------------------------------------------------------------------ */
/* Soul / destroy / effects                                            */
/* ------------------------------------------------------------------ */
// การ์ดที่ออกจาก Soul และมีสกิล "เมื่อการ์ดนี้ออกจาก Soul → คอลลงช่องใดก็ได้": เปิดให้กดคอลได้ภายในเทิร์นนี้ (จากมือ/สุสานที่การ์ดไปอยู่)
function offerLeaveSoul(g: GameState, side: Side, ids: string[], from: "hand" | "drop") {
  const p = g[side];
  ids.forEach(id => {
    const c = getCard(id);
    if (!callSelfEffect(c, "onLeaveSoul")) return;
    p.soulCallOffers = [...(p.soulCallOffers ?? []).filter(o => o.turn === g.turn), { cardId: id, from, turn: g.turn }];
    log(g, `${c!.name} ออกจาก Soul — คอลลงสนามได้ (กดปุ่ม “คอลจาก Soul”)`);
  });
}
// ---- LGND-Crossnize: การ์ดที่ผสานเข้า Soul แล้วถอดออกไม่ได้ (fc.crossnized = รายการ cardId ที่ล็อกอยู่ใน fc.soul) ----
// จำนวน Soul ที่ "ถอดได้" (ไม่นับใบที่ผสานไว้)
export function removableSoulCount(fc: FieldCard): number {
  return Math.max(0, fc.soul.length - (fc.crossnized?.length ?? 0));
}
// ดัชนีของ Soul ในโซลที่ถูกล็อก (ผสานแล้ว) — ใช้ใน UI/Sandbox
export function crossnizedSoulIndexes(fc: FieldCard): Set<number> {
  const left: Record<string, number> = {};
  (fc.crossnized ?? []).forEach(id => { left[id] = (left[id] ?? 0) + 1; });
  const out = new Set<number>();
  for (let i = fc.soul.length - 1; i >= 0; i--) {
    const id = fc.soul[i];
    if ((left[id] ?? 0) > 0) { left[id]--; out.add(i); }
  }
  return out;
}
// ดึง Soul ใบบนสุดที่ถอดได้ออกมา (ข้ามใบที่ผสานไว้) — ไม่มี = undefined
function popRemovableSoul(fc: FieldCard): string | undefined {
  const locked = crossnizedSoulIndexes(fc);
  for (let i = fc.soul.length - 1; i >= 0; i--) if (!locked.has(i)) return fc.soul.splice(i, 1)[0];
  return undefined;
}
function mRemoveSoul(g: GameState, side: Side, fc: FieldCard, n: number): number {
  const p = g[side];
  let moved = 0;
  const leftIds: string[] = [];
  for (let i = 0; i < n && removableSoulCount(fc) > 0; i++) {
    const id = popRemovableSoul(fc)!;
    p.dropZone.push(id);
    leftIds.push(id);
    moved++;
  }
  if (moved > 0) {
    offerLeaveSoul(g, side, leftIds, "drop");
    const card = cardOfFc(fc);
    log(g, `${card?.name ?? "การ์ด"} ถูกถอด Soul ${moved} ใบลงสุสาน`);
    fx(g, { k: "soulOut", side, uid: fc.uid, pos: posOf(g, side, fc), n: moved });
    if (card) applyEffects(g, side, card, "onSoulRemoved", { fc });
    fireSet(g, side, "onSoulRemoved", { fc }); // การ์ด Set ของเราที่รอ "เมื่อ Soul ถูกถอด"
    recalcAuras(g);
  }
  return moved;
}

// Soulguard: การ์ดที่จะถูกนำออกจากสนาม (ทำลาย / ดึงกลับมือ) ถอด Soul N ใบลงสุสานเพื่อ "อยู่ต่อ" ได้ (N = ค่า Soulguard, ปกติ 1)
// คืน true = กันสำเร็จ (การ์ดไม่ออกจากสนาม)
function trySoulguard(g: GameState, side: Side, m: FieldCard, card: Card | undefined, why: string): boolean {
  if (!card || keywordValue(card, "soulguard") <= 0) return false;
  if (!hasKeywordActive(m, card, "soulguard")) { log(g, `${card.name} ถูก Nullify — Soulguard ไม่ทำงาน`); return false; }
  if (g[side].soulguardOff) { log(g, `${nameOf(side)} ปิด Soulguard ไว้ — ${card.name} ไม่ใช้ Soulguard`); return false; }
  if (removableSoulCount(m) < 1) return false; // Soul ที่ผสาน (LGND-Crossnize) ใช้เป็นค่า Soulguard ไม่ได้
  log(g, `${card.name} ใช้ Soulguard! ถอด Soul 1 ใบ กัน${why}ออกจากสนาม (เหลือ Soul ${m.soul.length - 1})`);
  fx(g, { k: "guard", side, uid: m.uid, pos: m.position, left: removableSoulCount(m) - 1 });
  mRemoveSoul(g, side, m, 1);
  return true;
}

// ผู้เล่นเลือกเปิด/ปิดการใช้ Soulguard (เปิด = ถ้าจะออกจากสนามแล้วมี Soul จะถอดกันให้ทันที)
export function setSoulguardAuto(state: GameState, side: Side, on: boolean): GameState {
  if ((state[side].soulguardOff ?? false) === !on) return state;
  const g = structuredClone(state);
  g[side].soulguardOff = !on;
  log(g, `${nameOf(side)} ${on ? "เปิด" : "ปิด"} การใช้ Soulguard`);
  return g;
}

// เอฟเฟกต์ "ถาวร" ชนิดหนึ่งที่กำลังมีผลของ side — มาจากการ์ดบนสนาม (มอนสเตอร์/ไอเทม ที่ความสามารถยังไม่ถูก Nullify)
// และจากการ์ด Set ที่เปิดหน้าอยู่ในช่อง Set (เวท Set ถือว่าอยู่บนสนามและมีความสามารถถาวรทำงานตลอด; ไม่ถูก Nullify เพราะไม่ใช่การ์ดบนสนาม)
function passiveEffects(g: GameState, side: Side, type: AutoEffectType): { e: AutoEffect; holder: Card; fc: FieldCard | null }[] {
  const out: { e: AutoEffect; holder: Card; fc: FieldCard | null }[] = [];
  const scan = (c: Card, fc: FieldCard | null, skills: AutoSkill[]) => {
    skills.forEach(sk => {
      if (sk.trigger !== "continuous" || !skillWorks(fc, sk)) return;
      sk.effects.forEach(e => { if (e.type === type) out.push({ e, holder: c, fc }); });
    });
  };
  fieldCardsOf(g[side]).forEach(f => {
    const c = cardOfFc(f);
    if (c) scan(c, f, [...(c.autoSkills ?? []), ...(f.grantedSkills ?? []), ...(f.tempGrantedSkills ?? [])]);
  });
  activeSetCards(g[side]).forEach(c => scan(c, null, c.autoSkills ?? []));
  // ความสามารถถาวรประจำ Flag (ไม่ใช่การ์ดบนสนาม จึงไม่ถูก Nullify)
  const fs = g[side].flagSkills;
  if (fs && fs.length > 0) scan(flagAsCard(g, side), null, fs);
  return out;
}

// Flag ในร่างการ์ดจำลอง (ใช้เป็น "ผู้ถือความสามารถ" ตอนคำนวณ/แสดงข้อความ)
function flagAsCard(g: GameState, side: Side): Card {
  const p = g[side];
  return { id: `flag:${p.flagId}`, name: `Flag ${p.flagName ?? ""}`.trim(), type: "Spell", flagId: p.flagId, callCost: 0, callCostType: "Gauge", power: 0, critical: 0, defense: 0, size: 0, image: "", customText: "", autoSkills: p.flagSkills ?? [] } as unknown as Card;
}
// โบนัสกติกาถาวร (sizeLimitUp / setLimitUp / buddyGiftUp / drawUp) รวมจาก Flag และการ์ดบนสนาม/Set ของ side
function ruleBonus(g: GameState, side: Side, type: AutoEffectType): number {
  let n = 0;
  passiveEffects(g, side, type).forEach(({ e }) => { n += Math.max(0, Math.floor(e.value || 0)); });
  return n;
}
export const maxSizeOf = (g: GameState, side: Side) => g.rules.maxSize + ruleBonus(g, side, "sizeLimitUp");
export const maxSetOf = (g: GameState, side: Side) => g.rules.maxSet + ruleBonus(g, side, "setLimitUp");

// ความสามารถถาวร "protectDestroy": มีการ์ดบนสนามของ side (ที่ความสามารถยังไม่ถูก Nullify) คุ้มครองการ์ด fc ที่ชื่อ/คุณสมบัติ/World ตรงเงื่อนไข ไม่ให้ถูกทำลาย
// via = "effect" (จากความสามารถ) หรือ "battle" (จากการต่อสู้) — คืนชื่อการ์ดตัวให้การคุ้มครอง (หรือ null ถ้าไม่มี)
function destroyProtector(g: GameState, side: Side, target: FieldCard, via: "effect" | "battle"): string | null {
  const tc = cardOfFc(target);
  if (!tc) return null;
  const worlds = cardWorldIds(tc);
  for (const { e, holder } of passiveEffects(g, side, "protectDestroy")) {
    const scope = e.protectScope ?? "all";
    if (scope !== "all" && scope !== via) continue;
    const names = splitAlts(e.redName), attrs = splitAlts(e.redAttr), ws = e.redWorlds ?? [];
    if (names.length === 0 && attrs.length === 0 && ws.length === 0) continue;
    if (names.some(a => altHas(tc.name, a)) || attrs.some(a => altHas(tc.attribute, a)) || ws.some(w => worlds.includes(w))) return holder.name;
  }
  return null;
}

// via = "battle" ทำลายจากการต่อสู้ (กันด้วย Battle Proof) · "effect" (ค่าเริ่มต้น) ทำลายจากความสามารถ/เอฟเฟกต์ของการ์ดคู่แข่ง (กันด้วย "ไม่สามารถถูกทำลายจากความสามารถของการ์ดคู่แข่งได้")
// การทำลายหลายใบพร้อมกัน (เอฟเฟกต์เลือกเป้าหมายหลายใบ): คิดการคุ้มครองของทุกใบ "ก่อน" ทำลายใครเลย — ไม่งั้นถ้าตัวให้การคุ้มครองถูกทำลายก่อน ใบที่เหลือจะหมดการคุ้มครองกลางคัน
function shieldSnapshot(g: GameState, side: Side, uids: string[], via: "effect" | "battle" = "effect"): Map<string, string> {
  const out = new Map<string, string>();
  uids.forEach(u => {
    const fc = findFc(g[side], u);
    const by = fc ? destroyProtector(g, side, fc, via) : null;
    if (by) out.set(u, by);
  });
  return out;
}
function mDestroyMonster(g: GameState, side: Side, monsterUid: string, via: "effect" | "battle" = "effect", pre?: Map<string, string>): boolean {
  const p = g[side];
  const m = p.monsters.find(x => x.uid === monsterUid);
  if (!m) return false;
  const card = cardOfFc(m);
  if (via === "effect" && isIndestructible(m, card)) { log(g, `${card!.name} ไม่สามารถถูกทำลายจากความสามารถของการ์ดคู่แข่งได้ — รอด!`); return false; }
  const shieldedBy = pre ? pre.get(monsterUid) ?? null : destroyProtector(g, side, m, via);
  if (shieldedBy) { log(g, `${card!.name} ไม่ถูกทำลาย — ได้รับการคุ้มครองจาก ${shieldedBy}`); return false; }
  if (trySoulguard(g, side, m, card, "การถูกทำลาย")) return false;

  fx(g, { k: "destroy", side, uid: m.uid, cardId: m.cardId, pos: m.position });
  p.monsters = p.monsters.filter(x => x.uid !== monsterUid);
  p.dropZone.push(m.cardId, ...m.soul);
  offerLeaveSoul(g, side, m.soul, "drop");
  log(g, `${card?.name ?? "มอนสเตอร์"} ถูกทำลาย`);
  if (card) applyEffects(g, side, card, "onDestroyed");
  bumpCounter(g, side, "destroyed");
  if (card) { fireFieldTriggers(g, side, "onAllyDestroyed", card); fireFieldTriggers(g, other(side), "onEnemyDestroyed", card); } // มอนสเตอร์ใบอื่นที่ตอบสนอง
  // Lifelink: เมื่อการ์ดนี้ตาย เจ้าของโดนดาเมจตามค่า Lifelink
  const ll = card ? keywordValueActive(m, card, "lifelink") : 0;
  if (ll > 0 && !g.winner) {
    log(g, `Lifelink! ${card!.name} ตาย → ${nameOf(side)} โดนดาเมจ ${ll}`);
    takeDamage(g, side, ll);
  }
  return true;
}

// นำมอนสเตอร์ออกจากสนามโดยไม่ใช่การตาย (กลับมือ / ลงสุสาน / กลับบนเด็ค): ไม่ทำงาน onDestroyed / Lifelink — Soulguard กันได้ทุกแบบ
function mLeaveField(g: GameState, side: Side, monsterUid: string, dest: "hand" | "drop" | "deck"): boolean {
  const p = g[side];
  const m = p.monsters.find(x => x.uid === monsterUid);
  if (!m) return false;
  const card = cardOfFc(m);
  const label = dest === "hand" ? "ถูกดึงกลับมือ" : dest === "drop" ? "ถูกส่งลงสุสาน" : "ถูกใส่กลับเด็ค";
  if (trySoulguard(g, side, m, card, `การ${label.replace("ถูก", "ถูก")}`)) return false;
  fx(g, { k: "destroy", side, uid: m.uid, cardId: m.cardId, pos: m.position });
  p.monsters = p.monsters.filter(x => x.uid !== monsterUid);
  if (dest === "hand") p.hand.push(m.cardId);
  else if (dest === "drop") p.dropZone.push(m.cardId);
  else p.deck.unshift(m.cardId);
  p.dropZone.push(...m.soul); // Soul ลงสุสานเสมอ
  offerLeaveSoul(g, side, m.soul, "drop");
  log(g, `${card?.name ?? "มอนสเตอร์"} ${label}`);
  return true;
}

// เลือกการ์ดจากสุสานตามชนิด (นับจากใบที่ลงล่าสุด)
function shuffleInPlace<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
}
// การ์ดที่ใช้ "ร่าย" แล้วลงสุสาน (เวท / Impact) — มอนสเตอร์ไม้ตายที่ Impact Call ลงสนามเป็นมอนสเตอร์ ไม่ลงสุสาน
const isCastLike = (c?: Card | null) => !!c && (c.type === "Spell" || c.type === "Impact");

function soulSrcLabel(src?: string): string {
  return src === "deck" ? "บนกองเด็ค" : src === "hand" ? "มือ" : src === "handDrop" ? "มือหรือสุสาน" : "สุสาน";
}

function pickFromDrop(g: GameState, side: Side, n: number, filter?: string): string[] {
  const p = g[side];
  const out: string[] = [];
  for (let i = p.dropZone.length - 1; i >= 0 && out.length < n; i--) {
    const c = getCard(p.dropZone[i]);
    if (!matchesType(c, filter)) continue;
    out.push(p.dropZone.splice(i, 1)[0]);
  }
  return out;
}

// เอฟเฟกต์ที่เลือกเป้าหมายมอนสเตอร์ศัตรูได้
const TARGETED_EFFECTS: AutoEffectType[] = ["destroyOpponentMonster", "restOpponent", "nullifyOpponentMonster", "noStandOpponentMonster", "bounceOpponentMonster", "opponentMonsterToDrop", "opponentMonsterToDeck"];
const TARGET_LABEL: Partial<Record<AutoEffectType, string>> = {
  destroyOpponentMonster: "ทำลาย", restOpponent: "Rest", nullifyOpponentMonster: "ยกเลิกความสามารถ",
  noStandOpponentMonster: "ห้าม Stand", bounceOpponentMonster: "ดึงกลับมือ", opponentMonsterToDrop: "ส่งลงสุสาน", opponentMonsterToDeck: "ใส่กลับเด็ค",
};
export const targetEffectLabel = (t: AutoEffectType) => TARGET_LABEL[t] ?? String(t);

// ห้ามมอนสเตอร์ Stand จนจบเทิร์นนี้ (Stand กลับหลัง Double Attack / เอฟเฟกต์ Stand ไม่ได้ผล)
function blockStand(g: GameState, m: FieldCard, srcName: string, mode: "turn" | "next" = "turn") {
  m.noStandTurn = g.turn;
  if (mode === "next") m.noStandNext = true;
  log(g, `${srcName}: ${cardOfFc(m)?.name ?? "มอนสเตอร์"} ไม่สามารถ Stand ได้${mode === "next" ? " (รวมช่วง Stand ของเทิร์นถัดไปของเจ้าของ)" : "ในเทิร์นนี้"}`);
}
const standLocked = (g: GameState, m: FieldCard) => m.noStandTurn === g.turn || !!m.noStandNext;
function applyTargetEffect(g: GameState, side: Side, card: Card, type: AutoEffectType, uids: string[], noStand = false, noStandMode: "turn" | "next" = "turn") {
  const opp = other(side);
  uids.forEach(uid => {
    const m = g[opp].monsters.find(x => x.uid === uid);
    if (!m) return;
    const nm = cardOfFc(m)?.name ?? "มอนสเตอร์";
    switch (type) {
      case "destroyOpponentMonster": mDestroyMonster(g, opp, uid); break;
      case "restOpponent": m.state = "rest"; log(g, `${card.name} Rest ${nm}`); break;
      case "nullifyOpponentMonster": nullifyMonster(g, m, card.name); break;
      case "bounceOpponentMonster": mLeaveField(g, opp, uid, "hand"); break;
      case "opponentMonsterToDrop": mLeaveField(g, opp, uid, "drop"); break;
      case "opponentMonsterToDeck": mLeaveField(g, opp, uid, "deck"); break;
      default: break;
    }
    // ห้าม Stand: เป็นเอฟเฟกต์เดี่ยว หรือพ่วงกับ Rest / Nullify (ตัวเดียวกับที่เลือก) — ใช้ได้เมื่อมอนสเตอร์ยังอยู่บนสนาม
    const still = g[opp].monsters.find(x => x.uid === uid);
    if (still && (noStand || type === "noStandOpponentMonster")) blockStand(g, still, card.name, noStandMode);
  });
}

// เลือกความสามารถ 1 อย่างจากกลุ่มตัวเลือกของการ์ด (เช่น เวทที่ "เลือกใช้ 1 อย่าง")
export function resolveModeChoice(state: GameState, side: Side, optionIndex: number): Result {
  const pt = state.pendingTarget;
  if (!pt || pt.side !== side || !pt.choice) return { state, ok: false, msg: "ไม่มีการเลือกความสามารถที่รอคุณอยู่" };
  const opt = pt.choice.options[optionIndex];
  if (!opt) return { state, ok: false, msg: "เลือกตัวเลือกที่ไม่มีอยู่" };
  const g = structuredClone(state);
  g.pendingTarget = null;
  const card = getCard(pt.cardId);
  if (card) {
    log(g, `${card.name}: ${nameOf(side)} เลือก “${opt.label}”`);
    const baseFc = pt.choice.fcUid ? findFc(g[side], pt.choice.fcUid) ?? undefined : undefined;
    runSkills(g, side, card, [opt.skill, ...(pt.cont?.skills ?? [])], { fc: baseFc });
  }
  recalcAuras(g);
  if (pt.resumeCounter) afterCounter(g, side);
  return { state: g, ok: true, msg: "เลือกความสามารถแล้ว" };
}

export function resolveTargetChoice(state: GameState, side: Side, uids: string[]): Result {
  const pt = state.pendingTarget;
  if (!pt || pt.side !== side) return { state, ok: false, msg: "ไม่มีการเลือกเป้าหมายที่รอคุณอยู่" };
  if (pt.choice) return { state, ok: false, msg: "ต้องเลือกความสามารถที่จะใช้ก่อน" };
  const need = Math.min(pt.n, pt.candidates.length);
  if (new Set(uids).size !== uids.length || uids.length !== need) return { state, ok: false, msg: `ต้องเลือกเป้าหมาย ${need} ตัว` };
  if (uids.some(u => !pt.candidates.includes(u))) return { state, ok: false, msg: "เลือกเป้าหมายที่เลือกไม่ได้" };
  const g = structuredClone(state);
  g.pendingTarget = null;
  const card = getCard(pt.cardId);
  if (card) {
    applyTargetEffect(g, side, card, pt.effType, uids, !!pt.noStand, pt.noStandMode ?? "turn");
    if (pt.cont && pt.cont.skills.length > 0 && !g.winner) {
      const baseFc = pt.cont.fcUid ? findFc(g[side], pt.cont.fcUid) ?? undefined : undefined;
      runSkills(g, side, card, pt.cont.skills, { fc: baseFc });
    }
  }
  recalcAuras(g);
  if (pt.resumeCounter) afterCounter(g, side);
  return { state: g, ok: true, msg: "เลือกเป้าหมายแล้ว" };
}

// ---------------------------------------------------------------------------
// เงื่อนไขเพิ่มเติม (skill.when) + ตัวกรองเหตุการณ์ (skill.event) ของสกิล
// ---------------------------------------------------------------------------
type SkillCtx = { fc?: FieldCard; all?: boolean; eventCard?: Card; onlyOptional?: boolean; fromOffer?: boolean };
const cmpNum = (a: number, op: "gte" | "lte" | "eq" | undefined, b: number) => op === "lte" ? a <= b : op === "eq" ? a === b : a >= b;
function textMatchesCard(c: Card | undefined, match: "attr" | "name" | undefined, text: string | undefined): boolean {
  const alts = splitAlts(text);
  if (alts.length === 0) return true;      // ว่าง = ไม่กรอง
  if (!c) return false;
  return alts.some(a => (match === "name" ? altHas(c.name, a) : altHas(c.attribute, a)));
}
function evalCond(g: GameState, side: Side, ctx: SkillCtx, c: SkillCond): boolean {
  const me = g[side], op = g[other(side)];
  const v = c.value;
  switch (c.kind) {
    case "life": return cmpNum(me.life, c.op, v);
    case "oppLife": return cmpNum(op.life, c.op, v);
    case "gauge": return cmpNum(me.gaugePile.length, c.op, v);
    case "oppGauge": return cmpNum(op.gaugePile.length, c.op, v);
    case "hand": return cmpNum(me.hand.length, c.op, v);
    case "oppHand": return cmpNum(op.hand.length, c.op, v);
    case "drop": return cmpNum(me.dropZone.length, c.op, v);
    case "oppDrop": return cmpNum(op.dropZone.length, c.op, v);
    case "deck": return cmpNum(me.deck.length, c.op, v);
    case "soul": return cmpNum(ctx.fc?.soul.length ?? 0, c.op, v);
    case "monsters": return cmpNum(me.monsters.length, c.op, v);
    case "oppMonsters": return cmpNum(op.monsters.length, c.op, v);
    case "myTurn": return (g.currentTurn === side) === (v >= 1);
    case "counter": return cmpNum(getCounter(g, side, c.counter ?? "atk", c.scope ?? "turn"), c.op, v);
    case "selfCritical": return !!ctx.fc && cmpNum(statsOf(ctx.fc).critical, c.op, v);
    case "selfPower": return !!ctx.fc && cmpNum(statsOf(ctx.fc).power, c.op, v);
    case "selfDefense": return !!ctx.fc && cmpNum(statsOf(ctx.fc).defense, c.op, v);
    case "selfState": return !!ctx.fc && ((ctx.fc.state === "stand") === (v >= 1));
    case "items": return cmpNum(itemsOf(me).length, c.op, v);
    case "buddyCalled": return !!me.buddyCalledThisGame === (v >= 1);
    case "dropHas": return cmpNum(me.dropZone.filter(id => textMatchesCard(getCard(id), c.match, c.text)).length, c.op, Math.max(0, v));
    case "handHas": return cmpNum(me.hand.filter(id => textMatchesCard(getCard(id), c.match, c.text)).length, c.op, Math.max(0, v));
    case "fieldHas": {
      const pools = c.where === "opponent" ? [op] : c.where === "any" ? [me, op] : [me];
      const n = pools.reduce((s, q) => s + fieldPresenceOf(q).filter(f => textMatchesCard(f.c, c.match, c.text)).length, 0); // การ์ด Set นับเป็นการ์ดบนสนาม
      return cmpNum(n, c.op, Math.max(0, v));
    }
    default: return true;
  }
}
// ตัวนับเหตุการณ์ของผู้เล่น (นับทั้งเกม + นับต่อเทิร์น — รีเซ็ตเองเมื่อ g.turn เปลี่ยน)
function bumpCounter(g: GameState, side: Side, key: CounterKey, by = 1) {
  const p = g[side];
  const c = p.cnt ?? (p.cnt = { game: {}, turnNo: g.turn, turn: {} });
  if (c.turnNo !== g.turn) { c.turnNo = g.turn; c.turn = {}; }
  c.game[key] = (c.game[key] ?? 0) + by;
  c.turn[key] = (c.turn[key] ?? 0) + by;
}
export function getCounter(g: GameState, side: Side, key: CounterKey, scope: "turn" | "game" = "turn"): number {
  const c = g[side].cnt;
  if (!c) return 0;
  if (scope === "game") return c.game[key] ?? 0;
  return c.turnNo === g.turn ? c.turn[key] ?? 0 : 0;
}
// ผู้เล่นได้รับดาเมจ n: ลด Life + นับ + ให้การ์ดบนสนามที่มี “เมื่อเราได้รับดาเมจ” ตอบสนอง (ยังไม่แพ้เท่านั้น)
function takeDamage(g: GameState, side: Side, n: number) {
  n = capDamage(g, side, n); // เพดานดาเมจต่อครั้ง (damageCap) — เช็กซ้ำอีกชั้นเผื่อดาเมจที่ไม่ผ่านจุดคำนวณปกติ (เช่น Lifelink)
  if (n <= 0) return;
  mLife(g, side, -n);
  bumpCounter(g, side, "dmg");
  if (!g.winner) fireFieldTriggers(g, side, "onDamaged");
}

// ตรวจว่าสกิลนี้ "ผ่านเงื่อนไข" หรือไม่ (ตัวกรองเหตุการณ์ไม่ผ่าน = เงียบ ๆ ไม่ทำงาน · เงื่อนไขเพิ่มเติมไม่ผ่าน = ลงบันทึกให้เห็น)
export function skillGateOk(g: GameState, side: Side, card: Card, sk: AutoSkill, ctx: SkillCtx): boolean {
  if (sk.event) {
    const ec = ctx.eventCard;
    if (!ec) return false;
    const t = sk.event.cardType;
    if (t && t !== "any" && ec.type !== t) return false;
    if (!textMatchesCard(ec, sk.event.match, sk.event.text)) return false;
  }
  if (sk.when && sk.when.length > 0 && sk.trigger !== "continuous") {
    const bad = sk.when.find(c => !evalCond(g, side, ctx, c));
    if (bad) { log(g, `${card.name}: เงื่อนไขไม่ครบ (ต้องการ ${condText(bad)}) — ความสามารถไม่ทำงาน`); return false; }
  }
  return true;
}
const gameBusy = (g: GameState) => !!(g.pendingTarget || g.pendingLook || g.pendingSoul || g.pendingZoneCall || g.winner);
// ทริกเกอร์ที่ "การ์ดอื่นบนสนาม" ตอบสนองต่อเหตุการณ์ (ร่ายเวท / ลงมอนสเตอร์ / มอนสเตอร์ถูกทำลาย)
// owner = เจ้าของการ์ดที่ตอบสนอง · eventCard = การ์ดที่เป็นเหตุการณ์ · exceptUid = ข้ามการ์ดใบนี้ (เช่น ใบที่เพิ่งลง)
// หมายเหตุ: ถ้ามีการรอเลือกค้างอยู่ (เช่น เวทที่ต้องเลือกเป้าหมาย) การตอบสนองจะถูกข้ามพร้อมบันทึก ไม่ให้ชนกัน
function fireFieldTriggers(g: GameState, owner: Side, trigger: AutoTrigger, eventCard?: Card, exceptUid?: string | string[]) {
  const reacts = (c: Card | undefined) => !!c && (c.autoSkills ?? []).some(sk => sk.trigger === trigger);
  const skip = Array.isArray(exceptUid) ? exceptUid : exceptUid ? [exceptUid] : [];
  const fcs = fieldCardsOf(g[owner]).filter(f => !skip.includes(f.uid) && reacts(cardOfFc(f)));
  const sets = g[owner].setZone.filter(id => { const c = getCard(id); return !!c && hasSetKeyword(c) && reacts(c); });
  if (fcs.length + sets.length === 0) return;
  // ถ้ามีการรอเลือกค้างอยู่: ความสามารถแบบ "บังคับ" ข้ามไป (บันทึกไว้) แต่แบบ "ไม่บังคับ" ยังขึ้นเป็นตัวเลือกให้ใช้ได้
  const busyAtStart = gameBusy(g);
  if (busyAtStart) {
    const hasMandatory = [...fcs.map(f => cardOfFc(f)), ...sets.map(id => getCard(id))].some(c => (c?.autoSkills ?? []).some(sk => sk.trigger === trigger && !isOptionalSkill(sk)));
    if (hasMandatory) log(g, `(ความสามารถ “${TRIGGER_LABELS.find(t => t.value === trigger)?.label ?? trigger}” ของ ${nameOf(owner)} ที่เป็นแบบบังคับข้ามไป เพราะกำลังรอเลือกอยู่)`);
  }
  fcs.forEach(f => {
    const c = cardOfFc(f);
    if (c && g[owner].monsters.concat(itemsOf(g[owner])).some(x => x.uid === f.uid)) applyEffects(g, owner, c, trigger, { fc: f, eventCard, onlyOptional: busyAtStart || gameBusy(g) });
  });
  fireSet(g, owner, trigger, { eventCard, onlyOptional: busyAtStart || gameBusy(g) });
}
// ---- ความสามารถแบบไม่บังคับ: ข้อเสนอที่รอเจ้าของกดใช้ ----
function queueAbilityOffer(g: GameState, side: Side, card: Card, sk: AutoSkill, ctx: SkillCtx) {
  const p = g[side];
  const offer: AbilityOffer = {
    id: Math.random().toString(36).slice(2, 10),
    cardId: card.id,
    fcUid: ctx.fc?.uid,
    skill: { ...sk, optional: false, when: undefined, event: undefined }, // เงื่อนไขเช็กแล้วตอนเกิดเหตุ ไม่เช็กซ้ำตอนกดใช้
    turn: g.turn,
    eventCardId: ctx.eventCard?.id,
  };
  p.abilityOffers = [...(p.abilityOffers ?? []).filter(o => o.turn === g.turn), offer];
  log(g, `${card.name}: ${nameOf(side)} ใช้ความสามารถนี้ได้ (ไม่บังคับ) — เลือกใช้หรือข้ามก็ได้`);
}
const offerAlive = (state: GameState, side: Side, o: AbilityOffer) => {
  const p = state[side];
  return o.fcUid ? !!findFc(p, o.fcUid) : p.setZone.includes(o.cardId);
};
const offerCost = (sk: AutoSkill) => ({ gauge: Math.max(0, Math.floor(sk.cost?.gauge ?? 0)), life: Math.max(0, Math.floor(sk.cost?.life ?? 0)), deck: Math.max(0, Math.floor(sk.cost?.deckToDrop ?? 0)) });
export type AbilityOfferView = { id: string; cardId: string; fcUid?: string; skill: AutoSkill; costLabel: string; affordable: boolean };
export function abilityOffers(state: GameState, side: Side): AbilityOfferView[] {
  const p = state[side];
  return (p.abilityOffers ?? []).filter(o => o.turn === state.turn && offerAlive(state, side, o)).map(o => {
    const c = offerCost(o.skill);
    const parts: string[] = [];
    if (c.gauge > 0) parts.push(`เกจ ${c.gauge}`);
    if (c.life > 0) parts.push(`Life ${c.life}`);
    if (c.deck > 0) parts.push(`ทิ้งเด็ค ${c.deck}`);
    const affordable = p.gaugePile.length >= c.gauge && (c.life === 0 || p.life > c.life) && p.deck.length >= c.deck;
    return { id: o.id, cardId: o.cardId, fcUid: o.fcUid, skill: o.skill, costLabel: parts.join(" + "), affordable };
  });
}
export function useAbilityOffer(state: GameState, side: Side, offerId: string): Result {
  if (state.winner) return { state, ok: false, msg: "เกมจบแล้ว" };
  if (gameBusy(state) || state.pendingFreeCall) return { state, ok: false, msg: "กำลังรอเลือกอยู่ เลือกให้เสร็จก่อน" };
  const p0 = state[side];
  const o = (p0.abilityOffers ?? []).find(x => x.id === offerId && x.turn === state.turn);
  if (!o || !offerAlive(state, side, o)) return { state, ok: false, msg: "ความสามารถนี้ใช้ไม่ได้แล้ว (หมดเทิร์นหรือการ์ดออกจากสนามแล้ว)" };
  const view = abilityOffers(state, side).find(v => v.id === offerId);
  if (view && !view.affordable) return { state, ok: false, msg: `จ่ายค่าใช้จ่ายไม่พอ (${view.costLabel})` };
  const g = structuredClone(state);
  const p = g[side];
  const cost = offerCost(o.skill);
  if (cost.gauge > 0) mPayGauge(g, side, cost.gauge);
  if (cost.life > 0) mLife(g, side, -cost.life);
  for (let i = 0; i < cost.deck && p.deck.length > 0; i++) p.dropZone.push(p.deck.shift()!);
  p.abilityOffers = (p.abilityOffers ?? []).filter(x => x.id !== offerId);
  const card = getCard(o.cardId);
  if (card) {
    const fc = o.fcUid ? findFc(p, o.fcUid) ?? undefined : undefined;
    log(g, `${nameOf(side)} เลือกใช้ความสามารถของ ${card.name}`);
    runSkills(g, side, card, [o.skill], { fc, all: !fc, eventCard: o.eventCardId ? getCard(o.eventCardId) : undefined, fromOffer: true });
  }
  recalcAuras(g);
  return { state: g, ok: true, msg: "ใช้ความสามารถแล้ว" };
}
export function dismissAbilityOffer(state: GameState, side: Side, offerId: string): GameState {
  const g = structuredClone(state);
  g[side].abilityOffers = (g[side].abilityOffers ?? []).filter(x => x.id !== offerId);
  return g;
}

// เวท/Impact ถูกร่ายสำเร็จ (ไม่ถูกยกเลิก)
function fireCastTriggers(g: GameState, caster: Side, card: Card) {
  bumpCounter(g, caster, "spell");
  fireFieldTriggers(g, caster, "onOwnCast", card);
  fireFieldTriggers(g, other(caster), "onOppCast", card);
}

function applyEffects(
  g: GameState,
  side: Side,
  card: Card,
  trigger: AutoTrigger,
  ctx?: SkillCtx
) {
  runSkills(g, side, card, (card.autoSkills ?? []).filter(sk => sk.trigger === trigger), ctx ?? {});
}

// ทำงานตามรายการสกิล (แยกออกมาเพื่อให้ "ดูกอง แล้วเลือก" หยุดรอผู้เล่นแล้วไปต่อได้)
function runSkills(
  g: GameState,
  side: Side,
  card: Card,
  skills: AutoSkill[],
  ctx: SkillCtx
) {
  const opp = other(side);
  if (ctx.onlyOptional) skills = skills.filter(sk => isOptionalSkill(sk)); // กำลังรอเลือกอยู่: ทำเฉพาะแบบไม่บังคับ (ขึ้นเป็นตัวเลือก)
  skills = skills.filter(sk => skillGateOk(g, side, card, sk, ctx)); // เงื่อนไขเพิ่มเติม / ตัวกรองเหตุการณ์ (เช็กครั้งเดียวตอนเริ่ม)
  if (!ctx.fromOffer) {
    // สกิลแบบไม่บังคับ: ไม่ทำงานทันที ขึ้นเป็นตัวเลือกให้เจ้าของกดใช้เองภายในเทิร์นนี้
    const queued = skills.filter(sk => isOptionalSkill(sk));
    if (queued.length > 0) {
      queued.forEach(sk => queueAbilityOffer(g, side, card, sk, ctx));
      skills = skills.filter(sk => !queued.includes(sk));
    }
  }
  for (let si = 0; si < skills.length; si++) {
    let skill = skills[si];
    // กลุ่มตัวเลือก: สกิลกลุ่มเดียวกันทำงานแค่อันเดียวที่ผู้เล่นเลือก (เจอสมาชิกตัวแรกของกลุ่มแล้วหยุดถาม ที่เหลือของกลุ่มข้ามไป)
    if (skill.choiceGroup !== undefined) {
      const gid = skill.choiceGroup;
      if (skills.findIndex(sk => sk.choiceGroup === gid) !== si) continue;
      const members = skills.filter(sk => sk.choiceGroup === gid);
      const rest = skills.filter((sk, i) => i > si && sk.choiceGroup !== gid);
      const strip = (sk: AutoSkill): AutoSkill => ({ ...sk, choiceGroup: undefined });
      if (members.length > 1) {
        g.pendingTarget = {
          side, cardId: card.id, effType: "restOpponent", n: 0, candidates: [],
          choice: { options: members.map((sk, i) => ({ label: sk.choiceLabel?.trim() || `ตัวเลือก ${i + 1}`, skill: strip(sk) })), fcUid: ctx.fc?.uid },
          cont: rest.length > 0 ? { skills: rest, fcUid: ctx.fc?.uid } : null,
        };
        log(g, `${card.name}: ${nameOf(side)} เลือกความสามารถที่จะใช้ 1 อย่าง (${members.map((sk, i) => sk.choiceLabel?.trim() || `ตัวเลือก ${i + 1}`).join(" / ")})`);
        return;
      }
      skill = strip(members[0]); // มีตัวเลือกเดียว = ใช้เลย
    }
    for (let ei = 0; ei < skill.effects.length; ei++) {
      const eff = skill.effects[ei];
      if (g.winner) return;
      const n = Math.max(0, Math.floor(eff.value));
      let abort = false;
      // เอฟเฟกต์ที่ต้อง "เลือกเป้าหมาย": ถ้าศัตรูมีให้เลือกมากกว่าจำนวนที่ต้องใช้ ให้หยุดรอผู้เล่นเลือก
      if (TARGETED_EFFECTS.includes(eff.type) && n > 0) {
        const cands = g[opp].monsters.filter(m => eff.type !== "restOpponent" || m.state === "stand");
        if (cands.length > n) {
          const restOfSkill = skill.effects.slice(ei + 1);
          const restSkills: AutoSkill[] = [...(restOfSkill.length > 0 ? [{ ...skill, effects: restOfSkill, when: undefined, event: undefined }] : []), ...skills.slice(si + 1)];
          g.pendingTarget = {
            side, cardId: card.id, effType: eff.type, n, candidates: cands.map(m => m.uid), noStand: !!eff.noStand, noStandMode: eff.noStandMode ?? "turn",
            cont: restSkills.length > 0 ? { skills: restSkills, fcUid: ctx.fc?.uid } : null,
          };
          log(g, `${card.name}: ${nameOf(side)} เลือกเป้าหมายมอนสเตอร์ศัตรู ${n} ตัว (${TARGET_LABEL[eff.type] ?? eff.type})`);
          return;
        }
      }
      if (eff.type === "destroyDefenseLE") {
        // ทำลายมอนสเตอร์ศัตรูที่ Defense ≤ N (ค่าปัจจุบันรวมบัฟ): ตัวที่เข้าเงื่อนไขมากกว่าจำนวนที่ทำลาย → ผู้เล่นเลือกเอง
        const limit = Math.floor(eff.value);
        const cnt = Math.max(1, Math.floor(eff.destroyCount ?? 1));
        const cands = g[opp].monsters.filter(m => statsOf(m).defense <= limit);
        if (cands.length === 0) { log(g, `${card.name}: ศัตรูไม่มีมอนสเตอร์ที่ Defense ${limit} หรือต่ำกว่า — ความสามารถไม่ได้ผล`); continue; }
        if (cands.length > cnt) {
          const restOfSkill = skill.effects.slice(ei + 1);
          const restSkills: AutoSkill[] = [...(restOfSkill.length > 0 ? [{ ...skill, effects: restOfSkill, when: undefined, event: undefined }] : []), ...skills.slice(si + 1)];
          g.pendingTarget = {
            side, cardId: card.id, effType: "destroyOpponentMonster", n: cnt, candidates: cands.map(m => m.uid), noStand: false, noStandMode: "turn",
            cont: restSkills.length > 0 ? { skills: restSkills, fcUid: ctx.fc?.uid } : null,
          };
          log(g, `${card.name}: ${nameOf(side)} เลือกมอนสเตอร์ศัตรู ${cnt} ตัวที่ Defense ${limit} หรือต่ำกว่า เพื่อทำลาย`);
          return;
        }
        log(g, `${card.name}: ทำลายมอนสเตอร์ศัตรูที่ Defense ${limit} หรือต่ำกว่า`);
        { const pre = shieldSnapshot(g, opp, cands.map(m => m.uid)); cands.forEach(m => mDestroyMonster(g, opp, m.uid, "effect", pre)); }
        continue;
      }
      if (eff.type === "callFromZone" || eff.type === "equipItemFromZone") {
        const kind: "Monster" | "Item" = eff.type === "equipItemFromZone" ? "Item" : "Monster";
        const noun = kind === "Item" ? "ไอเทม" : "มอนสเตอร์";
        const zones = eff.callZones && eff.callZones.length ? eff.callZones : (kind === "Item" ? (["hand", "drop", "deck"] as CallZone[]) : (["drop", "deck"] as CallZone[]));
        const probe = { side, cardId: card.id, kind, n: Math.max(1, n), zones, condMatch: eff.condMatch, condText: eff.condText, pay: !!eff.payCallCost, shuffle: !!eff.shuffleAfter, usedDeck: false, cont: null };
        if (zoneCallOptions(g, probe).length === 0) {
          log(g, `${card.name}: ${kind === "Item" ? "ไม่มีไอเทมที่ตรงเงื่อนไขในโซนที่ระบุให้ติดตั้ง (หรือจ่ายค่าใช้จ่ายไม่ไหว / ไม่มีการ์ดเงื่อนไขบนสนาม)" : "ไม่มีมอนสเตอร์ที่ตรงเงื่อนไขในสุสาน/เด็คให้คอล (หรือช่อง/Size ไม่พอ)"}`);
          if (eff.shuffleAfter && zones.includes("deck")) { shuffleInPlace(g[side].deck); }
        } else {
          const restOfSkill = skill.effects.slice(ei + 1);
          const restSkills: AutoSkill[] = [...(restOfSkill.length > 0 ? [{ ...skill, effects: restOfSkill, when: undefined, event: undefined }] : []), ...skills.slice(si + 1)];
          g.pendingZoneCall = { ...probe, cont: restSkills.length > 0 ? { skills: restSkills, fcUid: ctx.fc?.uid } : null };
          log(g, `${card.name}: ${nameOf(side)} เลือก${noun}${eff.condText ? `ที่มี${eff.condMatch === "name" ? "ชื่อ" : "คุณสมบัติ"} “${eff.condText}” ` : ""}จาก${zones.map(z => ZONE_CALL_NAME[z]).join("หรือ")} เพื่อ${kind === "Item" ? "ติดตั้งเพิ่ม" : "คอลลงสนาม"}ได้สูงสุด ${Math.max(1, n)} ${kind === "Item" ? "ใบ" : "ตัว"}`);
          return;
        }
        continue;
      }
      switch (eff.type) {
        case "draw": mDraw(g, side, n); break;
        case "addGauge": mCharge(g, side, n); break;
        case "addLife": mLife(g, side, n); break;
        case "reduceLife": {
          const counterCut = g.spellReduce && g.spellReduce.side === opp ? g.spellReduce.by : 0;
          const cut = Math.min(n, counterCut + damageCutOf(g, opp)); // Counter ลดดาเมจ + ความสามารถถาวรของฝั่งผู้รับ
          if (cut > 0) log(g, `ลดดาเมจจาก ${card.name}: ${n} → ${n - cut}${counterCut > 0 && damageCutOf(g, opp) > 0 ? " (Counter + ความสามารถถาวร)" : counterCut > 0 ? " (Counter)" : " (ความสามารถถาวร)"}`);
          const afterCut = n - cut;
          const dmgFinal = capDamage(g, opp, afterCut);
          if (dmgFinal < afterCut) log(g, `เพดานดาเมจของ ${nameOf(opp)}: ${afterCut} → ${dmgFinal} (ความสามารถถาวร)`);
          if (dmgFinal <= 0) { log(g, `${card.name} ทำดาเมจตรงไม่ได้ — ถูกลดเหลือ 0`); break; }
          log(g, `${card.name} ทำดาเมจตรง ${dmgFinal}`);
          takeDamage(g, opp, dmgFinal);
          break;
        }
        case "destroyOpponentMonster": {
          const order = [1, 0, 2];
          const targets = [...g[opp].monsters]
            .sort((a, b) => order.indexOf(a.position) - order.indexOf(b.position))
            .slice(0, n);
          { const pre = shieldSnapshot(g, opp, targets.map(m => m.uid)); targets.forEach(m => mDestroyMonster(g, opp, m.uid, "effect", pre)); }
          break;
        }
        case "destroyWeaker": {
          const keys: ("power" | "critical" | "defense")[] = eff.cmpStats && eff.cmpStats.length ? eff.cmpStats : ["power"];
          const rn = (eff.refName ?? "").trim().toLowerCase();
          const refs = rn ? fieldCardsOf(g[side]).filter(f => textHas(cardOfFc(f)?.name, rn)) : (ctx.fc ? [ctx.fc] : []);
          if (refs.length === 0) { log(g, `${card.name}: ไม่มี “${eff.refName?.trim() || card.name}” อยู่ในสนามของเรา — ความสามารถไม่ทำงาน`); break; }
          // ค่าอ้างอิง = ค่าสูงสุดของแต่ละสถานะในบรรดาการ์ดที่ชื่อตรง
          const ref = { power: 0, critical: 0, defense: 0 };
          refs.forEach(r => { const s = statsOf(r); ref.power = Math.max(ref.power, s.power); ref.critical = Math.max(ref.critical, s.critical); ref.defense = Math.max(ref.defense, s.defense); });
          const weaker = (fc: FieldCard) => {
            const s = statsOf(fc);
            const tests = keys.map(k => s[k] < ref[k]);
            return eff.cmpMode === "any" ? tests.some(Boolean) : tests.every(Boolean);
          };
          const label = keys.map(k => `${k === "power" ? "Power" : k === "critical" ? "Critical" : "Defense"} ${ref[k]}`).join(" / ");
          const scopeAll = (eff.destroyScope ?? (eff.includeItem ? "all" : "monster")) === "all";
          const victims = g[opp].monsters.filter(weaker).map(m => m.uid);
          const hitItems = scopeAll ? itemsOf(g[opp]).filter(weaker) : [];
          const hitItem = hitItems.length > 0;
          // การ์ด Set ไม่มีค่าสถานะในสนาม: เทียบกับค่าที่พิมพ์บนการ์ด (เวทมักเป็น 0)
          const weakerSet = (id: string) => {
            const c = getCard(id);
            if (!c) return false;
            const s = { power: c.power, critical: c.critical, defense: c.defense };
            const tests = keys.map(k => s[k] < ref[k]);
            return eff.cmpMode === "any" ? tests.some(Boolean) : tests.every(Boolean);
          };
          const setIdx = scopeAll ? g[opp].setZone.map((id, i) => (weakerSet(id) ? i : -1)).filter(i => i >= 0) : [];
          log(g, `${card.name}: ทำลาย${scopeAll ? "การ์ดทั้งหมด (มอนสเตอร์/ไอเทม/การ์ด Set)" : "มอนสเตอร์"}ของศัตรูที่ค่าน้อยกว่า ${label} (${victims.length + hitItems.length + setIdx.length} ใบ)`);
          let destroyed = 0; // นับเฉพาะใบที่ถูกทำลายได้จริง (ใบที่รอดจาก Soulguard / ไม่สามารถถูกทำลายฯ ไม่นับ)
          const preShield = shieldSnapshot(g, opp, [...victims, ...hitItems.map(i => i.uid)]);
          victims.forEach(u => { if (mDestroyMonster(g, opp, u, "effect", preShield)) destroyed++; });
          [...setIdx].sort((a, b) => b - a).forEach(i => { if (mDestroySet(g, opp, i)) destroyed++; }); // ทำลายจากท้ายไปหน้า index จะได้ไม่เลื่อน
          hitItems.forEach(itemFc => {
            const ic = cardOfFc(itemFc);
            const itemShield = preShield.get(itemFc.uid) ?? null;
            if (isIndestructible(itemFc, ic)) log(g, `${ic?.name ?? "ไอเทม"} ไม่สามารถถูกทำลายจากความสามารถของการ์ดคู่แข่งได้ — รอด!`);
            else if (itemShield) log(g, `${ic?.name ?? "ไอเทม"} ไม่ถูกทำลาย — ได้รับการคุ้มครองจาก ${itemShield}`);
            else {
              g[opp].dropZone.push(itemFc.cardId, ...itemFc.soul);
              detachItem(g[opp], itemFc.uid);
              log(g, `${ic?.name ?? "ไอเทม"} ถูกทำลาย`);
              destroyed++;
            }
          });
          const perKill = Math.max(0, Math.floor(eff.lifePerKill ?? 0));
          if (perKill > 0 && destroyed > 0 && !g.winner) {
            const dmgFull = perKill * destroyed;
            const dmg = capDamage(g, opp, Math.max(0, dmgFull - damageCutOf(g, opp)));
            log(g, `${card.name}: ทำลายได้จริง ${destroyed} ใบ × ${perKill} → ยิงดาเมจตรง ${dmgFull} ใส่ผู้เล่นศัตรู${dmg !== dmgFull ? ` → ลดเหลือ ${dmg} (ความสามารถถาวรของศัตรู)` : ""}`);
            if (dmg > 0) takeDamage(g, opp, dmg);
          } else if (perKill > 0 && destroyed === 0) {
            log(g, `${card.name}: ไม่มีการ์ดถูกทำลาย จึงไม่ยิงดาเมจ`);
          }
          break;
        }
        case "restOpponent": {
          g[opp].monsters.filter(m => m.state === "stand").slice(0, n).forEach(m => { m.state = "rest"; if (eff.noStand) blockStand(g, m, card.name, eff.noStandMode); });
          log(g, `${card.name} Rest มอนสเตอร์ศัตรู`);
          break;
        }
        case "opponentDiscard": {
          const h = g[opp].hand;
          for (let i = 0; i < n && h.length > 0; i++) {
            const idx = Math.floor(Math.random() * h.length);
            g[opp].dropZone.push(h.splice(idx, 1)[0]);
          }
          log(g, `${card.name} ทำให้ศัตรูทิ้งการ์ด`);
          break;
        }
        case "recoverFromDrop": {
          {
            // มีตัวเลือกมากกว่าจำนวนที่เก็บได้ → ให้ผู้เล่นเลือกใบเอง (เดิมหยิบใบล่าสุดให้อัตโนมัติ)
            const probe = { side, cardId: card.id, kind: "Hand" as const, n: Math.max(1, n), zones: ["drop"] as CallZone[], typeFilter: eff.filter, shuffle: false, usedDeck: false, holdSelf: isCastLike(card) && !ctx.fc && !g[side].setZone.includes(card.id), cont: null };
            const opts = zoneCallOptions(g, probe);
            if (opts.reduce((a, o) => a + o.count, 0) > Math.max(1, n)) {
              const restOfSkill = skill.effects.slice(ei + 1);
              const restSkills: AutoSkill[] = [...(restOfSkill.length > 0 ? [{ ...skill, effects: restOfSkill, when: undefined, event: undefined }] : []), ...skills.slice(si + 1)];
              g.pendingZoneCall = { ...probe, cont: restSkills.length > 0 ? { skills: restSkills, fcUid: ctx.fc?.uid } : null };
              log(g, `${card.name}: ${nameOf(side)} เลือกการ์ดจากสุสาน ${Math.max(1, n)} ใบเพื่อนำขึ้นมือ`);
              return;
            }
          }
          const got = pickFromDrop(g, side, n, eff.filter);
          g[side].hand.push(...got);
          log(g, `${card.name} เก็บการ์ดจากสุสานขึ้นมือ ${got.length} ใบ`);
          break;
        }
        case "dropToDeckBottom": {
          // เวทที่กำลังใช้อยู่ถูกวางในสุสานแล้ว แต่ยังไม่ควรถูกนับเป็น "การ์ดในสุสาน" ที่ใส่ใต้เด็คได้ (ตัวมันเองลงสุสานหลังจบเอฟเฟกต์)
          const pz = g[side];
          let held = false;
          if (isCastLike(card) && !ctx?.fc && !pz.setZone.includes(card.id)) {
            const at = pz.dropZone.lastIndexOf(card.id);
            if (at >= 0) { pz.dropZone.splice(at, 1); held = true; }
          }
          const got = pickFromDrop(g, side, eff.allCards ? Infinity : n, eff.filter);
          if (held) pz.dropZone.push(card.id);
          g[side].deck.push(...got.reverse()); // ใส่ใต้กอง: คงลำดับเดิมของสุสาน (ใบเก่าอยู่ก่อน)
          log(g, `${card.name} นำการ์ดจากสุสาน ${got.length} ใบใส่ใต้กองเด็ค${eff.shuffleAfter ? " และสับเด็ค" : ""}`);
          if (eff.shuffleAfter) { shuffleInPlace(g[side].deck); fx(g, { k: "shuffle", side }); }
          break;
        }
        case "shuffleDeck": {
          shuffleInPlace(g[side].deck);
          fx(g, { k: "shuffle", side });
          log(g, `${card.name}: ${nameOf(side)} สับเด็ค`);
          break;
        }
        case "standSelf": {
          const rests = g[side].monsters.filter(m => m.state === "rest");
          (ctx?.fc ? [ctx.fc] : rests.slice(0, Math.max(1, n))).forEach(m => {
            if (standLocked(g, m)) { log(g, `${cardOfFc(m)?.name ?? "มอนสเตอร์"} ถูกห้าม Stand — Stand ไม่ได้`); return; }
            m.state = "stand";
          });
          log(g, `${card.name} Stand มอนสเตอร์`);
          break;
        }
        case "buffPower":
        case "buffCritical":
        case "buffDefense": {
          const targets = ctx.fc ? [ctx.fc] : ctx.all ? [...g[side].monsters] : g[side].monsters.slice(-1);
          if (targets.length === 0) break;
          targets.forEach(target => {
            if (eff.type === "buffPower") target.tempPower += eff.value;
            if (eff.type === "buffCritical") target.tempCritical += eff.value;
            if (eff.type === "buffDefense") target.tempDefense += eff.value;
            noteTemp(target, eff.type === "buffPower" ? "power" : eff.type === "buffCritical" ? "critical" : "defense", eff.value, card.name);
          });
          log(g, `${card.name} ${eff.type === "buffPower" ? "Power" : eff.type === "buffCritical" ? "Critical" : "Defense"} +${eff.value}`);
          break;
        }
        case "condBuff": {
          // ใช้กับตัวกระตุ้นอื่นที่ไม่ใช่ "ถาวร" (เช่น เมื่อลงสนาม/โจมตี): ตรวจเงื่อนไขตอนสกิลทำงาน แล้วบัฟชั่วคราวจนจบเทิร์น
          const self = ctx.fc ?? null;
          if (!condBuffMet(g, side, eff, self)) { log(g, `${card.name}: เงื่อนไขไม่ครบ ไม่ได้รับบัฟ`); break; }
          const amt = condBuffAmounts(eff);
          const ts = condBuffTargets(g, side, eff, self);
          if (ts.length === 0) break;
          const grantKws: AutoEffect[] = (eff.grantKw ?? []).map(k => ({ type: k, value: 1 }));
          ts.forEach(t => {
            t.tempPower += amt.power; t.tempCritical += amt.critical; t.tempDefense += amt.defense; t.tempSize = (t.tempSize ?? 0) + amt.size;
            noteTemp(t, "power", amt.power, `${card.name} (เงื่อนไขครบ)`); noteTemp(t, "critical", amt.critical, `${card.name} (เงื่อนไขครบ)`);
            noteTemp(t, "defense", amt.defense, `${card.name} (เงื่อนไขครบ)`); noteTemp(t, "size", amt.size, `${card.name} (เงื่อนไขครบ)`);
            if (grantKws.length > 0) t.tempGrantedSkills = [...(t.tempGrantedSkills ?? []), { trigger: "continuous", effects: grantKws, grantedBy: card.name }];
          });
          const parts = [amt.power ? `Power +${amt.power}` : "", amt.critical ? `Critical +${amt.critical}` : "", amt.defense ? `Defense +${amt.defense}` : "", amt.size ? `Size ${amt.size > 0 ? "+" : ""}${amt.size}` : ""].filter(Boolean).join(" ");
          log(g, `${card.name}: เงื่อนไขครบ — ${ts.map(t => cardOfFc(t)?.name ?? "การ์ด").join(", ")} ได้รับ ${[parts, ...grantKws.map(k => SOUL_GRANT_KEYWORDS.find(x => x.value === k.type)?.label ?? String(k.type))].filter(Boolean).join(" ")} จนจบเทิร์น`);
          break;
        }
        case "addSoul": {
          const ss = ownSetSoul(g, side, card, ctx);
          if (ss) {
            let moved = 0;
            for (let i = 0; i < n && g[side].deck.length > 0; i++) { ss.push(g[side].deck.shift()!); moved++; }
            if (moved > 0) { log(g, `${card.name} (Set) ได้รับ Soul +${moved} (รวม ${ss.length})`); recalcAuras(g); }
            break;
          }
          // จากเวท/การ์ด Set ที่ไม่มีการ์ดเป้าหมาย: ใส่ให้มอนสเตอร์ของเราตัวแรก (ช่องกลาง → ซ้าย → ขวา)
          const fc = ctx.fc ?? [1, 0, 2].map(pos => g[side].monsters.find(m => m.position === pos)).find(Boolean);
          if (!fc) break;
          let moved = 0;
          for (let i = 0; i < n && g[side].deck.length > 0; i++) { fc.soul.push(g[side].deck.shift()!); moved++; }
          if (moved > 0) { log(g, `${card.name} ได้รับ Soul +${moved}`); fx(g, { k: "soulIn", side, uid: fc.uid, pos: posOf(g, side, fc), n: moved }); }
          if (moved > 0) recalcAuras(g);
          break;
        }
        case "dropToSoul": {
          const ss = ownSetSoul(g, side, card, ctx);
          if (ss) {
            const got = pickFromDrop(g, side, n, eff.filter);
            if (got.length === 0) { log(g, `${card.name}: ไม่มีการ์ดที่ตรงเงื่อนไขในสุสาน`); break; }
            ss.push(...got);
            log(g, `${card.name} (Set) นำการ์ดจากสุสาน ${got.length} ใบเข้า Soul ของตัวเอง (รวม ${ss.length})`);
            recalcAuras(g);
            break;
          }
          // เป้าหมาย: การ์ดที่ใช้สกิล > มอนสเตอร์ที่มี Soulguard > มอนสเตอร์ตัวล่าสุด
          const fc = ctx?.fc
            ?? g[side].monsters.find(m => { const c = cardOfFc(m); return !!c && keywordValue(c, "soulguard") > 0; })
            ?? g[side].monsters[g[side].monsters.length - 1];
          if (!fc) { log(g, `${card.name}: ไม่มีมอนสเตอร์ให้ใส่ Soul`); break; }
          const got = pickFromDrop(g, side, n, eff.filter);
          if (got.length === 0) { log(g, `${card.name}: ไม่มีการ์ดที่ตรงเงื่อนไขในสุสาน`); break; }
          fc.soul.push(...got);
          log(g, `${card.name} นำการ์ดจากสุสาน ${got.length} ใบเข้า Soul ของ ${cardOfFc(fc)?.name ?? "การ์ด"} (รวม ${fc.soul.length})`);
          fx(g, { k: "soulIn", side, uid: fc.uid, pos: posOf(g, side, fc), n: got.length, from: "drop" });
          break;
        }
        case "soulToHand": {
          const ss = ownSetSoul(g, side, card, ctx);
          if (ss) {
            if (ss.length === 0) { log(g, `${card.name}: ไม่มี Soul ให้ถอดขึ้นมือ`); break; }
            let moved = 0;
            for (let i = 0; i < n && ss.length > 0; i++) { g[side].hand.push(ss.pop()!); moved++; }
            log(g, `${card.name} (Set) ถอด Soul ${moved} ใบขึ้นมือ`);
            recalcAuras(g);
            break;
          }
          const fc = ctx?.fc;
          if (!fc || removableSoulCount(fc) === 0) { log(g, `${card.name}: ไม่มี Soul ให้ถอดขึ้นมือ`); break; }
          let moved = 0;
          const handIds: string[] = [];
          for (let i = 0; i < n && removableSoulCount(fc) > 0; i++) { const id = popRemovableSoul(fc)!; g[side].hand.push(id); handIds.push(id); moved++; }
          offerLeaveSoul(g, side, handIds, "hand");
          log(g, `${card.name} ถอด Soul ${moved} ใบขึ้นมือ`);
          fx(g, { k: "soulOut", side, uid: fc.uid, pos: posOf(g, side, fc), n: moved });
          const c0 = cardOfFc(fc);
          if (c0) applyEffects(g, side, c0, "onSoulRemoved", { fc });
          break;
        }
        case "bounceOpponentMonster": {
          const order = [1, 0, 2];
          [...g[opp].monsters]
            .sort((a, b) => order.indexOf(a.position) - order.indexOf(b.position))
            .slice(0, n)
            .forEach(m => mLeaveField(g, opp, m.uid, "hand"));
          break;
        }
        case "opponentMonsterToDrop":
        case "opponentMonsterToDeck": {
          const order = [1, 0, 2];
          [...g[opp].monsters]
            .sort((a, b) => order.indexOf(a.position) - order.indexOf(b.position))
            .slice(0, n)
            .forEach(m => mLeaveField(g, opp, m.uid, eff.type === "opponentMonsterToDrop" ? "drop" : "deck"));
          break;
        }
        case "nullifyOpponentMonster": {
          const order = [1, 0, 2];
          [...g[opp].monsters]
            .sort((a, b) => order.indexOf(a.position) - order.indexOf(b.position))
            .slice(0, n)
            .forEach(m => { nullifyMonster(g, m, card.name); if (eff.noStand) blockStand(g, m, card.name, eff.noStandMode); });
          break;
        }
        case "noStandOpponentMonster": {
          const order = [1, 0, 2];
          [...g[opp].monsters]
            .sort((a, b) => order.indexOf(a.position) - order.indexOf(b.position))
            .slice(0, n)
            .forEach(m => blockStand(g, m, card.name, eff.noStandMode));
          break;
        }
        case "removeSoul": {
          const ss = ownSetSoul(g, side, card, ctx);
          if (ss) {
            if (ss.length < n) { abort = true; log(g, `${card.name}: Soul ไม่พอ เอฟเฟกต์ที่เหลือไม่ทำงาน`); break; }
            for (let i = 0; i < n; i++) g[side].dropZone.push(ss.pop()!);
            log(g, `${card.name} (Set) ถอด Soul ${n} ใบลงสุสาน (เหลือ ${ss.length})`);
            recalcAuras(g);
            break;
          }
          let fc = ctx.fc;
          if (!fc) {
            // ใช้จากเวท/ไม่มีการ์ดเป้าหมาย: เลือกการ์ดของเราที่มี Soul มากที่สุด (ที่มีพอ)
            const cands = [...g[side].monsters, ...itemsOf(g[side])]
              .filter(m => removableSoulCount(m) >= n)
              .sort((a, b) => removableSoulCount(b) - removableSoulCount(a));
            fc = cands[0];
          }
          if (!fc || removableSoulCount(fc) < n) { abort = true; log(g, `${card.name}: Soul ไม่พอ เอฟเฟกต์ที่เหลือไม่ทำงาน`); break; }
          mRemoveSoul(g, side, fc, n);
          ctx.fc = fc; // เอฟเฟกต์ถัดไป (บัฟ Attack/Defense) จะใช้กับการ์ดใบที่ถูกถอด Soul
          break;
        }
        case "destroyOpponentSet": {
          const zone = g[opp].setZone;
          for (let k = 0; k < n && zone.length > 0; k++) {
            // เลือกการ์ด Set ที่เปิดหน้าก่อน (ผลต่อเนื่อง) ถ้าไม่มีจึงเอาใบคว่ำ
            let idx = zone.findIndex(id => { const c = getCard(id); return !!c && hasSetKeyword(c); });
            if (idx < 0) idx = 0;
            mDestroySet(g, opp, idx);
          }
          break;
        }
        case "callSelf": break; // จัดการใน runCounterOption (ลงสนามจากมือ)
        case "negateSpell":
          if (g.spellWindow) { g.spellWindow.negated = true; log(g, `${card.name} ยกเลิกเวทที่ศัตรูร่าย!`); }
          break;
        case "searchToHand":
        case "namedToHand": {
          const nm = (eff.refName ?? "").trim().toLowerCase();
          const typeF = eff.filter && eff.filter !== "any" ? eff.filter : undefined;
          if (!nm && !(eff.type === "searchToHand" && typeF)) { log(g, `${card.name}: ยังไม่ได้ระบุ${eff.type === "searchToHand" ? "ชนิดหรือชื่อ" : "ชื่อ"}การ์ดที่จะนำขึ้นมือ`); break; }
          // ตรงเงื่อนไขไหม: ชื่อ (ถ้าระบุ) และชนิด (ถ้าระบุ — มอนสเตอร์ไม้ตายนับเป็น Impact ด้วย)
          const hit = (id: string | undefined) => { const c = id ? getCard(id) : undefined; return !!c && matchesType(c, typeF) && (!nm || textHas(c.name, nm)); };
          const what = nm ? `“${eff.refName?.trim()}”` : `${typeF ?? ""}`;
          const zone = eff.fromZone ?? (eff.type === "searchToHand" ? "deck" : "drop");
          // โซนที่ค้นหา: fromZones (เลือกได้หลายที่ รวม “เกจ”) หรือค่าเดิม fromZone (สุสาน / เด็ค / สุสานแล้วเด็ค)
          const zonesSel: CallZone[] = eff.fromZones && eff.fromZones.length
            ? (["drop", "deck", "gauge"] as CallZone[]).filter(z => eff.fromZones!.includes(z as "drop" | "deck" | "gauge"))
            : zone === "drop" ? ["drop"] : zone === "deck" ? ["deck"] : ["drop", "deck"];
          const zoneLabel = zonesSel.map(z => ZONE_CALL_NAME[z]).join("หรือ");
          const pz = g[side];
          const want = Math.max(1, n);
          const got: string[] = [];
          let fromDeck = 0;
          {
            // มีให้เลือกมากกว่าจำนวนที่นำขึ้นมือได้ → ให้ผู้เล่นเลือกใบเอง (ไม่สุ่ม/ไม่หยิบอัตโนมัติ)
            const probe = { side, cardId: card.id, kind: "Hand" as const, n: want, zones: zonesSel, condMatch: nm ? ("name" as const) : undefined, condText: nm ? eff.refName : undefined, typeFilter: typeF, shuffle: zonesSel.includes("deck"), usedDeck: false, holdSelf: isCastLike(card) && !ctx.fc && !pz.setZone.includes(card.id), cont: null };
            const opts = zoneCallOptions(g, probe);
            if (opts.reduce((a, o) => a + o.count, 0) > want) {
              const restOfSkill = skill.effects.slice(ei + 1);
              const restSkills: AutoSkill[] = [...(restOfSkill.length > 0 ? [{ ...skill, effects: restOfSkill, when: undefined, event: undefined }] : []), ...skills.slice(si + 1)];
              g.pendingZoneCall = { ...probe, cont: restSkills.length > 0 ? { skills: restSkills, fcUid: ctx.fc?.uid } : null };
              log(g, `${card.name}: ${nameOf(side)} เลือกการ์ด ${what} ${want} ใบจาก${zoneLabel} เพื่อนำขึ้นมือ`);
              return;
            }
          }
          if (zonesSel.includes("drop")) {
            // เวทที่กำลังร่ายอยู่ในสุสานแล้ว แต่ไม่ใช่การ์ดในสุสานที่เก็บขึ้นมือได้
            const selfIdx = isCastLike(card) && !ctx.fc && !pz.setZone.includes(card.id) ? pz.dropZone.lastIndexOf(card.id) : -1;
            for (let i = pz.dropZone.length - 1; i >= 0 && got.length < want; i--) {
              if (i === selfIdx) continue;
              if (hit(pz.dropZone[i])) got.push(pz.dropZone.splice(i, 1)[0]);
            }
          }
          if (zonesSel.includes("deck")) {
            for (let i = 0; i < pz.deck.length && got.length < want; ) {
              if (hit(pz.deck[i])) { got.push(pz.deck.splice(i, 1)[0]); fromDeck++; } else i++;
            }
            if (fromDeck > 0) shuffleInPlace(pz.deck); // ค้นเด็คแล้วสับเด็ค
          }
          let fromGauge = 0;
          if (zonesSel.includes("gauge")) {
            for (let i = pz.gaugePile.length - 1; i >= 0 && got.length < want; i--) {
              if (hit(pz.gaugePile[i])) { got.push(pz.gaugePile.splice(i, 1)[0]); fromGauge++; }
            }
            if (fromGauge > 0) syncGauge(pz);
          }
          if (got.length === 0) { log(g, `${card.name}: ไม่พบการ์ด ${what} ใน${zoneLabel}`); break; }
          pz.hand.push(...got);
          log(g, `${card.name}: นำ ${got.map(id => getCard(id)?.name ?? "การ์ด").join(", ")} ขึ้นมือ${fromDeck > 0 ? " (สับเด็ค)" : ""}${fromGauge > 0 ? ` (จากเกจ ${fromGauge} ใบ)` : ""}`);
          break;
        }
        case "endOppPhase": {
          if (g.currentTurn === side) { log(g, `${card.name}: ตอนนี้ไม่ใช่เทิร์นของคู่แข่ง — ไม่มีเฟสของคู่แข่งให้จบ`); break; }
          if (g.battle || g.spellWindow) { g.endPhaseRequest = side; log(g, `${card.name}: จะจบเฟส ${PHASE_TH[g.phase]} ของคู่แข่งหลังจังหวะนี้จบ`); break; }
          applyPhaseEnd(g, side);
          break;
        }
        case "requireAttacks": {
          // นับจำนวนครั้งที่ฝั่งนั้นโจมตีในเทิร์นนี้ (เฉพาะเจ้าของเทิร์นโจมตีได้ จึงนับได้เมื่อเป็นเทิร์นของฝั่งนั้น) — รวมการโจมตีที่กำลังเกิดอยู่
          const need = Math.max(1, n);
          const who = eff.attackBy === "self" ? side : other(side);
          const cnt = g.currentTurn === who ? g.attacksThisTurn : 0;
          const whoTxt = eff.attackBy === "self" ? "เรา" : "คู่แข่ง";
          if (cnt < need) { abort = true; log(g, `${card.name}: ${whoTxt}โจมตีไปแล้ว ${cnt} ครั้งในเทิร์นนี้ (ต้องครบ ${need} ครั้ง) — เอฟเฟกต์ที่เหลือไม่ทำงาน`); break; }
          log(g, `${card.name}: ${whoTxt}โจมตีไปแล้ว ${cnt} ครั้ง (ครบ ${need} ครั้ง) — ทำเอฟเฟกต์ถัดไปได้`);
          break;
        }
        case "requireOnField": {
          // ต้องมีการ์ดที่กำหนดครบทุกชื่อ (คั่นด้วย , ) อยู่ในสนามของเรา จึงทำเอฟเฟกต์ถัดไป ไม่งั้นข้ามที่เหลือของสกิลนี้
          const names = (eff.refName ?? "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
          if (names.length === 0) break;
          const zones = eff.reqZones && eff.reqZones.length ? eff.reqZones : ["field"];
          const zoneTxt = zones.map(z => z === "field" ? "สนาม" : z === "hand" ? "มือ" : "สุสาน").join("/");
          const pz = g[side];
          const dropList = [...pz.dropZone];
          if (isCastLike(card)) { const k = dropList.lastIndexOf(card.id); if (k >= 0 && !ctx.fc) dropList.splice(k, 1); } // เวทที่กำลังร่ายไม่นับเป็นการ์ดในสุสาน
          const has = (nm: string) =>
            (zones.includes("field") && fieldPresenceOf(pz).some(f => textHas(f.c?.name, nm))) || // การ์ด Set นับเป็นการ์ดบนสนาม
            (zones.includes("hand") && pz.hand.some(id => textHas(getCard(id)?.name, nm))) ||
            (zones.includes("drop") && dropList.some(id => textHas(getCard(id)?.name, nm)));
          const missing = names.filter(nm => !has(nm));
          if (missing.length > 0) { abort = true; log(g, `${card.name}: ไม่มี ${missing.map(x => `“${x}”`).join(", ")} (${zoneTxt}) — เอฟเฟกต์ที่เหลือไม่ทำงาน`); break; }
          log(g, `${card.name}: มี ${names.map(x => `“${x}”`).join(", ")} (${zoneTxt}) — ทำเอฟเฟกต์ถัดไปได้`);
          break;
        }
        case "selfToSoul": {
          const self = ctx.fc;
          if (!self) { log(g, `${card.name}: นำตัวเองเข้า Soul ได้เฉพาะการ์ดที่อยู่บนสนาม`); break; }
          const cands = selfToSoulCandidates(g, side, self, eff);
          if (cands.length === 0) { log(g, `${card.name}: ไม่มีการ์ดอื่นบนสนาม${(eff.condText ?? "").trim() ? `ที่มี${eff.condMatch === "name" ? "ชื่อ" : "คุณสมบัติ"} “${eff.condText}”` : ""}ให้นำเข้า Soul`); break; }
          if (cands.length === 1) { moveSelfToSoul(g, side, self, cands[0]); break; }
          const restOfSkillS = skill.effects.slice(ei + 1);
          const restSkillsS: AutoSkill[] = [...(restOfSkillS.length > 0 ? [{ ...skill, effects: restOfSkillS }] : []), ...skills.slice(si + 1)];
          g.pendingSoul = {
            side, cardId: card.id, n: 1, mode: "self", selfUid: self.uid,
            candidates: cands.map(c => c.uid),
            cont: restSkillsS.length > 0 ? { skills: restSkillsS, fcUid: undefined, firstIsRest: false } : null,
          };
          log(g, `${card.name}: ${nameOf(side)} เลือกการ์ดที่จะรับ ${card.name} เข้า Soul`);
          return;
        }
        case "chooseAddSoul": {
          // เลือกการ์ดบนสนามของเรา แล้วนำการ์ดจากสุสาน/บนกองเด็คเข้า Soul ของใบที่เลือก
          const srcKind: "drop" | "deck" | "hand" | "handDrop" = eff.soulSrc === "deck" ? "deck" : eff.soulSrc === "hand" ? "hand" : eff.soulSrc === "handDrop" ? "handDrop" : "drop";
          const cnt = Math.max(1, n);
          const cands = [...g[side].monsters, ...itemsOf(g[side])];
          // เวท/Impact ที่กำลังใช้อยู่ถูกวางในสุสานแล้ว แต่ยังไม่ถือเป็นการ์ดในสุสานที่เลือกนำเข้า Soul ได้ (ตัดออก 1 ใบ)
          const dropForPick = [...g[side].dropZone];
          if (isCastLike(card) && !ctx.fc) { const k = dropForPick.lastIndexOf(card.id); if (k >= 0) dropForPick.splice(k, 1); }
          const typeOk = (id: string) => matchesType(getCard(id), eff.filter);
          const availHand = g[side].hand.filter(typeOk).length;
          const availDrop = dropForPick.filter(typeOk).length;
          const avail = srcKind === "deck" ? g[side].deck.length : srcKind === "hand" ? availHand : srcKind === "handDrop" ? availHand + availDrop : availDrop;
          if (cands.length === 0) { log(g, `${card.name}: ไม่มีการ์ดบนสนามที่จะรับ Soul`); break; }
          if (avail === 0) { log(g, `${card.name}: ไม่มี${srcKind === "deck" ? "การ์ดบนกองเด็ค" : srcKind === "hand" ? "การ์ดที่ตรงเงื่อนไขบนมือ" : srcKind === "handDrop" ? "การ์ดที่ตรงเงื่อนไขบนมือหรือในสุสาน" : "การ์ดที่ตรงเงื่อนไขในสุสาน"}ให้นำเข้า Soul`); break; }
          const restOfSkillA = skill.effects.slice(ei + 1);
          const restSkillsA: AutoSkill[] = [...(restOfSkillA.length > 0 ? [{ ...skill, effects: restOfSkillA }] : []), ...skills.slice(si + 1)];
          g.pendingSoul = {
            side, cardId: card.id, n: cnt, mode: "add", src: srcKind, filter: eff.filter,
            candidates: cands.map(c => c.uid),
            cont: restSkillsA.length > 0 ? { skills: restSkillsA, fcUid: ctx.fc?.uid, firstIsRest: false } : null,
          };
          log(g, `${card.name}: ${nameOf(side)} เลือกการ์ดที่จะรับ Soul ${cnt} ใบจาก${soulSrcLabel(srcKind)}`);
          return;
        }
        case "chooseRemoveSoul": {
          const cands = [...g[side].monsters, ...itemsOf(g[side])].filter(m => removableSoulCount(m) >= Math.max(1, n));
          if (cands.length === 0) { abort = true; log(g, `${card.name}: ไม่มีการ์ดที่มี Soul พอให้ถอด เอฟเฟกต์ที่เหลือไม่ทำงาน`); break; }
          const restOfSkill = skill.effects.slice(ei + 1);
          const restSkills: AutoSkill[] = [...(restOfSkill.length > 0 ? [{ ...skill, effects: restOfSkill, when: undefined, event: undefined }] : []), ...skills.slice(si + 1)];
          g.pendingSoul = {
            side, cardId: card.id, n: Math.max(1, n), candidates: cands.map(c => c.uid),
            cont: restSkills.length > 0 ? { skills: restSkills, fcUid: ctx.fc?.uid, firstIsRest: restOfSkill.length > 0 } : null,
          };
          log(g, `${card.name}: ${nameOf(side)} เลือกการ์ดที่จะถอด Soul ${Math.max(1, n)} ใบ`);
          return;
        }
        case "lookTop": {
          const cards = g[side].deck.slice(0, Math.max(1, n));
          if (cards.length === 0) { log(g, `${card.name}: เด็คไม่มีการ์ดให้ดู`); break; }
          const restSkills: AutoSkill[] = [{ ...skill, effects: skill.effects.slice(ei + 1) }, ...skills.slice(si + 1)].filter(sk => sk.effects.length > 0);
          g.pendingLook = {
            side, cardId: card.id, cards,
            toHand: Math.max(0, Math.floor(eff.toHand ?? 0)), toDrop: Math.max(0, Math.floor(eff.toDrop ?? 0)), toBottom: Math.max(0, Math.floor(eff.toBottom ?? 0)),
            cont: restSkills.length > 0 ? { skills: restSkills, fcUid: ctx.fc?.uid } : null,
          };
          log(g, `${card.name}: ${nameOf(side)} ดูการ์ดบนสุดของกอง ${cards.length} ใบ`);
          return; // หยุดรอผู้เล่นเลือก แล้วค่อยไปต่อ
        }
        case "reduceDamage": {
          if (g.battle) { g.battle.reduceBy = (g.battle.reduceBy ?? 0) + n; log(g, `${card.name} ลดความเสียหายที่จะได้รับลง ${n} หน่วย (รวมลด ${g.battle.reduceBy})`); }
          else if (g.spellWindow) { g.spellWindow.reduceBy = (g.spellWindow.reduceBy ?? 0) + n; log(g, `${card.name} ลดดาเมจจากเวทที่จะได้รับลง ${n} หน่วย (รวมลด ${g.spellWindow.reduceBy})`); }
          else log(g, `${card.name}: ไม่มีการโจมตีหรือเวทให้ลดความเสียหาย — ไม่มีผล`);
          break;
        }
        case "negateAttack":
          if (g.battle) { g.battle.negated = true; log(g, `${card.name} ยกเลิกการโจมตี!`); fx(g, { k: "negate", side }); }
          break;
        case "destroyAttacker": {
          if (!g.battle) break;
          const atkSide = g.battle.attackerSide;
          const m = g[atkSide].monsters.find(x => x.uid === g.battle!.attackerUid);
          if (m) mDestroyMonster(g, atkSide, m.uid);
          else g.battle.negated = true; // ผู้โจมตีเป็นไอเทม: ยกเลิกการโจมตีแทน
          log(g, `${card.name} ทำลายผู้โจมตี!`);
          break;
        }
        case "restAttacker": {
          if (!g.battle) break;
          const atkSide = g.battle.attackerSide;
          g.battle.linkUids.forEach(u => {
            const a = findFc(g[atkSide], u);
            if (a) a.state = "rest";
          });
          log(g, `${card.name} Rest ผู้โจมตี`);
          break;
        }
        default:
          break; // penetrate / doubleAttack / soulguard / counterattack ฯลฯ เป็นคีย์เวิร์ด ถูกอ่านตอนต่อสู้
      }
      if (abort) break; // ถ้า "ค่าใช้จ่าย" ไม่ผ่าน เอฟเฟกต์ที่เหลือของสกิลนี้ไม่ทำงาน
    }
  }
}

/* ------------------------------------------------------------------ */
/* Setup                                                               */
/* ------------------------------------------------------------------ */
export function createPlayerState(deck: Deck, flag: Flag, _cards: Card[]): PlayerState {
  const allCards = [...deck.cardIds];
  const buddies = deckBuddies(deck);
  buddies.forEach(id => { if (!allCards.includes(id)) allCards.push(id); });
  // ค่าเริ่มต้นมาจาก Flag (Life / จั่ว / เกจ) — ถ้า Flag เก่าไม่มีค่า ใช้ค่ามาตรฐาน Buddyfight
  const num = (v: unknown, d: number) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 0 ? n : d; };
  const handN = num(flag.startHand, 6), gaugeN = num(flag.startGauge, 2);
  const hand = allCards.splice(0, Math.min(handN, allCards.length));
  const gaugePile = allCards.splice(0, Math.min(gaugeN, allCards.length));
  return {
    life: num(flag.life, 10) || 10,
    gauge: gaugePile.length,
    gaugePile,
    deck: allCards,
    hand,
    dropZone: [],
    setZone: [],
    setSoul: [],
    monsters: [],
    item: null,
    flagId: flag.id,
    buddyId: buddies[0] ?? null,
    buddyIds: buddies,
    buddiesCalled: [],
    buddyCalledThisGame: false,
    flagName: flag.name,
    flagSkills: flag.autoSkills && flag.autoSkills.length > 0 ? structuredClone(flag.autoSkills) : undefined,
    calledIds: [],
  };
}

function startTurn(g: GameState, skipDraw: boolean) {
  const side = g.currentTurn;
  const p = g[side];
  p.monsters.forEach(m => {
    m.attacks = 0;
    if (m.noStandNext) { m.noStandNext = false; log(g, `${cardOfFc(m)?.name ?? "มอนสเตอร์"} ถูกห้าม Stand — ไม่ Stand ในช่วง Stand นี้ (Rest ค้างไว้)`); return; }
    m.state = "stand";
  });
  itemsOf(p).forEach(it => { it.state = "stand"; it.attacks = 0; });
  g.attacksThisTurn = 0;
  g.battle = null;
  g.moveWindow = null;
  g.spellWindow = null;
  g.pendingLook = null;
  g.pendingSoul = null;
  g.pendingTarget = null;
  g.pendingFreeCall = null;
  g.endPhaseRequest = null;
  g.pendingZoneCall = null;
  // ลำดับเทิร์น: Stand → Draw → Charge & Draw → Main → Attack → Final (ข้าม Draw เฉพาะเมื่อปิดกติกา "ผู้เล่นคนแรกจั่วด้วย")
  g.phase = skipDraw ? "charge" : "draw";
  log(g, `— เทิร์น ${g.turn}: ${nameOf(side)} (Stand${skipDraw ? " · เทิร์นแรกไม่จั่ว" : ""}) —`);
  if (g.winner) return;
  p.monsters.forEach(m => {
    const c = cardOfFc(m);
    if (c) applyEffects(g, side, c, "onTurnStart", { fc: m });
  });
  fireSet(g, side, "onTurnStart");
  recalcAuras(g);
  queueDropFreeCalls(g);
}

// ---- dropCallFree: การ์ดในสุสานที่ Call ได้โดยไม่จ่าย Call Cost ตอนเริ่มเทิร์น ----
const FREE_CALL_POSITIONS = [1, 0, 2]; // ลองช่องกลางก่อน
function dropCallTurnsOf(card: Card): "both" | "mine" | "opp" | null {
  let found: "both" | "mine" | "opp" | null = null;
  (card.autoSkills ?? []).forEach(sk => sk.effects.forEach(e => { if (e.type === "dropCallFree") found = e.dropCallTurns ?? "both"; }));
  return found;
}
export function freeCallPositions(state: GameState, side: Side, cardId: string): number[] {
  const card = getCard(cardId);
  if (!card || card.type !== "Monster") return [];
  const g = structuredClone(state);
  return FREE_CALL_POSITIONS.filter(pos => typeof checkCall(g, side, card, pos) !== "string");
}
function queueDropFreeCalls(g: GameState) {
  if (g.winner || g.pendingLook || g.pendingSoul || g.pendingTarget || g.pendingZoneCall) return;
  const turnSide = g.currentTurn;
  const queue: { side: Side; cardId: string }[] = [];
  ([turnSide, other(turnSide)] as Side[]).forEach(s => {
    g[s].dropZone.forEach(id => {
      const c = getCard(id);
      if (!c || c.type !== "Monster") return;
      const when = dropCallTurnsOf(c);
      if (!when) return;
      if (when === "mine" && s !== turnSide) return;
      if (when === "opp" && s === turnSide) return;
      if (freeCallPositions(g, s, id).length === 0) return; // ลงไม่ได้ตอนนี้ (ช่อง/Size) ไม่ต้องถาม
      queue.push({ side: s, cardId: id });
    });
  });
  g.pendingFreeCall = queue.length > 0 ? { queue } : null;
  if (queue.length > 0) log(g, `การ์ดในสุสาน ${queue.length} ใบ Call ได้โดยไม่จ่าย Call Cost — รอผู้เล่นตัดสินใจ`);
}

// ตัดสินใจ Call การ์ดจากสุสาน (position = ช่องที่จะลง, null = ไม่ Call) — ผู้ตัดสินใจคือคนแรกในคิว
export function resolveFreeCall(state: GameState, side: Side, position: number | null): Result {
  const pf = state.pendingFreeCall;
  if (!pf || pf.queue.length === 0) return { state, ok: false, msg: "ไม่มีการ์ดที่รอ Call จากสุสาน" };
  const head = pf.queue[0];
  if (head.side !== side) return { state, ok: false, msg: `กำลังรอ${nameOf(head.side)}ตัดสินใจ` };
  const g = structuredClone(state);
  const q = g.pendingFreeCall!.queue;
  q.shift();
  const p = g[side];
  const card = getCard(head.cardId);
  if (position !== null) {
    const idx = p.dropZone.indexOf(head.cardId);
    if (!card || idx < 0) return { state, ok: false, msg: "การ์ดใบนี้ไม่อยู่ในสุสานแล้ว" };
    const plan = checkCall(g, side, card, position);
    if (typeof plan === "string") return { state, ok: false, msg: plan };
    p.dropZone.splice(idx, 1);
    log(g, `${nameOf(side)} Call ${card.name} จากสุสานโดยไม่จ่าย Call Cost!`);
    placeCalled(g, side, head.cardId, card, position, plan);
  } else {
    log(g, `${nameOf(side)} ไม่ Call ${card?.name ?? "การ์ด"} จากสุสาน`);
  }
  // คิวถัดไป: ตัดใบที่ลงไม่ได้แล้วออก (เช่น ช่องเต็มหลัง Call ใบก่อนหน้า)
  g.pendingFreeCall = { queue: q.filter(x => g[x.side].dropZone.includes(x.cardId) && freeCallPositions(g, x.side, x.cardId).length > 0) };
  if (g.pendingFreeCall.queue.length === 0) g.pendingFreeCall = null;
  recalcAuras(g);
  return { state: g, ok: true, msg: position !== null ? "Call การ์ดจากสุสาน" : "ไม่ Call" };
}

// ---- callFromZone: คอลมอนสเตอร์จากสุสาน/เด็คลงสนาม (ผู้เล่นเลือกใบและช่อง) ----
type ZoneCallPending = NonNullable<GameState["pendingZoneCall"]>;
const ZONE_CALL_NAME: Record<CallZone, string> = { drop: "สุสาน", deck: "เด็ค", hand: "มือ", gauge: "เกจ" };
// อาร์เรย์การ์ดของโซนที่ค้นหา/คอล (เกจ = gaugePile — ถ้าดึงการ์ดออกต้อง syncGauge)
const zoneArrOf = (p: PlayerState, zone: CallZone): string[] => zone === "drop" ? p.dropZone : zone === "hand" ? p.hand : zone === "gauge" ? p.gaugePile : p.deck;
export type ZoneCallOption = { from: CallZone; cardId: string; count: number; positions: number[] };
// ตัวเลือกที่คอลได้ตอนนี้: มอนสเตอร์ที่ตรงเงื่อนไข (คุณสมบัติ/ชื่อ; คั่นหลายค่าด้วย , = ตรงอย่างใดอย่างหนึ่ง) และมีช่อง/Size พอ (ถ้าต้องจ่าย Call Cost ก็ต้องจ่ายไหว)
export function zoneCallOptions(g: GameState, pz: Pick<ZoneCallPending, "side" | "zones" | "condMatch" | "condText" | "pay" | "kind"> & Partial<Pick<ZoneCallPending, "typeFilter" | "holdSelf" | "cardId">>): ZoneCallOption[] {
  const p = g[pz.side];
  const alts = splitAlts(pz.condText);
  const out: ZoneCallOption[] = [];
  (pz.zones ?? ["drop", "deck"]).forEach(zone => {
    const ids = [...zoneArrOf(p, zone)];
    if (pz.kind === "Hand" && pz.holdSelf && zone === "drop") { const k = ids.lastIndexOf(pz.cardId); if (k >= 0) ids.splice(k, 1); } // เวทที่กำลังใช้ไม่นับเป็นใบที่เลือกได้
    const counts = new Map<string, number>();
    ids.forEach(id => counts.set(id, (counts.get(id) ?? 0) + 1));
    counts.forEach((count, id) => {
      const c = getCard(id);
      if (pz.kind === "Hand") {
        // นำขึ้นมือ: ไม่จำกัดชนิดการ์ด (กรองด้วย typeFilter / ชื่อ) ไม่มีช่อง ไม่จ่าย Call Cost
        if (!c || !matchesType(c, pz.typeFilter)) return;
        if (alts.length > 0 && !alts.some(a => altHas(c.name, a))) return;
        out.push({ from: zone, cardId: id, count, positions: [0] });
        return;
      }
      if (!c || c.type !== (pz.kind === "Item" ? "Item" : "Monster")) return;
      if (alts.length > 0 && !alts.some(a => (pz.condMatch === "name" ? altHas(c.name, a) : altHas(c.attribute, a)))) return;
      if (pz.pay && costProblem(g, pz.side, c)) return;
      if (pz.kind === "Item") {
        // ไอเทมไม่มีช่องให้เลือก (ใช้ 0 เป็นตัวแทน) — แต่ต้องมีการ์ดเงื่อนไข (callRequires) บนสนามครบ
        const req = (c.callRequires ?? []).map(n => n.trim()).filter(Boolean);
        if (req.length > 0 && matchCallRequires(p, req).missing.length > 0) return;
        out.push({ from: zone, cardId: id, count, positions: [0] });
        return;
      }
      const positions = FREE_CALL_POSITIONS.filter(pos => typeof checkCall(g, pz.side, c, pos) !== "string");
      if (positions.length > 0) out.push({ from: zone, cardId: id, count, positions });
    });
  });
  return out;
}

// เลือกมอนสเตอร์ที่จะคอล (pick = null → ไม่คอล/จบการเลือก) — ผู้เลือกคือฝั่งที่ใช้เอฟเฟกต์
export function resolveZoneCall(state: GameState, side: Side, pick: { from: CallZone; cardId: string; position: number } | null): Result {
  const pz = state.pendingZoneCall;
  if (!pz) return { state, ok: false, msg: "ไม่มีการคอลจากสุสาน/เด็คที่รออยู่" };
  if (pz.side !== side) return { state, ok: false, msg: `กำลังรอ${nameOf(pz.side)}เลือก` };
  const g = structuredClone(state);
  const cur = g.pendingZoneCall!;
  const p = g[side];
  const src = getCard(cur.cardId);
  let done = false;
  if (pick === null) {
    log(g, `${nameOf(side)} เลือกไม่${cur.kind === "Item" ? "ติดตั้งไอเทม" : cur.kind === "Hand" ? "นำการ์ดขึ้นมือ" : "คอลมอนสเตอร์"}เพิ่ม${src ? ` (${src.name})` : ""}`);
    done = true;
  } else {
    const opt = zoneCallOptions(g, cur).find(o => o.from === pick.from && o.cardId === pick.cardId);
    if (!opt) return { state, ok: false, msg: "คอลการ์ดใบนี้ไม่ได้ (ไม่ตรงเงื่อนไข ไม่อยู่ในโซนนั้นแล้ว หรือไม่มีช่อง/Size พอ)" };
    if (!opt.positions.includes(pick.position)) return { state, ok: false, msg: "ช่องที่เลือกลงไม่ได้ (มีมอนสเตอร์อยู่แล้วหรือ Size เกิน)" };
    const card = getCard(pick.cardId)!;
    if (cur.kind === "Hand") {
      // เลือกการ์ดขึ้นมือ (ไม่สุ่ม — ผู้เล่นเลือกใบเอง)
      const zoneArr = zoneArrOf(p, pick.from);
      const selfAt = cur.holdSelf && pick.from === "drop" ? p.dropZone.lastIndexOf(cur.cardId) : -1;
      let at = -1;
      for (let i = 0; i < zoneArr.length; i++) if (zoneArr[i] === pick.cardId && i !== selfAt) { at = i; break; }
      if (at < 0) return { state, ok: false, msg: "การ์ดใบนี้ไม่อยู่ในโซนนั้นแล้ว" };
      zoneArr.splice(at, 1);
      if (pick.from === "gauge") syncGauge(p);
      if (pick.from === "deck") cur.usedDeck = true;
      p.hand.push(pick.cardId);
      log(g, `${nameOf(side)} นำ ${card.name} จาก${ZONE_CALL_NAME[pick.from]}ขึ้นมือ${src ? ` — ${src.name}` : ""}`);
      cur.n -= 1;
      if (cur.n <= 0 || zoneCallOptions(g, cur).length === 0) done = true;
    } else {
    const isItem = cur.kind === "Item";
    const plan = isItem ? null : checkCall(g, side, card, pick.position);
    if (typeof plan === "string") return { state, ok: false, msg: plan };
    if (cur.pay) { const costErr = payCost(g, side, card); if (costErr) return { state, ok: false, msg: costErr }; }
    const zone = zoneArrOf(p, pick.from);
    zone.splice(zone.indexOf(pick.cardId), 1);
    if (pick.from === "gauge") syncGauge(p);
    if (pick.from === "deck") cur.usedDeck = true;
    if (isItem) {
      log(g, `${nameOf(side)} ติดตั้ง ${card.name} เพิ่มจาก${ZONE_CALL_NAME[pick.from]}${cur.pay ? " (จ่าย Call Cost)" : " (ไม่จ่าย Call Cost)"}${src ? ` — ${src.name}` : ""}`);
      fx(g, { k: "cast", side, cardId: pick.cardId, label: "EQUIP!" });
      equipCardToField(g, side, pick.cardId, card, "extra");
    } else {
      log(g, `${nameOf(side)} คอล ${card.name} จาก${ZONE_CALL_NAME[pick.from]}ลงสนาม${cur.pay ? " (จ่าย Call Cost)" : " (ไม่จ่าย Call Cost)"}${src ? ` — ${src.name}` : ""}`);
      fx(g, { k: "cast", side, cardId: pick.cardId, label: "CALL!" });
      placeCalled(g, side, pick.cardId, card, pick.position, plan as CallPlan);
    }
    cur.n -= 1;
    if (cur.n <= 0 || zoneCallOptions(g, cur).length === 0) done = true;
    }
  }
  if (done) {
    if (cur.usedDeck && cur.shuffle) { shuffleInPlace(p.deck); fx(g, { k: "shuffle", side }); log(g, `${nameOf(side)} สับเด็คหลังค้นการ์ด`); }
    g.pendingZoneCall = null;
    if (src && cur.cont && cur.cont.skills.length > 0 && !g.winner) {
      const baseFc = cur.cont.fcUid ? findFc(p, cur.cont.fcUid) ?? undefined : undefined;
      runSkills(g, side, src, cur.cont.skills, { fc: baseFc });
    }
    if (cur.resumeCounter && !g.pendingZoneCall && !g.pendingTarget && !g.pendingLook && !g.pendingSoul) afterCounter(g, side);
  }
  recalcAuras(g);
  return { state: g, ok: true, msg: pick ? (cur.kind === "Item" ? "ติดตั้งไอเทมสำเร็จ" : cur.kind === "Hand" ? "นำการ์ดขึ้นมือ" : "คอลมอนสเตอร์สำเร็จ") : (cur.kind === "Item" ? "ไม่ติดตั้ง" : cur.kind === "Hand" ? "ไม่หยิบ" : "ไม่คอล") };
}

export function createInitialState(
  hostDeck: Deck, guestDeck: Deck, hostFlag: Flag, guestFlag: Flag, cards: Card[],
  rules: RuleSet = DEFAULT_RULES
): GameState {
  const r = { ...DEFAULT_RULES, ...rules };
  const first: Side = r.firstPlayer === "host" ? "host" : r.firstPlayer === "guest" ? "guest" : Math.random() < 0.5 ? "host" : "guest";
  const g: GameState = {
    turn: 1,
    currentTurn: first,
    phase: "charge",
    rules: r,
    mulligan: { host: false, guest: false },
    battle: null,
    moveWindow: null,
    spellWindow: null,
    pendingLook: null,
    pendingSoul: null,
    pendingTarget: null,
    pendingZoneCall: null,
    firstPlayer: first,
    attacksThisTurn: 0,
    rev: 0,
    host: createPlayerState(hostDeck, hostFlag, cards),
    guest: createPlayerState(guestDeck, guestFlag, cards),
    log: [`เกมเริ่มต้นแล้ว! ${nameOf(first)} เริ่มก่อน${r.firstPlayerDraws ? "" : " (เทิร์นแรกไม่จั่ว)"} — เลือก Mulligan ก่อนเริ่มเล่น`],
    winner: null,
  };
  (["host", "guest"] as Side[]).forEach(s => {
    const f = s === "host" ? hostFlag : guestFlag;
    log(g, `${nameOf(s)} (${f?.name ?? "Flag"}): Life ${g[s].life} · มือเริ่มต้น ${g[s].hand.length} ใบ · เกจเริ่มต้น ${g[s].gauge} ใบ · เด็คเหลือ ${g[s].deck.length} ใบ`);
  });
  startTurn(g, !r.firstPlayerDraws); // ปกติผู้เล่นคนแรกก็เริ่มที่ Draw Phase และจั่ว 1 ใบเหมือนเทิร์นอื่น
  return g;
}

export function addLog(state: GameState, msg: string): GameState {
  const g = structuredClone(state);
  log(g, msg);
  return g;
}

export function mulliganDone(state: GameState): boolean {
  return state.mulligan.host && state.mulligan.guest;
}

// Mulligan: เอาการ์ดที่เลือกคืนเด็ค สับ แล้วจั่วใหม่เท่าจำนวนเดิม (ทำได้ครั้งเดียว)
export function mulligan(state: GameState, side: Side, indices: number[]): Result {
  if (state.mulligan[side]) return { state, ok: false, msg: "เลือก Mulligan ไปแล้ว" };
  const g = structuredClone(state);
  const p = g[side];
  const uniq = [...new Set(indices)].filter(i => i >= 0 && i < p.hand.length).sort((a, b) => b - a);
  const back = uniq.map(i => p.hand.splice(i, 1)[0]);
  if (back.length > 0) {
    p.deck.push(...back);
    for (let i = p.deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [p.deck[i], p.deck[j]] = [p.deck[j], p.deck[i]];
    }
    for (let i = 0; i < back.length && p.deck.length > 0; i++) p.hand.push(p.deck.shift()!);
  }
  g.mulligan[side] = true;
  log(g, `${nameOf(side)} ${back.length > 0 ? `Mulligan เปลี่ยนการ์ด ${back.length} ใบ` : "เก็บมือเดิม"}`);
  return { state: g, ok: true, msg: "Mulligan เสร็จแล้ว" };
}

/* ------------------------------------------------------------------ */
/* Public: thin wrappers (ใช้จาก UI / sandbox)                         */
/* ------------------------------------------------------------------ */
export function drawCard(state: GameState, side: Side, count = 1): GameState {
  const g = structuredClone(state);
  mDraw(g, side, count);
  return g;
}

export function addGauge(state: GameState, side: Side, count = 1): GameState {
  const g = structuredClone(state);
  mCharge(g, side, count, false);
  return g;
}

export function changeLife(state: GameState, side: Side, delta: number): GameState {
  const g = structuredClone(state);
  mLife(g, side, delta);
  return g;
}

// Size จริงของมอนสเตอร์บนสนาม = Size ของการ์ด + ค่าที่ปรับเองใน Sandbox (ต่ำสุด 0)
export function sizeOfFc(fc: FieldCard): number {
  return Math.max(0, (cardOfFc(fc)?.size ?? 0) + (fc.manualSize ?? 0) + (fc.auraSize ?? 0) + (fc.tempSize ?? 0));
}

export function totalMonsterSize(player: PlayerState): number {
  return player.monsters.reduce((sum, m) => sum + sizeOfFc(m), 0);
}

/* ------------------------------------------------------------------ */
/* Turn flow                                                           */
/* ------------------------------------------------------------------ */
function baseGuard(state: GameState, side: Side, ignoreTurn = false): string | null {
  if (state.winner) return "เกมจบแล้ว";
  if (!mulliganDone(state)) return "ต้องรอให้ทั้งสองฝั่งเลือก Mulligan ให้เสร็จก่อน";
  if (state.pendingLook) return `กำลังรอ${nameOf(state.pendingLook.side)}เลือกการ์ดหลังดูกอง`;
  if (state.pendingSoul) return `กำลังรอ${nameOf(state.pendingSoul.side)}เลือกการ์ดที่จะถอด Soul`;
  if (state.pendingTarget) return `กำลังรอ${nameOf(state.pendingTarget.side)}${state.pendingTarget.choice ? "เลือกความสามารถที่จะใช้" : "เลือกเป้าหมายมอนสเตอร์"}`;
  if (state.pendingZoneCall) return `กำลังรอ${nameOf(state.pendingZoneCall.side)}เลือกมอนสเตอร์ที่จะคอลจากสุสาน/เด็ค`;
  if (state.pendingFreeCall?.queue.length) return `กำลังรอ${nameOf(state.pendingFreeCall.queue[0].side)}ตัดสินใจว่าจะ Call การ์ดจากสุสานโดยไม่จ่าย Call Cost หรือไม่`;
  if (state.spellWindow) return "กำลังรอฝั่งตรงข้ามตัดสินใจ Counter ต่อเวทที่ร่าย";
  if (!ignoreTurn && state.currentTurn !== side) return "ยังไม่ใช่เทิร์นของคุณ";
  return null;
}

// Draw Phase: จั่วการ์ด 1 ใบ แล้วเข้า Charge & Draw
export function drawPhase(state: GameState, side: Side): Result {
  const bg = baseGuard(state, side);
  if (bg) return { state, ok: false, msg: bg };
  if (state.phase !== "draw") return { state, ok: false, msg: "ตอนนี้ไม่ใช่ Draw Phase" };
  const g = structuredClone(state);
  log(g, `${nameOf(side)} Draw Phase`);
  const extraDraw = ruleBonus(g, side, "drawUp");
  if (extraDraw > 0) log(g, `จั่วเพิ่ม ${extraDraw} ใบ จากความสามารถถาวร`);
  mDraw(g, side, 1 + extraDraw);
  if (!g.winner) g.phase = "charge";
  return { state: g, ok: true, msg: "จั่วการ์ดแล้ว เข้าสู่ Charge & Draw" };
}

export function chargeAndDraw(state: GameState, side: Side, handIndex: number | null): Result {
  const bg = baseGuard(state, side);
  if (bg) return { state, ok: false, msg: bg };
  if (state.phase === "draw") return { state, ok: false, msg: "ต้องจั่วการ์ดใน Draw Phase ก่อน (กดปุ่ม 'Draw')" };
  if (state.phase !== "charge") return { state, ok: false, msg: "ผ่านช่วง Charge & Draw ไปแล้ว" };
  const g = structuredClone(state);
  const p = g[side];
  if (handIndex !== null) {
    if (handIndex < 0 || handIndex >= p.hand.length) return { state, ok: false, msg: "ไม่พบการ์ดในมือ" };
    p.gaugePile.push(p.hand.splice(handIndex, 1)[0]);
    syncGauge(p);
    fx(g, { k: "charge", side, n: 1 });
    log(g, `${nameOf(side)} Charge การ์ด 1 ใบลงเกจ`);
    mDraw(g, side, 1);
  } else {
    log(g, `${nameOf(side)} ข้าม Charge & Draw`);
  }
  g.phase = "main";
  return { state: g, ok: true, msg: "เข้าสู่ Main Phase" };
}

export function goToAttack(state: GameState, side: Side): Result {
  const bg = baseGuard(state, side);
  if (bg) return { state, ok: false, msg: bg };
  if (state.battle) return { state, ok: false, msg: "กำลังรอ Counter" };
  if (state.phase !== "main") return { state, ok: false, msg: "ไป Attack Phase ได้จาก Main Phase เท่านั้น" };
  const g = structuredClone(state);
  g.phase = "attack";
  log(g, `${nameOf(side)} เข้าสู่ Attack Phase`);
  // Move: ตอนเริ่ม Attack Phase ฝั่งป้องกันที่มีมอนสเตอร์ [Move] ย้ายไปช่องว่างได้ก่อนเริ่มโจมตี
  const defender = other(side);
  if (g.rules.useAttackPhase && movableMonsters(g, defender).length > 0) {
    g.moveWindow = defender;
    log(g, `รอ ${nameOf(defender)} เลือกว่าจะใช้ Move หรือไม่...`);
  }
  return { state: g, ok: true, msg: "Attack Phase" };
}

export function goToFinal(state: GameState, side: Side): Result {
  const bg = baseGuard(state, side);
  if (bg) return { state, ok: false, msg: bg };
  if (state.moveWindow) return { state, ok: false, msg: "กำลังรอฝั่งตรงข้ามเลือก Move ก่อน" };
  if (state.battle) return { state, ok: false, msg: "กำลังรอ Counter" };
  if (state.phase === "final") return { state, ok: false, msg: "อยู่ Final Phase แล้ว" };
  if (state.phase === "draw" || state.phase === "charge") return { state, ok: false, msg: "ต้องผ่านช่วง Draw และ Charge & Draw ก่อน" };
  const g = structuredClone(state);
  g.phase = "final";
  log(g, `${nameOf(side)} เข้าสู่ Final Phase`);
  g[side].monsters.forEach(m => {
    const c = cardOfFc(m);
    if (c) applyEffects(g, side, c, "onFinal", { fc: m });
  });
  fireSet(g, side, "onFinal");
  return { state: g, ok: true, msg: "Final Phase" };
}

export function endTurn(state: GameState): GameState {
  if (state.battle || state.moveWindow || state.spellWindow || state.pendingLook || state.pendingSoul || state.pendingTarget || state.pendingFreeCall || state.pendingZoneCall || !mulliganDone(state)) return state;
  const g = structuredClone(state);
  if (g.winner) return g;
  endTurnMut(g);
  return g;
}

// จบเทิร์นบนสถานะที่กำลังแก้ไขอยู่ (ใช้ร่วมกับเอฟเฟกต์ที่บังคับจบเฟส)
function endTurnMut(g: GameState) {
  (["host", "guest"] as Side[]).forEach(s => {
    [...g[s].monsters, ...itemsOf(g[s])].forEach(m => {
      m.tempPower = 0; m.tempCritical = 0; m.tempDefense = 0; m.tempSize = 0; m.tempSrc = undefined; m.nullified = false; m.tempGrantedSkills = undefined;
    });
  });
  g.currentTurn = other(g.currentTurn);
  g.turn++;
  startTurn(g, false);
}

// เอฟเฟกต์ endOppPhase: จบเฟสปัจจุบันของเทิร์นคู่แข่ง (owner = เจ้าของเอฟเฟกต์ ซึ่งไม่ใช่เจ้าของเทิร์น)
const PHASE_TH: Record<string, string> = { draw: "Draw", charge: "Charge & Draw", main: "Main", attack: "Attack", final: "Final" };
function applyPhaseEnd(g: GameState, owner: Side) {
  if (g.winner) return;
  const turnSide = g.currentTurn;
  if (turnSide === owner) { log(g, "ตอนนี้ไม่ใช่เทิร์นของคู่แข่ง — ไม่มีเฟสของคู่แข่งให้จบ"); return; }
  const ph = g.phase;
  if (ph === "draw" || ph === "charge") { log(g, `เฟส ${PHASE_TH[ph]} ของคู่แข่งจบด้วยเอฟเฟกต์ไม่ได้`); return; }
  log(g, `⏹ จบเฟส ${PHASE_TH[ph]} ของ${nameOf(turnSide)}!`);
  if (ph === "main") {
    // ถ้าเกมใช้ Attack Phase เข้า Attack Phase ต่อ ไม่งั้นข้ามไป Final
    if (g.rules.useAttackPhase) { g.phase = "attack"; log(g, `${nameOf(turnSide)} เข้าสู่ Attack Phase`); return; }
  }
  if (ph === "main" || ph === "attack") {
    g.phase = "final";
    log(g, `${nameOf(turnSide)} เข้าสู่ Final Phase`);
    g[turnSide].monsters.forEach(m => { const c = cardOfFc(m); if (c) applyEffects(g, turnSide, c, "onFinal", { fc: m }); });
    fireSet(g, turnSide, "onFinal");
    return;
  }
  endTurnMut(g); // จบ Final Phase = จบเทิร์น
}

/* ------------------------------------------------------------------ */
/* Playing cards                                                       */
/* ------------------------------------------------------------------ */
function guardTurn(state: GameState, side: Side, needPhase: "main" | "final" | "attack", anyActivePhase = false): string | null {
  const bg = baseGuard(state, side);
  if (bg) return bg;
  if (state.battle) return "กำลังรอฝั่งตรงข้ามตัดสินใจ Counter";
  if (state.moveWindow) return "กำลังรอฝั่งตรงข้ามเลือก Move (ตอนเริ่ม Attack Phase) ก่อน จึงจะโจมตีได้";
  if (state.phase === "draw") return "ยังอยู่ใน Draw Phase — ต้องจั่วการ์ดก่อน (กดปุ่ม 'Draw') แล้วผ่าน Charge & Draw จึงจะลงการ์ดได้";
  if (state.phase === "charge") return "ต้องผ่านช่วง Charge & Draw ก่อน (กด 'ข้าม' ถ้าไม่ Charge)";
  if (anyActivePhase) return null;
  if (needPhase === "main" && state.phase !== "main") return "ลงการ์ด/ร่ายเวทได้เฉพาะ Main Phase";
  if (needPhase === "attack" && state.phase !== (state.rules.useAttackPhase ? "attack" : "main"))
    return state.rules.useAttackPhase ? "โจมตีได้เฉพาะ Attack Phase" : "โจมตีได้เฉพาะ Main Phase";
  if (needPhase === "final" && state.phase !== "final") return "Impact ใช้ได้เฉพาะ Final Phase";
  return null;
}

// ตรวจค่าใช้จ่าย: คืนข้อความอธิบายถ้าจ่ายไม่ได้ (จ่ายได้ทั้งเกจและ Life พร้อมกัน)
function costProblem(g: GameState, side: Side, card: Card): string | null {
  const p = g[side];
  const c = callCostAmounts(effCostCard(g, side, card));
  if (p.gaugePile.length < c.gauge)
    return `เกจไม่พอ: ต้องจ่ายเกจ ${c.gauge} แต่คุณมีเกจเพียง ${p.gaugePile.length}`;
  if (c.life > 0 && p.life <= c.life)
    return `Life ไม่พอ: ต้องจ่าย Life ${c.life} แต่คุณมี Life ${p.life} (หลังจ่ายต้องเหลืออย่างน้อย 1)`;
  return null;
}

function payCost(g: GameState, side: Side, card: Card): string | null {
  const bad = costProblem(g, side, card);
  if (bad) return bad;
  const c = callCostAmounts(effCostCard(g, side, card));
  if (c.gauge > 0) mPayGauge(g, side, c.gauge);
  if (c.life > 0) g[side].life -= c.life;
  return null;
}

// เงื่อนไขการลงแบบ "ต้องมีการ์ดชื่อ ... และ ... บนสนามก่อน" (callRequires): หาการ์ดบนสนามของเราที่ตรงกับแต่ละชื่อ (ใบละ 1 ครั้ง ชื่อตรงทั้งหมดมาก่อน แล้วค่อยชื่อที่มีข้อความนั้น)
export function matchCallRequires(p: PlayerState, names: string[]): { uids: string[]; missing: string[] } {
  const pool = [...p.monsters, ...itemsOf(p)];
  const used = new Set<string>();
  const missing: string[] = [];
  names.map(n => n.trim()).filter(Boolean).forEach(n => {
    const needle = n.toLowerCase();
    const free = pool.filter(x => !used.has(x.uid));
    const hit = free.find(x => (getCard(x.cardId)?.name ?? "").trim().toLowerCase() === needle) ?? free.find(x => textHas(getCard(x.cardId)?.name, needle));
    if (hit) used.add(hit.uid); else missing.push(n);
  });
  return { uids: [...used], missing };
}

// เอาการ์ดเงื่อนไขออกจากสนามแล้วคืนรายการ (Soul ของแต่ละใบลงสุสาน) — ผู้เรียกนำ cardId ไปใส่ Soul ของการ์ดที่ลงใหม่
function takeCallRequires(p: PlayerState, uids: string[]): string[] {
  const taken: string[] = [];
  [...p.monsters, ...itemsOf(p)].filter(f => uids.includes(f.uid)).forEach(f => {
    taken.push(f.cardId);
    if (f.soul.length > 0) p.dropZone.push(...f.soul);
  });
  p.monsters = p.monsters.filter(m => !uids.includes(m.uid));
  uids.forEach(u => { if (isItemUid(p, u)) detachItem(p, u); });
  return taken;
}

// จำนวนการ์ดสูงสุดที่เลือกนำเข้า Soul ได้ตอนลงการ์ดแบบ Soul Charge กี่ใบก็ได้ (0 ถ้าการ์ดไม่ใช่แบบนี้)
export function callSoulCap(g: GameState, side: Side, card: Card): number {
  if (!card.callSoulAny) return 0;
  const max = (card.callSoulMax ?? 0) > 0 ? (card.callSoulMax as number) : Infinity;
  return Math.max(0, Math.min(g[side].deck.length, max));
}

// ตรวจเงื่อนไขการลงสนาม (ช่อง / การ์ดเงื่อนไข / Size / เด็คสำหรับ Call Cost) — ใช้ร่วมกันทั้งการลงปกติและ Impact Call
type CallPlan = { absorbUids: string[]; soulN: number; replaceUid?: string };
function checkCall(g: GameState, side: Side, card: Card, position: number, ignoreSize?: boolean, soulChoice?: number, replace?: boolean): string | CallPlan {
  const p = g[side];
  // ต้องมีการ์ดที่กำหนด (callRequires) บนสนามก่อน ลงแล้วการ์ดเหล่านั้นเข้า Soul ของการ์ดนี้
  const reqNames = (card.callRequires ?? []).map(n => n.trim()).filter(Boolean);
  let absorbUids: string[] = [];
  if (reqNames.length > 0) {
    const m = matchCallRequires(p, reqNames);
    if (m.missing.length > 0) return `ลง ${card.name} ไม่ได้ — ต้องมีการ์ดเหล่านี้บนสนามก่อน: ${m.missing.map(n => `“${n}”`).join(", ")}`;
    absorbUids = m.uids;
  }
  // ช่องที่การ์ดเงื่อนไขอยู่จะว่างหลังถูกนำเข้า Soul จึงลงทับช่องนั้นได้
  const occupant = p.monsters.find(m => m.position === position && !absorbUids.includes(m.uid));
  if (occupant && !replace) return `ช่อง${POSITION_NAMES[position]}มีมอนสเตอร์อยู่แล้ว`;
  // คอลทับ (replace): มอนสเตอร์ในช่องนั้นถูกแทนที่ จึงไม่นับ Size ของใบเดิม
  const replaceUid = occupant && replace ? occupant.uid : undefined;

  // Size 0 วางได้เสมอ ไม่นับรวมขีดจำกัด Size (การ์ดเงื่อนไขที่ออกจากสนามไม่นับ Size)
  const currentSize = totalMonsterSize(p) - p.monsters.filter(m => absorbUids.includes(m.uid) || m.uid === replaceUid).reduce((sum, m) => sum + sizeOfFc(m), 0);
  const callSize = Math.max(0, card.size + sizeModWhenCalled(g, side, card) + handBuffOf(g, side, card).size); // สกิลลด Size ของตัวเอง (ถ้าเงื่อนไขครบ) นับตอนลงสนามด้วย
  if (!ignoreSize && callSize > 0 && currentSize + callSize > maxSizeOf(g, side))
    return `Size เกิน: ในสนามมี Size รวม ${currentSize} + ${card.name} (Size ${callSize}) = ${currentSize + callSize} เกินขีดจำกัด ${maxSizeOf(g, side)}`;

  let soulN = Math.max(0, card.callSoulFromDeck ?? 0);
  if (card.callSoulAny) {
    // Soul Charge กี่ใบก็ได้: ผู้เล่นเลือกจำนวน (0 ถึงเพดาน) — ไม่เลือก = 0 ใบ
    const cap = callSoulCap(g, side, card);
    const want = Math.max(0, Math.floor(soulChoice ?? 0));
    if (want > cap) return `Soul Charge ได้ไม่เกิน ${cap} ใบ (เด็คเหลือ ${p.deck.length} ใบ${(card.callSoulMax ?? 0) > 0 ? ` · เพดานของการ์ดนี้ ${card.callSoulMax}` : ""})`;
    soulN = want;
  } else if (soulN > 0 && p.deck.length < soulN) {
    return `เด็คไม่พอสำหรับ Call Cost: ต้องนำการ์ดบนเด็ค ${soulN} ใบเข้า Soul แต่เด็คเหลือ ${p.deck.length} ใบ`;
  }
  return { absorbUids, soulN, replaceUid };
}

// คอลทับ: เอามอนสเตอร์ใบเดิมออกจากช่องก่อนวางใบใหม่ (ไม่ถือว่าถูกทำลาย)
function takeReplaced(g: GameState, side: Side, plan: CallPlan): { cardId: string; soul: string[] } | null {
  if (!plan.replaceUid) return null;
  const p = g[side];
  const old = p.monsters.find(m => m.uid === plan.replaceUid);
  if (!old) return null;
  p.monsters = p.monsters.filter(m => m.uid !== old.uid);
  return { cardId: old.cardId, soul: old.soul };
}
// หลังวางใบใหม่แล้ว: ส่งใบเดิม (และ Soul ของมัน) ลงสุสาน หรือเข้า Soul ของใบใหม่ตามที่ตั้ง
function finishReplaced(g: GameState, side: Side, rep: { cardId: string; soul: string[] } | null, newCard: Card, position: number, to?: "drop" | "soul") {
  if (!rep) return;
  const p = g[side];
  const oldName = getCard(rep.cardId)?.name ?? "มอนสเตอร์เดิม";
  const fc = to === "soul" ? p.monsters.find(m => m.position === position && m.cardId === newCard.id) : undefined;
  if (fc) { fc.soul.push(rep.cardId, ...rep.soul); log(g, `${newCard.name} คอลทับ ${oldName} — ใบเดิมเข้า Soul ของ ${newCard.name}`); }
  else { p.dropZone.push(rep.cardId, ...rep.soul); log(g, `${newCard.name} คอลทับ ${oldName} — ใบเดิมลงสุสาน`); }
}

// วางมอนสเตอร์ลงสนามจริง (หลังจ่ายค่าใช้จ่ายและเอาออกจากมือแล้ว): Soul, Buddy Call (Buddy Gift), เอฟเฟกต์ "เมื่อลงสนาม"
function placeCalled(g: GameState, side: Side, cardId: string, card: Card, position: number, plan: CallPlan, how: "call" | "impact" = "call") {
  { const pc = g[side]; const seen = pc.calledIds ?? (pc.calledIds = []); if (!seen.includes(cardId)) seen.push(cardId); } // จำไว้ว่าเคยคอลใบไหน (ไม่ซ้ำ) สำหรับเงื่อนไขนับประวัติ
  const p = g[side];
  const fc = newFieldCard(cardId, position);
  if (plan.soulN > 0) {
    fc.soul = p.deck.splice(0, plan.soulN);
    log(g, `${card.name} ได้ Soul ${plan.soulN} ใบจากเด็ค (Call Cost)`);
  }
  let absorbedN = 0;
  if (plan.absorbUids.length > 0) {
    const names = takeCallRequires(p, plan.absorbUids);
    absorbedN = names.length;
    fc.soul.push(...names);
    log(g, `${card.name} นำ ${names.map(id => getCard(id)?.name ?? "การ์ด").join(", ")} จากสนามเข้า Soul`);
  }
  p.monsters.push(fc);
  // มอนสเตอร์ไม้ตายแสดงเป็นแนวนอนเมื่อ Stand (ลงสนามมาในสถานะ Stand พร้อมโจมตีได้ทันที)
  log(g, how === "impact" ? `🔥 Impact Call! ${card.name} ลงสนาม (ช่อง${POSITION_NAMES[position]})` : `${card.name} ลงสนาม (ช่อง${POSITION_NAMES[position]})`);

  // Buddy Call: Buddy แต่ละตัว (ช่องบัดดี้มีได้ 1-4 ตัว) ทำได้ตัวละ 1 ครั้งต่อเกม — ได้ Buddy Gift เมื่อลงสนามสำเร็จเท่านั้น
  const myBuddies = deckBuddies(p);
  const calledBuddies = p.buddiesCalled ?? (p.buddyCalledThisGame && p.buddyId ? [p.buddyId] : []);
  const isBuddyCall = myBuddies.includes(cardId) && !calledBuddies.includes(cardId);
  fx(g, { k: "call", side, uid: fc.uid, pos: position, buddy: isBuddyCall });
  if (plan.soulN + absorbedN > 0) fx(g, { k: "soulIn", side, uid: fc.uid, pos: position, n: plan.soulN + absorbedN });
  if (isBuddyCall) {
    p.buddiesCalled = [...calledBuddies, cardId];
    p.buddyCalledThisGame = myBuddies.every(b => p.buddiesCalled!.includes(b));
    log(g, `Buddy Call "${card.name}"! ได้รับ Buddy Gift`);
    { const bl = g.rules.buddyCallLife + ruleBonus(g, side, "buddyGiftUp"); if (bl > 0) mLife(g, side, bl); }
  }
  bumpCounter(g, side, "call");
  applyEffects(g, side, card, "onCall", { fc });
  if (isBuddyCall) applyEffects(g, side, card, "onBuddyCall", { fc });
  fireFieldTriggers(g, side, "onAllyCall", card, fc.uid); // มอนสเตอร์ใบอื่นของเราที่ตอบสนองต่อการลงสนาม
  recalcAuras(g);
  return fc;
}

// ลงมอนสเตอร์ปกติใน Main Phase — มอนสเตอร์ไม้ตายลงด้วยวิธีนี้ไม่ได้ (ต้อง Impact Call ใน Final Phase)
// byEffect = ถูกเอฟเฟกต์เรียกลงสนาม (ข้ามข้อจำกัดของมอนสเตอร์ไม้ตาย ลงได้ทุกเฟสและไม่จำกัดจำนวน; ใช้กับโหมด Sandbox ด้วย)
export function callMonster(state: GameState, side: Side, handIndex: number, position: number, opts?: { ignoreSize?: boolean; byEffect?: boolean; soulN?: number }): Result {
  const card0 = getCard(state[side].hand[handIndex]);
  if (card0 && isMonsterImpact(card0) && !opts?.byEffect)
    return { state, ok: false, msg: `${card0.name} เป็นมอนสเตอร์ไม้ตาย — ลงใน Main Phase ไม่ได้ ต้อง Impact Call ใน Final Phase (เทิร์นละ 1 ใบ)` };
  const err = guardTurn(state, side, "main", !!opts?.byEffect);
  if (err) return { state, ok: false, msg: err };
  const g = structuredClone(state);
  const p = g[side];
  const cardId = p.hand[handIndex];
  const card = cardId ? getCard(cardId) : undefined;
  if (!card) return { state, ok: false, msg: "ไม่พบการ์ดใบนี้ในมือ" };
  if (card.type !== "Monster") return { state, ok: false, msg: `${card.name} ไม่ใช่มอนสเตอร์ จึงลงช่องมอนสเตอร์ไม่ได้` };
  const plan = checkCall(g, side, card, position, opts?.ignoreSize, opts?.soulN);
  if (typeof plan === "string") return { state, ok: false, msg: plan };

  const costErr = payCost(g, side, card);
  if (costErr) return { state, ok: false, msg: costErr };

  p.hand.splice(handIndex, 1);
  placeCalled(g, side, cardId, card, position, plan);
  return { state: g, ok: true, msg: `${card.name} ลงสนามสำเร็จ` };
}

// LGND-Crossnize: นำการ์ดที่มีคีย์เวิร์ดนี้จากมือเข้าเป็น Soul ของมอนสเตอร์/ไอเทมบนสนาม (Main Phase, ไม่เสีย Call Cost)
// ผล: เจ้าของโซลได้ Power/Critical ตามการ์ดนั้น และใช้ความสามารถทั้งหมดของมันได้ · Soul ใบนี้ถอดไม่ได้ · ถ้าเจ้าของโซลออกจากสนามการ์ดทั้งคู่ลงสุสาน
export function lgndCrossnizeTargets(state: GameState, side: Side): FieldCard[] {
  const p = state[side];
  return [...p.monsters, ...itemsOf(p)];
}
export function lgndCrossnize(state: GameState, side: Side, handIndex: number, targetUid: string, opts?: { free?: boolean }): Result {
  const cardId = state[side].hand[handIndex];
  const card = cardId ? getCard(cardId) : undefined;
  if (!card) return { state, ok: false, msg: "ไม่พบการ์ดใบนี้ในมือ" };
  if (!hasKeyword(card, "lgndCrossnize")) return { state, ok: false, msg: `${card.name} ไม่มี LGND-Crossnize` };
  const err = guardTurn(state, side, "main", !!opts?.free);
  if (err) return { state, ok: false, msg: err };
  const g = structuredClone(state);
  const p = g[side];
  const host = findFc(p, targetUid);
  if (!host) return { state, ok: false, msg: "ไม่พบการ์ดเป้าหมายบนสนาม" };
  p.hand.splice(handIndex, 1);
  host.soul.push(cardId);
  host.crossnized = [...(host.crossnized ?? []), cardId];
  log(g, `🔗 ${nameOf(side)} LGND-Crossnize! นำ ${card.name} เข้าเป็น Soul ของ ${cardOfFc(host)?.name ?? "การ์ด"} — ได้ Power +${card.power} / Critical +${card.critical} และใช้ความสามารถของมันได้ (ถอด Soul ใบนี้ไม่ได้)`);
  fx(g, { k: "soulIn", side, uid: host.uid, pos: posOf(g, side, host), n: 1 });
  recalcAuras(g);
  return { state: g, ok: true, msg: `LGND-Crossnize ${card.name}` };
}

// Impact Call (มอนสเตอร์ไม้ตาย): ทำได้เฉพาะ Final Phase เทิร์นละ 1 ใบ ตามกติกาการลงมอนสเตอร์ทุกอย่าง (Call Cost / Size / ช่อง)
// และนับเป็นการร่าย Impact ด้วย — ฝั่งตรงข้ามใช้ Counter ตอบโต้ได้ ถ้าถูกยกเลิกการ์ดจะลงสุสาน (ค่าใช้จ่ายที่จ่ายไปแล้วไม่คืน)
export function impactCall(state: GameState, side: Side, handIndex: number, position: number, opts?: { ignoreSize?: boolean; free?: boolean; soulN?: number }): Result {
  const card0 = getCard(state[side].hand[handIndex]);
  if (!card0) return { state, ok: false, msg: "ไม่พบการ์ดใบนี้ในมือ" };
  if (!isMonsterImpact(card0)) return { state, ok: false, msg: `${card0.name} ไม่ใช่มอนสเตอร์ไม้ตาย` };
  const err = guardTurn(state, side, "final");
  if (err) return { state, ok: false, msg: err === "Impact ใช้ได้เฉพาะ Final Phase" ? "Impact Call มอนสเตอร์ไม้ตายได้เฉพาะ Final Phase" : err };
  if (!opts?.free && state[side].impactCalledTurn === state.turn)
    return { state, ok: false, msg: "เทิร์นนี้ Impact Call ไปแล้ว 1 ใบ — Impact Call ได้เทิร์นละ 1 ใบเท่านั้น (การเรียกลงด้วยเอฟเฟกต์ไม่จำกัด)" };

  const g = structuredClone(state);
  const p = g[side];
  const cardId = p.hand[handIndex];
  const card = getCard(cardId)!;
  if (cardLimitReached(g, side, card)) return { state, ok: false, msg: cardLimitMsg(card) };
  const plan = checkCall(g, side, card, position, opts?.ignoreSize, opts?.soulN);
  if (typeof plan === "string") return { state, ok: false, msg: plan };
  const costErr = payCost(g, side, card);
  if (costErr) return { state, ok: false, msg: `Impact Call ${card.name} ไม่ได้ — ${costErr}` };
  noteCardUse(g, side, card);

  p.hand.splice(handIndex, 1);
  p.impactCalledTurn = g.turn;
  log(g, `${nameOf(side)} Impact Call ${card.name}! (นับเป็นการร่าย Impact)`);
  fx(g, { k: "cast", side, cardId, label: "IMPACT!" });
  // เปิดจังหวะ Counter ให้ฝั่งตรงข้ามก่อนการ์ดลงสนาม (เหมือนการร่าย Impact)
  g.spellWindow = { casterSide: side, cardId, negated: false, impactCall: { position, ignoreSize: opts?.ignoreSize, soulN: opts?.soulN } };
  if (g.rules.enableCounter && counterOptions(g, other(side)).length > 0) {
    log(g, `รอ ${nameOf(other(side))} เลือกว่าจะใช้ Counter กับ Impact Call ${card.name} หรือไม่...`);
    return { state: g, ok: true, msg: "รอ Counter" };
  }
  resolveSpell(g);
  return { state: g, ok: true, msg: `Impact Call ${card.name} สำเร็จ` };
}

// การ์ดที่มีคีย์เวิร์ด Set (แบบ engine, ป้าย kw เก่า, หรือคีย์เวิร์ดกำหนดเองชื่อ "Set")
// ซ่อนข้อมูลลับก่อนส่งให้ผู้ชม: มือ/เด็ค/เกจ/การ์ด Set ที่คว่ำ (เหลือแค่จำนวน) และตัวเลือกที่ค้างอยู่ซึ่งเผยเด็ค
export function maskForSpectator(state: GameState): GameState {
  const g = structuredClone(state);
  (["host", "guest"] as Side[]).forEach(sd => {
    const p = g[sd];
    p.hand = p.hand.map(() => "?");
    p.handMods = undefined;
    p.deck = p.deck.map(() => "?");
    p.gaugePile = p.gaugePile.map(() => "?");
    p.setZone = p.setZone.map(id => { const c = getCard(id); return c && hasSetKeyword(c) ? id : "?"; });
    p.soulCallOffers = undefined;
    p.abilityOffers = undefined;
  });
  g.pendingLook = null;
  g.pendingSoul = null;
  g.pendingZoneCall = null;
  g.pendingTarget = null;
  g.pendingFreeCall = null;
  return g;
}

// รหัสการ์ดที่เห็นได้จากสถานะ (ไว้ส่งข้อมูลการ์ด/รูปให้ผู้ชมเฉพาะใบที่เห็นได้)
export function collectPublicCardIds(g: GameState): string[] {
  const out = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === "string") { if (v !== "?" && _cardCache[v]) out.add(v); return; }
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (v && typeof v === "object") Object.values(v as Record<string, unknown>).forEach(walk);
  };
  walk(g.host);
  walk(g.guest);
  walk(g.fx);
  return [...out];
}

export function hasSetKeyword(card: Card): boolean {
  return (card.autoSkills ?? []).some(s => s.name === "Set" || s.effects.some(e => e.type === "set" || (e.type === "kw" && e.name === "Set")));
}
// Set ชื่อเดียวกันได้กี่ใบ (ค่าของคีย์เวิร์ด; ป้ายเก่า = 1)
function setLimit(card: Card): number {
  let n = 0;
  (card.autoSkills ?? []).forEach(sk => sk.effects.forEach(e => { if (e.type === "set") n = Math.max(n, Math.floor(e.value) || 1); }));
  return n || 1;
}
// การ์ด Set ที่ "เปิดหน้า" อยู่ในช่อง Set ของ side (ไม่นับการ์ด Counter ที่วางคว่ำ)
export function activeSetCards(p: PlayerState): Card[] {
  return p.setZone.map(id => getCard(id)).filter((c): c is Card => !!c && hasSetKeyword(c));
}

// Soul ใต้การ์ด Set ของเราที่เป็นต้นทางของเอฟเฟกต์ (เมื่อไม่มีการ์ดบนสนามเป็นเป้าหมาย): ใช้เก็บ Soul ของการ์ด Set ใบนั้นเอง
function ownSetSoul(g: GameState, side: Side, card: Card, ctx?: { fc?: FieldCard }): string[] | null {
  if (ctx?.fc || !hasSetKeyword(card)) return null;
  const p = g[side];
  const i = p.setZone.lastIndexOf(card.id);
  return i < 0 ? null : normSetSoul(p)[i];
}

// ผลต่อเนื่องจากการ์ด Set: บัฟ Power/Defense/Critical ให้มอนสเตอร์และไอเทมของเจ้าของ (คำนวณใหม่ทุกครั้งที่ Set เปลี่ยน)
// บันทึกที่มาของบัฟชั่วคราว/ค่า aura (ไว้อธิบายตัวเลขตอนวางเมาส์)
function noteTemp(t: FieldCard, stat: StatSrc["stat"], v: number, label: string) {
  if (!v) return;
  t.tempSrc = [...(t.tempSrc ?? []), { stat, v, label }];
}
function noteAura(t: FieldCard, stat: StatSrc["stat"], v: number, label: string) {
  if (!v) return;
  t.auraSrc = [...(t.auraSrc ?? []), { stat, v, label }];
}

export function recalcAuras(g: GameState) {
  recalcAurasCore(g);
  checkWin(g, true); // การ์ดที่กันแพ้ออกจากสนาม/ถูก Nullify ขณะ Life เป็น 0 → แพ้ทันที
}
function recalcAurasCore(g: GameState) {
  (["host", "guest"] as Side[]).forEach(side => {
    const p = g[side];
    // soulGrant: การ์ดใน Soul ที่ระบุว่าให้ความสามารถแก่เจ้าของโซล (ชื่อเจ้าของโซลตรงกับ targetName หรือว่าง = ทุกใบ)
    fieldCardsOf(p).forEach(fc => {
      const hostName = getCard(fc.cardId)?.name ?? "";
      const seen = new Set<string>();
      const granted: AutoSkill[] = [];
      fc.soul.forEach(id => {
        const sc = getCard(id);
        if (!sc || seen.has(id)) return;
        const isGrant = (sk: AutoSkill) => sk.effects.some(e => e.type === "soulGrant");
        // ใช้ได้กับสกิล soulGrant ทุกทริกเกอร์ (ถาวร / เมื่อลงสนาม ฯลฯ) · ชื่อ/คุณสมบัติของเจ้าของโซลตรงกับข้อความใดข้อความหนึ่ง (คั่นหลายค่าด้วย ,) หรือว่าง = ทุกใบ
        const hostAttr = getCard(fc.cardId)?.attribute;
        const ok = (sc.autoSkills ?? []).some(sk => sk.effects.some(e => {
          if (e.type !== "soulGrant") return false;
          const alts = splitAlts(e.targetName);
          if (alts.length === 0) return true;
          return alts.some(a => (e.targetMatch === "name" ? altHas(hostName, a) : e.targetMatch === "attr" ? altHas(hostAttr, a) : altHas(hostName, a) || altHas(hostAttr, a)));
        }));
        if (!ok) return;
        seen.add(id); // การ์ดชื่อ/ใบเดียวกันหลายใบใน Soul นับครั้งเดียว กันสกิลทำงานซ้ำ
        (sc.autoSkills ?? []).forEach(sk => { if (!isGrant(sk)) granted.push({ ...sk, grantedBy: sc.name }); });
      });
      // LGND-Crossnize: ใช้ความสามารถทั้งหมดของการ์ดที่ผสานอยู่ได้ (ยกเว้นตัวคีย์เวิร์ดผสานเอง)
      (fc.crossnized ?? []).forEach(id => {
        const sc = getCard(id);
        (sc?.autoSkills ?? []).forEach(sk => {
          if (sk.effects.some(e => e.type === "lgndCrossnize" || e.type === "soulGrant")) return;
          granted.push({ ...sk, grantedBy: `${sc!.name} (LGND-Crossnize)` });
        });
      });
      fc.grantedSkills = granted.length > 0 ? granted : undefined;
    });
    let pw = 0, df = 0, cr = 0, pps = 0, cps = 0;
    const setParts: { name: string; pw: number; df: number; cr: number; pps: number; cps: number }[] = [];
    activeSetCards(p).forEach(c => {
      const part = { name: c.name, pw: continuousSum(c, "buffPower"), df: continuousSum(c, "buffDefense"), cr: continuousSum(c, "buffCritical"), pps: continuousSum(c, "powerPerSoul"), cps: continuousSum(c, "criticalPerSoul") };
      pw += part.pw; df += part.df; cr += part.cr; pps += part.pps; cps += part.cps;
      setParts.push(part);
    });
    [...p.monsters, ...itemsOf(p)].forEach(fc => {
      fc.auraPower = pw + pps * fc.soul.length; fc.auraDefense = df; fc.auraCritical = cr + cps * fc.soul.length; fc.auraSize = 0;
      fc.auraSrc = undefined;
      setParts.forEach(sp => {
        noteAura(fc, "power", sp.pw, `Set: ${sp.name}`); noteAura(fc, "defense", sp.df, `Set: ${sp.name}`); noteAura(fc, "critical", sp.cr, `Set: ${sp.name}`);
        if (fc.soul.length > 0) {
          noteAura(fc, "power", sp.pps * fc.soul.length, `Set: ${sp.name} · ${sp.pps} ต่อโซล ${fc.soul.length} ใบ`);
          noteAura(fc, "critical", sp.cps * fc.soul.length, `Set: ${sp.name} · ${sp.cps} ต่อโซล ${fc.soul.length} ใบ`);
        }
      });
    });

    // LGND-Crossnize: ได้ Power และ Critical ตามการ์ดที่ผสานอยู่ในโซล
    fieldCardsOf(p).forEach(fc => {
      (fc.crossnized ?? []).forEach(id => {
        const sc = getCard(id);
        if (!sc) return;
        fc.auraPower = (fc.auraPower ?? 0) + sc.power;
        fc.auraCritical = (fc.auraCritical ?? 0) + sc.critical;
        noteAura(fc, "power", sc.power, `LGND-Crossnize: ${sc.name}`);
        noteAura(fc, "critical", sc.critical, `LGND-Crossnize: ${sc.name}`);
      });
    });

    // บัฟถาวรแบบมีเงื่อนไข (condBuff ในสกิล "ถาวร"): มีผลตราบที่เงื่อนไขครบ
    const runCond = (card: Card, self: FieldCard | null) => {
      (card.autoSkills ?? []).forEach(sk => {
        if (sk.trigger !== "continuous" || !skillWorks(self, sk)) return;
        sk.effects.forEach(e => {
          if (e.type !== "condBuff" || !condBuffMet(g, side, e, self)) return;
          const amt = condBuffAmounts(e);
          const srcName = sk.grantedBy ? `${sk.grantedBy} (ผ่านโซล)` : card.name;
          condBuffTargets(g, side, e, self).forEach(t => {
            noteAura(t, "power", amt.power, `${srcName} · เงื่อนไขครบ`); noteAura(t, "critical", amt.critical, `${srcName} · เงื่อนไขครบ`);
            noteAura(t, "defense", amt.defense, `${srcName} · เงื่อนไขครบ`); noteAura(t, "size", amt.size, `${srcName} · เงื่อนไขครบ`);
            t.auraPower = (t.auraPower ?? 0) + amt.power;
            t.auraCritical = (t.auraCritical ?? 0) + amt.critical;
            t.auraDefense = (t.auraDefense ?? 0) + amt.defense;
            t.auraSize = (t.auraSize ?? 0) + amt.size;
            const kws: AutoEffect[] = (e.grantKw ?? []).map(k => ({ type: k, value: 1 }));
            if (kws.length > 0) t.grantedSkills = [...(t.grantedSkills ?? []), { trigger: "continuous", effects: kws, grantedBy: srcName }]; // ได้คีย์เวิร์ดตราบที่เงื่อนไขครบ
          });
        });
      });
    };
    fieldCardsOf(p).forEach(fc => {
      const c = cardOfFc(fc); // ถ้าถูก Nullify เฉพาะสกิลที่ไม่ติดธง "ไม่สามารถถูกยกเลิกได้" จะใช้ไม่ได้ (เช็กรายสกิลใน runCond)
      if (c) runCond(c, fc);
    });
    activeSetCards(p).forEach(c => runCond(c, null));
    // ความสามารถประจำ Flag (สกิลถาวร): ทำงานเหมือนการ์ดที่ไม่มีตัวการ์ดบนสนาม
    if (p.flagSkills && p.flagSkills.length > 0) runCond(flagAsCard(g, side), null);

    // handBuff (ไม่ติ๊ก "เฉพาะตอนอยู่บนมือ"): การ์ดที่ลงสนามแล้วและตรงเงื่อนไขได้บัฟต่อ ตราบที่การ์ดต้นทางยังอยู่บนสนาม (ไม่นับการ์ดต้นทางเอง)
    const runHandKeep = (c: Card, self: FieldCard | null) => {
      (c.autoSkills ?? []).forEach(sk => {
        if (sk.trigger !== "continuous" || !skillWorks(self, sk)) return;
        sk.effects.forEach(e => {
          if (e.type !== "handBuff" || e.handOnly) return;
          const a = condBuffAmounts(e);
          const src = `${sk.grantedBy ? `${sk.grantedBy} (ผ่านโซล)` : c.name} · บัฟการ์ดบนมือ`;
          fieldCardsOf(p).forEach(t => {
            if (self && t.uid === self.uid) return;
            const tc = getCard(t.cardId);
            if (!tc || !handBuffMatches(tc, e)) return;
            noteAura(t, "power", a.power, src); noteAura(t, "critical", a.critical, src); noteAura(t, "defense", a.defense, src); noteAura(t, "size", a.size, src);
            t.auraPower = (t.auraPower ?? 0) + a.power;
            t.auraCritical = (t.auraCritical ?? 0) + a.critical;
            t.auraDefense = (t.auraDefense ?? 0) + a.defense;
            t.auraSize = (t.auraSize ?? 0) + a.size;
          });
        });
      });
    };
    fieldCardsOf(p).forEach(fc => { const c = cardOfFc(fc); if (c) runHandKeep(c, fc); });
    activeSetCards(p).forEach(c => runHandKeep(c, null));

    // soulCond: ถ้าโซลของการ์ดมีการ์ดที่กำหนดครบ X ใบ → ผู้ได้รับ (การ์ดนี้ หรือการ์ดอื่นของเราที่คุณสมบัติ/ชื่อตรง) ได้บัฟสถานะ (คูณตามจำนวนโซลได้) และ/หรือคีย์เวิร์ด
    // (คำนวณใหม่ทุกครั้ง จึงหายเมื่อโซลไม่ครบ) — ใช้ได้ทั้งกับการ์ดบนสนามและการ์ด Set ที่เปิดอยู่ (ใช้ Soul ใต้การ์ด Set)
    const runSoulCond = (c: Card, soul: string[], self: FieldCard | null) => {
      (c.autoSkills ?? []).forEach(sk => {
        if (sk.trigger !== "continuous" || !skillWorks(self, sk)) return;
        sk.effects.forEach(e => {
          if (e.type !== "soulCond") return;
          const n = soulCondCount(soul, e);
          if (n < Math.max(1, Math.floor(e.value) || 1)) return;
          const mult = e.perSoul ? n : 1;
          const srcName2 = sk.grantedBy ? `${sk.grantedBy} (ผ่านโซล)` : c.name;
          const why = `${srcName2} · โซลครบ ${n} ใบ${mult > 1 ? ` (คูณ ${mult})` : ""}`;
          soulCondTargets(p, self, e).forEach(t => {
            noteAura(t, "power", (e.bPower ?? 0) * mult, why); noteAura(t, "critical", (e.bCritical ?? 0) * mult, why); noteAura(t, "defense", (e.bDefense ?? 0) * mult, why);
            t.auraPower = (t.auraPower ?? 0) + (e.bPower ?? 0) * mult;
            t.auraCritical = (t.auraCritical ?? 0) + (e.bCritical ?? 0) * mult;
            t.auraDefense = (t.auraDefense ?? 0) + (e.bDefense ?? 0) * mult;
            const kws: AutoEffect[] = (e.grantKw ?? []).map(k => ({ type: k, value: 1 }));
            if (kws.length > 0) t.grantedSkills = [...(t.grantedSkills ?? []), { trigger: "continuous", effects: kws, grantedBy: srcName2 }];
          });
        });
      });
    };
    fieldCardsOf(p).forEach(fc => {
      const c = cardOfFc(fc);
      if (c) runSoulCond(c, fc.soul, fc);
    });
    p.setZone.forEach((id, i) => {
      const c = getCard(id);
      if (c && hasSetKeyword(c)) runSoulCond(c, setSoulOf(p, i), null);
    });
  });
}

// ---- soulCond: นับการ์ดในโซลของการ์ดใบนี้ที่ตรงเงื่อนไข (คุณสมบัติ/ชื่อ; คั่นหลายค่าด้วย , = ตรงอย่างใดอย่างหนึ่ง; ว่าง = การ์ดใดก็ได้) ----
// เทียบข้อความแบบทนต่อความต่างเล็กน้อย: ไม่สนตัวพิมพ์เล็กใหญ่/ช่องว่างซ้ำ/ช่องว่างพิเศษ/อักขระเต็มความกว้าง (ใช้กับ soulCond)
const normTxt = (t: string) => t.normalize("NFKC").toLowerCase().replace(/[\s\u00a0\u200b]+/g, " ").trim();
// คั่นหลายค่าด้วย , ， 、 ; / | หรือขึ้นบรรทัดใหม่ (ตรงอย่างใดอย่างหนึ่ง)
const splitAlts = (t: string | undefined) => (t ?? "").normalize("NFKC").split(/[,;\/|、\n]+/).map(normTxt).filter(Boolean);
const altHas = (hay: string | undefined, alt: string) => {
  if (!hay) return false;
  const h = normTxt(hay);
  return h.includes(alt) || h.replace(/ /g, "").includes(alt.replace(/ /g, ""));
};
// จำนวนการ์ดในโซลของ fc ที่ตรงเงื่อนไข (ว่าง = นับทุกใบ)
function soulCondCount(soul: string[], e: AutoEffect): number {
  const alts = splitAlts(e.condText);
  if (alts.length === 0) return soul.length; // ไม่กำหนดเงื่อนไข = นับทุกใบ (ไม่ต้องรู้จักการ์ด)
  return soul.filter(id => {
    const sc = getCard(id);
    if (!sc) return false;
    if (alts.length === 0) return true;
    return alts.some(a => (e.condMatch === "name" ? altHas(sc.name, a) : altHas(sc.attribute, a)));
  }).length;
}
// ผู้ได้รับผล: ไม่ระบุ targetText = การ์ดใบนี้เอง; ระบุ = การ์ดอื่นของเราบนสนามที่คุณสมบัติ/ชื่อตรง (รวมใบนี้ถ้าติ๊ก includeSelf)
function soulCondTargets(p: PlayerState, self: FieldCard | null, e: AutoEffect): FieldCard[] {
  const alts = splitAlts(e.targetText);
  if (alts.length === 0) return self ? [self] : []; // การ์ด Set ไม่มีสถานะของตัวเอง จึงต้องระบุผู้ได้รับเป็นการ์ดบนสนาม
  return fieldCardsOf(p).filter(f => {
    if (self && f.uid === self.uid && !e.includeSelf) return false;
    const c = getCard(f.cardId);
    return !!c && alts.some(a => (e.targetMatch === "name" ? altHas(c.name, a) : altHas(c.attribute, a)));
  });
}

// ---- condBuff: เงื่อนไข "ถ้าบนสนามมีการ์ดใบอื่นที่มีคุณสมบัติ/ชื่อ ..." และผู้ได้รับบัฟ ----
const fieldCardsOf = (q: PlayerState): FieldCard[] => [...q.monsters, ...itemsOf(q)];
// การ์ดที่ "นับว่าอยู่บนสนาม" เมื่อตรวจเงื่อนไขชื่อ/คุณสมบัติ: มอนสเตอร์/ไอเทมที่ลงสนาม + การ์ด Set ที่เปิดอยู่ในช่อง Set (ไม่นับ Counter ที่วางคว่ำ)
// uid = uid ของการ์ดบนสนาม (ไว้ข้าม “ตัวเอง”) · การ์ด Set ไม่มี uid
const fieldPresenceOf = (q: PlayerState): { c: Card | undefined; uid: string }[] => [
  ...fieldCardsOf(q).map(f => ({ c: cardOfFc(f), uid: f.uid })),
  ...activeSetCards(q).map(c => ({ c: c as Card | undefined, uid: "" })),
];
const textHas = (hay: string | undefined, needle: string) => !!hay && hay.toLowerCase().includes(needle);

// selfToSoul: การ์ดอื่นบนสนามของเราที่ตรงคุณสมบัติ/ชื่อ (ไม่นับตัวเอง) — ว่าง = การ์ดอื่นใดก็ได้
function selfToSoulCandidates(g: GameState, side: Side, self: FieldCard, e: AutoEffect): FieldCard[] {
  const need = (e.condText ?? "").trim().toLowerCase();
  return fieldCardsOf(g[side]).filter(t => {
    if (t.uid === self.uid) return false;
    if (!need) return true;
    const c = getCard(t.cardId);
    return !!c && (e.condMatch === "name" ? textHas(c.name, need) : textHas(c.attribute, need));
  });
}
// สกิลนี้ใช้ไม่ได้ถ้ามีเอฟเฟกต์ selfToSoul ที่ไม่มีการ์ดเป้าหมายบนสนาม
function selfToSoulBlocked(g: GameState, side: Side, fc: FieldCard, sk: AutoSkill | undefined): boolean {
  return !!sk && sk.effects.some(e => e.type === "selfToSoul" && selfToSoulCandidates(g, side, fc, e).length === 0);
}
// ย้ายการ์ดบนสนามเข้า Soul ของอีกใบ (Soul เดิมของใบที่ย้ายลงสุสาน)
function moveSelfToSoul(g: GameState, side: Side, self: FieldCard, host: FieldCard) {
  const p = g[side];
  p.monsters = p.monsters.filter(m => m.uid !== self.uid);
  if (isItemUid(p, self.uid)) detachItem(p, self.uid);
  if (self.soul.length > 0) p.dropZone.push(...self.soul);
  host.soul.push(self.cardId);
  log(g, `${getCard(self.cardId)?.name ?? "การ์ด"} นำตัวเองเข้า Soul ของ ${cardOfFc(host)?.name ?? "การ์ด"} (รวม Soul ${host.soul.length})`);
  fx(g, { k: "soulIn", side, uid: host.uid, pos: posOf(g, side, host), n: 1 });
  recalcAuras(g);
}

function condBuffMet(g: GameState, side: Side, e: AutoEffect, self: FieldCard | null): boolean {
  if (e.calledDistinct !== undefined && e.calledDistinct > 0) {
    // นับประวัติ: เคยคอลการ์ดที่ตรง คุณสมบัติ/ชื่อ ที่ไม่ซ้ำกันครบกี่ใบในเกมนี้ (ไม่สนว่าตอนนี้ยังอยู่บนสนามไหม)
    const n = new Set((g[side].calledIds ?? []).filter(id => textMatchesCard(getCard(id), e.condMatch, e.condText))).size;
    return n >= e.calledDistinct;
  }
  const need = (e.condText ?? "").trim().toLowerCase();
  if (!need) return true;
  const opp: Side = side === "host" ? "guest" : "host";
  const sides: Side[] = e.condWhere === "opponent" ? [opp] : e.condWhere === "any" ? [side, opp] : [side];
  return sides.some(sd => fieldPresenceOf(g[sd]).some(f => {
    if (self && f.uid === self.uid) return false; // ไม่นับการ์ดใบที่ถือสกิลนี้เอง
    const c = f.c; // การ์ด Set ที่เปิดอยู่ก็นับเป็นการ์ดบนสนาม
    return !!c && (e.condMatch === "name" ? textHas(c.name, need) : textHas(c.attribute, need));
  }));
}

// Size ที่เปลี่ยนให้การ์ดใบนี้ตอนจะลงสนาม (จากสกิลถาวรแบบมีเงื่อนไขที่ให้ตัวเอง และเงื่อนไขครบตอนนี้)
// ---- handBuff: บัฟการ์ดบนมือ (ถ้าการ์ดต้นทางอยู่บนสนาม) ----
function handBuffMatches(card: Card, e: AutoEffect): boolean {
  if (card.type !== "Monster" && card.type !== "Item") return false; // บัฟสถานะมีความหมายกับมอนสเตอร์/ไอเทม
  const need = (e.condText ?? "").trim().toLowerCase();
  if (!need) return true;
  return e.condMatch === "name" ? textHas(card.name, need) : textHas(card.attribute, need);
}
export type HandBuff = { power: number; critical: number; defense: number; size: number; sources: string[] };
// บัฟที่การ์ดใบนี้ (ในมือ) ได้รับจากการ์ดบนสนามของ side — ใช้แสดงในมือ และคิด Size ตอนเช็กลงสนาม
export function handBuffOf(g: GameState, side: Side, card: Card): HandBuff {
  const out: HandBuff = { power: 0, critical: 0, defense: 0, size: 0, sources: [] };
  const p = g[side];
  const scan = (c: Card, self: FieldCard | null) => {
    (c.autoSkills ?? []).forEach(sk => {
      if (sk.trigger !== "continuous" || !skillWorks(self, sk)) return;
      sk.effects.forEach(e => {
        if (e.type !== "handBuff" || !handBuffMatches(card, e)) return;
        const a = condBuffAmounts(e);
        out.power += a.power; out.critical += a.critical; out.defense += a.defense; out.size += a.size;
        const nm = sk.grantedBy ? `${sk.grantedBy} (ผ่านโซล)` : c.name;
        if (!out.sources.includes(nm)) out.sources.push(nm);
      });
    });
  };
  fieldCardsOf(p).forEach(fc => { const c = cardOfFc(fc); if (c) scan(c, fc); });
  activeSetCards(p).forEach(c => scan(c, null));
  return out;
}

function sizeModWhenCalled(g: GameState, side: Side, card: Card): number {
  let mod = 0;
  (card.autoSkills ?? []).forEach(sk => {
    if (sk.trigger !== "continuous") return;
    sk.effects.forEach(e => {
      if (e.type !== "condBuff") return;
      const amt = condBuffAmounts(e);
      const forSelf = !(e.targetName ?? "").trim() || !!e.includeSelf;
      if (amt.size && forSelf && condBuffMet(g, side, e, null)) mod += amt.size;
    });
  });
  return mod;
}

// Call Cost ที่ลดได้ของการ์ดใบนี้ (สกิลถาวร "ลด Call Cost เมื่อมีการ์ดชื่อ ... หรือคุณสมบัติ ... อยู่ในสนาม") — รวมทุกสกิลที่เงื่อนไขครบ
function callCostReduction(g: GameState, side: Side, card: Card): number {
  let n = 0;
  (card.autoSkills ?? []).forEach(sk => {
    if (sk.trigger !== "continuous") return;
    sk.effects.forEach(e => {
      if (e.type !== "callCostReduce") return;
      const names = splitAlts(e.redName);
      const attrs = splitAlts(e.redAttr);
      if (names.length === 0 && attrs.length === 0) return;
      const opp: Side = side === "host" ? "guest" : "host";
      const sides: Side[] = e.condWhere === "opponent" ? [opp] : e.condWhere === "any" ? [side, opp] : [side];
      const met = sides.some(sd => fieldPresenceOf(g[sd]).some(f => {
        const c = f.c; // การ์ด Set นับเป็นการ์ดบนสนาม
        return !!c && (names.some(a => altHas(c.name, a)) || attrs.some(a => altHas(c.attribute, a)));
      }));
      if (met) n += Math.max(0, Math.floor(e.value || 0));
    });
  });
  // ออร่า: การ์ดบนสนามของเรา (ที่ความสามารถยังไม่ถูก Nullify) ที่ลด Call Cost ของการ์ดที่ชื่อ/คุณสมบัติตรงเงื่อนไข
  passiveEffects(g, side, "callCostAura").forEach(({ e }) => {
    const names = splitAlts(e.redName);
    const attrs = splitAlts(e.redAttr);
    if (names.length === 0 && attrs.length === 0) return;
    if (names.some(a => altHas(card.name, a)) || attrs.some(a => altHas(card.attribute, a))) n += Math.max(0, Math.floor(e.value || 0));
  });
  return n;
}
// การ์ดที่ Call Cost ถูกลดแล้ว (ใช้คำนวณ/แสดงค่าใช้จ่ายจริง)
export function effCostCard<T extends Card>(g: GameState, side: Side, card: T): T {
  return withCallCostReduced(card, callCostReduction(g, side, card));
}

// ผู้ได้รับบัฟ: การ์ดของเราที่ชื่อตรงกับ targetName (+ การ์ดใบนี้ถ้าไม่ระบุชื่อ หรือติ๊ก "รวมใบนี้")
function condBuffTargets(g: GameState, side: Side, e: AutoEffect, self: FieldCard | null): FieldCard[] {
  const tn = (e.targetName ?? "").trim().toLowerCase();
  const out: FieldCard[] = [];
  const tSide: Side = e.targetOpp ? other(side) : side; // targetOpp = ฝั่งศัตรู
  if (e.targetAll) return [...g[tSide].monsters]; // มอนสเตอร์ทุกใบของฝั่งนั้น
  const attrs = splitAlts(e.targetAttr);
  if (attrs.length > 0) return g[tSide].monsters.filter(m => { const c = cardOfFc(m); return !!c && attrs.some(a => altHas(c.attribute, a)); }); // ตามคุณสมบัติ
  if (tn) fieldCardsOf(g[side]).forEach(t => { if (textHas(cardOfFc(t)?.name, tn)) out.push(t); });
  if (self && (!tn || e.includeSelf) && !out.includes(self)) out.push(self);
  return out;
}

// ทำงานสกิลของการ์ด Set ที่อยู่ในช่อง Set ตามทริกเกอร์ (ต้นเทิร์น / Final / มอนสเตอร์เราโจมตี / ทำลายศัตรู / ทำดาเมจ)
function fireSet(g: GameState, side: Side, trigger: AutoTrigger, ctx: { fc?: FieldCard; eventCard?: Card; onlyOptional?: boolean } = {}) {
  // ไม่มีการ์ดเป้าหมาย (เช่น ต้นเทิร์น / Final) บัฟที่ตั้งไว้จะใช้กับมอนสเตอร์ทุกตัวของเรา
  [...g[side].setZone].forEach(id => {
    if (g.winner) return;
    const c = getCard(id);
    if (!c || !hasSetKeyword(c)) return;
    const skills = (c.autoSkills ?? []).filter(sk => sk.trigger === trigger);
    if (skills.length > 0) runSkills(g, side, c, skills, { ...ctx, all: !ctx.fc });
  });
}

// วางเวท Set ลงช่อง Set: จ่ายค่าใช้จ่าย, ตรวจจำนวน/ชื่อซ้ำ, ทำผลตอนวาง (onCast/onCall) 1 ครั้ง
// Soul ใต้การ์ด Set: เก็บเป็นอาร์เรย์คู่ขนานกับ setZone (ต้องแก้ทั้งสองคู่กันเสมอ)
export function setSoulOf(p: PlayerState, i: number): string[] { return p.setSoul?.[i] ?? []; }
function normSetSoul(p: PlayerState): string[][] {
  const arr = p.setSoul ?? (p.setSoul = []);
  while (arr.length < p.setZone.length) arr.push([]);
  if (arr.length > p.setZone.length) arr.length = p.setZone.length;
  return arr;
}
// เพิ่มการ์ดเข้าช่อง Set พร้อมที่เก็บ Soul ว่าง
function pushSet(p: PlayerState, cardId: string) { normSetSoul(p); p.setZone.push(cardId); p.setSoul!.push([]); }
// เอาการ์ด Set ออกจากช่อง: Soul ทั้งหมดลงสุสานพร้อมกัน (คืน Soul ที่ลงสุสานไป)
function popSet(p: PlayerState, i: number): string[] {
  const souls = normSetSoul(p).splice(i, 1)[0] ?? [];
  p.setZone.splice(i, 1);
  if (souls.length) p.dropZone.push(...souls);
  return souls;
}

function placeSet(g: GameState, side: Side, handIndex: number): string | null {
  const p = g[side];
  const cardId = p.hand[handIndex];
  const card = cardId ? getCard(cardId) : undefined;
  if (!card) return "ไม่พบการ์ดใบนี้ในมือ";
  if (p.setZone.length >= maxSetOf(g, side))
    return `ช่อง Set เต็มแล้ว (สูงสุด ${maxSetOf(g, side)} ใบ) — ต้องรอให้การ์ด Set เดิมถูกทำลายหรือถูกใช้ไปก่อน`;
  const lim = setLimit(card);
  const same = p.setZone.filter(id => getCard(id)?.name === card.name).length;
  if (same >= lim)
    return `${card.name} Set ได้เพียง ${lim} ใบ (ชื่อเดียวกัน) และใบเดิมยังอยู่ในช่อง Set จึงนำใบใหม่มา Set ทับไม่ได้`;
  const costErr = payCost(g, side, card);
  if (costErr) return `Set ${card.name} ไม่ได้ — ${costErr}`;
  p.hand.splice(handIndex, 1);
  pushSet(p, cardId);
  log(g, `${nameOf(side)} Set ${card.name} ลงช่อง Set (อยู่บนสนามจนกว่าจะถูกทำลาย)`);
  fx(g, { k: "cast", side, cardId, label: "SET!" });
  recalcAuras(g);
  const trig = castTrigger(card);
  if (trig) applyEffects(g, side, card, trig);
  recalcAuras(g);
  return null;
}

// ทำลายการ์ด Set ของ side ที่ตำแหน่ง index: ลงสุสาน ผลต่อเนื่องหยุดทันที
function mDestroySet(g: GameState, side: Side, index: number): boolean {
  const p = g[side];
  const id = p.setZone[index];
  if (id === undefined) return false;
  const lostSoul = popSet(p, index);
  p.dropZone.push(id);
  log(g, `${getCard(id)?.name ?? "การ์ด Set"} ในช่อง Set ถูกทำลาย → ลงสุสาน${lostSoul.length ? ` (Soul ${lostSoul.length} ใบลงสุสานด้วย)` : ""} ผลต่อเนื่องหยุดลง`);
  recalcAuras(g);
  return true;
}

// สกิลที่ทำงาน "ตอนใช้เวท": onCast; ถ้าผู้ออกแบบเลือกทริกเกอร์ "เมื่อลงสนาม/ติดตั้ง" (onCall) ให้การ์ดเวท ก็ถือเป็นผลตอนใช้เช่นกัน
function castTrigger(card: Card): AutoTrigger | null {
  const sk = card.autoSkills ?? [];
  if (sk.some(s => s.trigger === "onCast")) return "onCast";
  if (sk.some(s => s.trigger === "onCall")) return "onCall";
  return null;
}
const isCounterOnly = (card: Card) =>
  !hasSetKeyword(card) && (card.autoSkills ?? []).some(s => s.trigger === "onCounter") && castTrigger(card) === null;

// เงื่อนไขการร่าย Impact (ตั้งในการ์ด): ใน Final Phase ของเรา/คู่แข่ง/ทั้งสองฝั่ง และ Life ศัตรูต้องเหลือไม่เกินที่กำหนด
// คืนข้อความอธิบายถ้าตอนนี้ร่ายไม่ได้ · null = ร่ายได้ (UI ใช้ฟังก์ชันนี้เช็กปุ่มด้วย)
export function impactCastProblem(state: GameState, side: Side, card: Card): string | null {
  const t = card.castTiming ?? "own";
  const opp = other(side);
  if (card.castOppLifeMax !== undefined && card.castOppLifeMax !== null && state[opp].life > card.castOppLifeMax)
    return `${card.name} ร่ายได้เมื่อ Life ของศัตรูเหลือ ${card.castOppLifeMax} หรือต่ำกว่า (ตอนนี้ศัตรูมี Life ${state[opp].life})`;
  const myTurn = state.currentTurn === side;
  if (myTurn) {
    if (t === "opponent") return `${card.name} ร่ายได้เฉพาะ Final Phase ของคู่แข่ง`;
    return guardTurn(state, side, "final");
  }
  if (t === "own") return `${card.name} ร่ายได้เฉพาะ Final Phase ของเรา (ยังไม่ใช่เทิร์นของคุณ)`;
  const bg = baseGuard(state, side, true);
  if (bg) return bg;
  if (state.battle) return "กำลังมีการต่อสู้อยู่ — รอให้จบก่อน";
  if (state.moveWindow) return "กำลังรอเลือก Move — รอให้จบก่อน";
  if (state.phase !== "final") return `${card.name} ร่ายได้เฉพาะตอน Final Phase ของคู่แข่ง`;
  return null;
}
export function castSpell(state: GameState, side: Side, handIndex: number): Result {
  const card0 = getCard(state[side].hand[handIndex]);
  if (card0 && isMonsterImpact(card0)) return { state, ok: false, msg: `${card0.name} เป็นมอนสเตอร์ไม้ตาย — ใช้ Impact Call ลงช่องมอนสเตอร์ใน Final Phase แทนการร่าย` };
  const err = card0?.type === "Impact" ? impactCastProblem(state, side, card0) : guardTurn(state, side, "main");
  if (err) return { state, ok: false, msg: err };

  // เวท Counter ล้วน: ห้ามแค่ทิ้งลงสุสานเฉย ๆ — ใช้ผลทันทีถ้าทำได้ ไม่งั้นแจ้งและไม่เสียการ์ด
  if (card0 && isCounterOnly(card0)) {
    const opt: CounterOption = { zone: "hand", index: handIndex };
    if (cardLimitReached(state, side, card0)) return { state, ok: false, msg: cardLimitMsg(card0) };
    if (freeCounterOptions(state, side).some(o => sameOption(o, opt))) return useCounterAnytime(state, side, opt);
    return {
      state, ok: false,
      msg: `${card0.name} เป็นการ์ด Counter — ใช้ตอนศัตรูโจมตี/ร่ายเวท หรือกด Set (วางคว่ำ) ไว้ก่อน (ตอนนี้ใช้ทันทีไม่ได้ เช่น เกจ/Life ไม่พอ หรือผลมีความหมายเฉพาะตอนศัตรูโจมตี/ร่ายเวท)`,
    };
  }

  const g = structuredClone(state);
  const p = g[side];
  const cardId = p.hand[handIndex];
  const card = cardId ? getCard(cardId) : undefined;
  if (!card) return { state, ok: false, msg: "ไม่พบการ์ดใบนี้ในมือ" };
  if (card.type !== "Spell" && card.type !== "Impact") return { state, ok: false, msg: `${card.name} ไม่ใช่เวทมนตร์/Impact` };

  // เวทที่มีคีย์เวิร์ด Set: วางลงช่อง Set (ไม่ลงสุสาน) คงผลต่อเนื่อง — ตรวจก่อนทุกอย่าง แม้การ์ดจะมีสกิล Counter ด้วย
  if (card.type === "Spell" && hasSetKeyword(card)) {
    const e2 = placeSet(g, side, handIndex);
    if (e2) return { state, ok: false, msg: e2 };
    return { state: g, ok: true, msg: `Set ${card.name}` };
  }

  if (cardLimitReached(g, side, card)) return { state, ok: false, msg: cardLimitMsg(card) };
  const costErr = payCost(g, side, card);
  if (costErr) return { state, ok: false, msg: `ร่าย ${card.name} ไม่ได้ — ${costErr}` };
  noteCardUse(g, side, card);

  p.hand.splice(handIndex, 1);
  p.dropZone.push(cardId);
  log(g, `${card.name} ถูกร่าย!`);
  fx(g, { k: "cast", side, cardId, label: card.type === "Impact" ? "IMPACT!" : "SPELL!" });
  // เปิดจังหวะ Counter ให้ฝั่งตรงข้ามก่อนเวทมีผล (ถ้ามี Counter ที่ใช้กับเวทได้)
  g.spellWindow = { casterSide: side, cardId, negated: false };
  if (g.rules.enableCounter && counterOptions(g, other(side)).length > 0) {
    log(g, `รอ ${nameOf(other(side))} เลือกว่าจะใช้ Counter กับ ${card.name} หรือไม่...`);
    return { state: g, ok: true, msg: "รอ Counter" };
  }
  resolveSpell(g);
  return { state: g, ok: true, msg: `ร่าย ${card.name} สำเร็จ` };
}

// จำนวนช่องไอเทมสูงสุด: 1 + ช่องเพิ่มจากความสามารถถาวร "extraItemSlot" ของการ์ดบนสนาม (ที่ยังไม่ถูก Nullify)
export function itemSlotLimit(g: GameState, side: Side): number {
  let n = 1;
  passiveEffects(g, side, "extraItemSlot").forEach(({ e }) => { n += Math.max(0, Math.floor(e.value || 0)); }); // รวมการ์ด Set ที่เปิดหน้าอยู่ด้วย
  return n;
}

// วางไอเทมที่สร้างใหม่ลงสนาม
//  replace = ติดตั้งปกติ/Transform: ถ้ายังมีช่องว่าง (จำนวนไอเทม < ช่องสูงสุด) เพิ่มเข้าไป ไม่งั้นไอเทมหลักเดิมถูกแทนที่ลงสุสาน
//  extra   = จากความสามารถ (equipItemFromZone): เพิ่มเสมอ ไม่ทับของเดิม (เกินจำนวนช่องก็ได้)
function placeItem(g: GameState, side: Side, fc: FieldCard, mode: "replace" | "extra") {
  const p = g[side];
  const room = itemsOf(p).length < itemSlotLimit(g, side);
  if (mode === "replace" && !room && p.item) {
    const old = p.item;
    p.dropZone.push(old.cardId, ...old.soul);
    log(g, `${cardOfFc(old)?.name ?? "ไอเทมเดิม"} ถูกแทนที่และลงสุสาน`);
    p.item = fc;
    return;
  }
  if (!p.item) p.item = fc;
  else p.extraItems = [...(p.extraItems ?? []), fc];
}

// ติดตั้งไอเทมลงสนามหลังจ่ายค่าใช้จ่ายและเอาการ์ดออกจากโซนเดิมแล้ว: Soul จากการ์ดเงื่อนไข, Buddy Call, เอฟเฟกต์ "เมื่อลงสนาม"
function equipCardToField(g: GameState, side: Side, cardId: string, card: Card, mode: "replace" | "extra"): FieldCard {
  const p = g[side];
  const reqNames = (card.callRequires ?? []).map(n => n.trim()).filter(Boolean);
  const absorbUids = reqNames.length > 0 ? matchCallRequires(p, reqNames).uids : [];
  const absorbedNames = absorbUids.length > 0 ? takeCallRequires(p, absorbUids) : [];
  const fc = newFieldCard(cardId, 0);
  placeItem(g, side, fc, mode);
  if (absorbedNames.length > 0) {
    fc.soul.push(...absorbedNames);
    log(g, `${card.name} นำ ${absorbedNames.map(id => getCard(id)?.name ?? "การ์ด").join(", ")} จากสนามเข้า Soul`);
  }
  log(g, `${card.name} ถูกติดตั้ง!`);
  // ไอเทมก็เป็น Buddy ได้: ติดตั้งไอเทมที่เป็น Buddy = Buddy Call (ได้ Buddy Gift ตัวละ 1 ครั้งต่อเกม)
  const myBuddies = deckBuddies(p);
  const calledBuddies = p.buddiesCalled ?? (p.buddyCalledThisGame && p.buddyId ? [p.buddyId] : []);
  const isBuddyCall = myBuddies.includes(cardId) && !calledBuddies.includes(cardId);
  if (isBuddyCall) {
    p.buddiesCalled = [...calledBuddies, cardId];
    p.buddyCalledThisGame = myBuddies.every(b => p.buddiesCalled!.includes(b));
    log(g, `Buddy Call "${card.name}"! ได้รับ Buddy Gift`);
    { const bl = g.rules.buddyCallLife + ruleBonus(g, side, "buddyGiftUp"); if (bl > 0) mLife(g, side, bl); }
  }
  applyEffects(g, side, card, "onCall", { fc });
  if (isBuddyCall) applyEffects(g, side, card, "onBuddyCall", { fc });
  recalcAuras(g);
  return fc;
}

export function equipItem(state: GameState, side: Side, handIndex: number): Result {
  const err = guardTurn(state, side, "main");
  if (err) return { state, ok: false, msg: err };
  const g = structuredClone(state);
  const p = g[side];
  const cardId = p.hand[handIndex];
  const card = cardId ? getCard(cardId) : undefined;
  if (!card) return { state, ok: false, msg: "ไม่พบการ์ดใบนี้ในมือ" };
  if (card.type !== "Item") return { state, ok: false, msg: `${card.name} ไม่ใช่ไอเทม` };

  const reqNames = (card.callRequires ?? []).map(n => n.trim()).filter(Boolean);
  if (reqNames.length > 0) {
    const m = matchCallRequires(p, reqNames);
    if (m.missing.length > 0) return { state, ok: false, msg: `ติดตั้ง ${card.name} ไม่ได้ — ต้องมีการ์ดเหล่านี้บนสนามก่อน: ${m.missing.map(n => `“${n}”`).join(", ")}` };
  }

  const costErr = payCost(g, side, card);
  if (costErr) return { state, ok: false, msg: `ติดตั้ง ${card.name} ไม่ได้ — ${costErr}` };

  p.hand.splice(handIndex, 1);
  equipCardToField(g, side, cardId, card, "replace");
  return { state: g, ok: true, msg: `ติดตั้ง ${card.name}` };
}

// Transform: มอนสเตอร์ (จากมือหรือบนสนาม) จ่าย Transform Cost แล้วกลายเป็นไอเทมของเรา
// ไอเทมเดิม (ถ้ามี) ถูกส่งลงสุสาน · ถ้าแปลงจากสนาม Soul และสถานะ (Rest / จำนวนครั้งที่โจมตีแล้ว) ติดไปด้วย
export type TransformSource = { zone: "hand"; index: number } | { zone: "field"; uid: string };
export function transformCard(state: GameState, side: Side, src: TransformSource): Result {
  const err = guardTurn(state, side, "main");
  if (err) return { state, ok: false, msg: err };
  const g = structuredClone(state);
  const p = g[side];

  let cardId: string | undefined;
  let old: FieldCard | undefined;
  if (src.zone === "hand") {
    cardId = p.hand[src.index];
  } else {
    old = p.monsters.find(m => m.uid === src.uid);
    cardId = old?.cardId;
  }
  const card = cardId ? getCard(cardId) : undefined;
  if (!card || !cardId) return { state, ok: false, msg: src.zone === "hand" ? "ไม่พบการ์ดใบนี้ในมือ" : "ไม่พบมอนสเตอร์ใบนี้บนสนาม" };
  if (!canTransform(card)) return { state, ok: false, msg: `${card.name} ไม่มีความสามารถ Transform` };
  if (old?.nullified) return { state, ok: false, msg: `${card.name} ถูก Nullify อยู่ Transform ไม่ได้` };

  const c = transformCostAmounts(card);
  if (p.gaugePile.length < c.gauge) return { state, ok: false, msg: `Transform ไม่ได้ — เกจไม่พอ: ต้องจ่ายเกจ ${c.gauge} แต่มีเกจ ${p.gaugePile.length}` };
  if (c.life > 0 && p.life <= c.life) return { state, ok: false, msg: `Transform ไม่ได้ — Life ไม่พอ: ต้องจ่าย Life ${c.life} แต่มี Life ${p.life} (หลังจ่ายต้องเหลืออย่างน้อย 1)` };
  if (c.gauge > 0) mPayGauge(g, side, c.gauge);
  if (c.life > 0) p.life -= c.life;

  const item = newFieldCard(cardId, 0);
  if (src.zone === "hand") {
    p.hand.splice(src.index, 1);
  } else if (old) {
    p.monsters = p.monsters.filter(m => m.uid !== old!.uid);
    item.soul = old.soul;
    item.crossnized = old.crossnized;
    item.state = old.state;
    item.attacks = old.attacks;
  }
  placeItem(g, side, item, "replace"); // มีช่องไอเทมว่างก็เพิ่มเข้าไป ไม่งั้นแทนที่ไอเทมหลักเดิม
  log(g, `🔄 ${nameOf(side)} Transform ${card.name} → กลายเป็นไอเทม! (จ่าย ${[c.gauge > 0 ? `เกจ ${c.gauge}` : "", c.life > 0 ? `Life ${c.life}` : ""].filter(Boolean).join(" + ") || "0"})`);
  fx(g, { k: "cast", side, cardId, label: "TRANSFORM!" });
  recalcAuras(g);
  // เอฟเฟกต์ "เมื่อ Transform เสร็จ" ทำงานหลังกลายเป็นไอเทมแล้ว (เอฟเฟกต์ที่กระทำกับตัวเองจะกระทำกับไอเทมนี้)
  applyEffects(g, side, card, "onTransform", { fc: item });
  fireSet(g, side, "onTransform", { fc: item });
  recalcAuras(g);
  return { state: g, ok: true, msg: `Transform ${card.name}` };
}

// Move: ตอนเริ่ม Attack Phase ของผู้เล่นแต่ละฝ่าย (ก่อนมีการโจมตี) ย้ายมอนสเตอร์ที่มี [Move] ไป "ช่องที่ว่าง" ได้ 1 ครั้งต่อเทิร์น
function moveWindowOpen(state: GameState): boolean {
  const phaseName = state.rules.useAttackPhase ? "attack" : "main";
  return state.phase === phaseName && state.attacksThisTurn === 0 && !state.battle;
}

export function movableMonsters(state: GameState, side: Side): FieldCard[] {
  const p = state[side];
  const hasFree = [0, 1, 2].some(pos => !p.monsters.some(m => m.position === pos));
  if (!hasFree) return [];
  return p.monsters.filter(m => {
    const c = cardOfFc(m);
    return !!c && hasKeywordActive(m, c, "move") && m.movedTurn !== state.turn;
  });
}

export function moveMonster(state: GameState, side: Side, monsterUid: string, position: number): Result {
  if (state.winner) return { state, ok: false, msg: "เกมจบแล้ว" };
  if (!mulliganDone(state)) return { state, ok: false, msg: "ต้องรอให้ทั้งสองฝั่งเลือก Mulligan ให้เสร็จก่อน" };
  if (state.battle || state.spellWindow || state.pendingLook || state.pendingSoul || state.pendingTarget || state.pendingFreeCall || state.pendingZoneCall) return { state, ok: false, msg: "กำลังรอการตัดสินใจ (Counter / เลือกการ์ด) ก่อน" };
  if (!moveWindowOpen(state))
    return { state, ok: false, msg: `Move ใช้ได้ตอนเริ่ม ${state.rules.useAttackPhase ? "Attack Phase" : "Main Phase"} ก่อนมีการโจมตีเท่านั้น (ของทั้งสองฝั่ง)` };
  if (state.currentTurn !== side && state.moveWindow !== side)
    return { state, ok: false, msg: "ตอนนี้ยังไม่ใช่ช่วงที่คุณย้ายได้" };
  const g = structuredClone(state);
  const p = g[side];
  const m = p.monsters.find(x => x.uid === monsterUid);
  const card = m ? cardOfFc(m) : undefined;
  if (!m || !card) return { state, ok: false, msg: "ไม่พบมอนสเตอร์" };
  if (!hasKeyword(card, "move")) return { state, ok: false, msg: `${card.name} ไม่มีความสามารถ Move` };
  if (!hasKeywordActive(m, card, "move")) return { state, ok: false, msg: `${card.name} ถูก Nullify จึงใช้ Move ไม่ได้` };
  if (m.movedTurn === g.turn) return { state, ok: false, msg: `${card.name} ใช้ Move ไปแล้วในเทิร์นนี้` };
  if (m.position === position) return { state, ok: false, msg: "มอนสเตอร์อยู่ช่องนั้นอยู่แล้ว" };
  if (p.monsters.some(x => x.position === position))
    return { state, ok: false, msg: `Move ย้ายได้เฉพาะไปยัง "ช่องมอนสเตอร์ที่ว่าง" แต่ช่อง${POSITION_NAMES[position]}มีมอนสเตอร์อยู่` };
  m.position = position;
  m.movedTurn = g.turn;
  log(g, `${card.name} Move ไปช่อง${POSITION_NAMES[position]}`);
  return { state: g, ok: true, msg: "Move" };
}

// ฝั่งป้องกันเลือกจบช่วง Move (ไม่ย้ายต่อ) เพื่อให้ฝั่งโจมตีเริ่มโจมตีได้
export function closeMoveWindow(state: GameState, side: Side): Result {
  if (state.moveWindow !== side) return { state, ok: false, msg: "ไม่มีช่วง Move ให้ปิด" };
  const g = structuredClone(state);
  g.moveWindow = null;
  log(g, `${nameOf(side)} จบช่วง Move`);
  return { state: g, ok: true, msg: "จบช่วง Move" };
}

// Set: วางการ์ด Counter Act คว่ำไว้ในช่อง Set (จ่ายค่าใช้จ่ายตอน Set) แล้วใช้ตอนศัตรูโจมตีได้
export function setCard(state: GameState, side: Side, handIndex: number): Result {
  // Set ได้ทุกเฟสหลัก (Main / Attack / Final) ของเทิร์นตัวเอง
  const err = guardTurn(state, side, "main", true);
  if (err) return { state, ok: false, msg: err };
  const g = structuredClone(state);
  const p = g[side];
  const cardId = p.hand[handIndex];
  const card = cardId ? getCard(cardId) : undefined;
  if (!card) return { state, ok: false, msg: "ไม่พบการ์ดใบนี้ในมือ" };
  if (card.type === "Spell" && hasSetKeyword(card)) {
    const e2 = placeSet(g, side, handIndex);
    if (e2) return { state, ok: false, msg: e2 };
    return { state: g, ok: true, msg: `Set ${card.name}` };
  }
  if (callSelfEffect(card)) return { state, ok: false, msg: `${card.name} มี Counter “คอลการ์ดใบนี้จากมือ” — ใช้ได้จากมือเท่านั้น Set คว่ำไม่ได้` };
  if (!card.autoSkills?.some(s => s.trigger === "onCounter"))
    return { state, ok: false, msg: `${card.name} ไม่มีสกิล Counter หรือคีย์เวิร์ด Set จึง Set ไม่ได้` };
  if (p.setZone.length >= maxSetOf(g, side))
    return { state, ok: false, msg: `ช่อง Set เต็มแล้ว (สูงสุด ${maxSetOf(g, side)} ใบ)` };
  const costErr = payCost(g, side, card);
  if (costErr) return { state, ok: false, msg: `Set ${card.name} ไม่ได้ — ${costErr}` };
  p.hand.splice(handIndex, 1);
  pushSet(p, cardId);
  log(g, `${nameOf(side)} Set การ์ด 1 ใบ (คว่ำ)`);
  return { state: g, ok: true, msg: `Set ${card.name}` };
}

/* ------------------------------------------------------------------ */
/* Battle                                                              */
/* ------------------------------------------------------------------ */
// ผู้โจมตี (หรือกลุ่ม Link) มีความสามารถ "โจมตีทุกใบในสนามและผู้เล่น" ที่ทำงานอยู่ไหม (requireLink = ต้องเป็น Link Attack ถึงจะทำงาน)
// ความเสียหายที่ side ได้รับต่อครั้งถูกลดลงเท่าไรจากความสามารถถาวร "damageShield" ของการ์ดบนสนาม (ที่ยังไม่ถูก Nullify) — รวมทุกใบ
// ใช้กับดาเมจใส่ผู้เล่น: การโจมตี, Penetrate, ดาเมจตรงจากเวท/ความสามารถ — ไม่ใช้กับการจ่าย Life เป็นค่าใช้จ่ายของตัวเอง
// เพดานความเสียหายต่อครั้งจากความสามารถถาวร "damageCap" ของการ์ดบนสนามของ side (ที่ยังไม่ถูก Nullify) — หลายใบใช้ค่าต่ำสุด; null = ไม่มีเพดาน
export function damageCapOf(g: GameState, side: Side): number | null {
  let cap: number | null = null;
  passiveEffects(g, side, "damageCap").forEach(({ e }) => { const v = Math.max(0, Math.floor(e.value || 0)); cap = cap === null ? v : Math.min(cap, v); });
  return cap;
}
export function capDamage(g: GameState, side: Side, n: number): number {
  const cap = damageCapOf(g, side);
  return cap === null ? n : Math.min(n, cap);
}
export function damageCutOf(g: GameState, side: Side): number {
  let n = 0;
  passiveEffects(g, side, "damageShield").forEach(({ e }) => { n += Math.max(0, Math.floor(e.value || 0)); }); // รวมการ์ด Set ที่เปิดหน้าอยู่ด้วย
  return n;
}
export function attackSweeps(state: GameState, side: Side, uids: string[]): boolean {
  const me = state[side];
  const group = [...new Set(uids)];
  return group.some(u => {
    const fc = findFc(me, u);
    const c = fc ? cardOfFc(fc) : undefined;
    if (!fc || !c) return false;
    return [...(c.autoSkills ?? []), ...(fc.grantedSkills ?? []), ...(fc.tempGrantedSkills ?? [])].some(sk =>
      sk.trigger === "continuous" && skillWorks(fc, sk) &&
      sk.effects.some(e => e.type === "sweepAttack" && (!e.requireLink || group.length > 1)));
  });
}
export function legalTargets(state: GameState, side: Side, attackerUid: string, linkUids: string[] = []): AttackTarget[] {
  const me = state[side];
  const foe = state[other(side)];
  const uids = [...new Set([attackerUid, ...linkUids])];
  const ignore = uids.some(u => {
    const fc = findFc(me, u);
    const c = fc ? cardOfFc(fc) : undefined;
    return !!c && hasKeyword(c, "ignoreCenter");
  });
  const targets: AttackTarget[] = foe.monsters.map(m => ({ kind: "monster", position: m.position }));
  const centerBlocked = foe.monsters.some(m => m.position === 1);
  if (!centerBlocked || ignore || attackSweeps(state, side, uids)) targets.push({ kind: "fighter" }); // โจมตีทั้งสนาม: ไม่ต้องทำลายช่องกลางก่อน
  return targets;
}

// ประกาศโจมตี (ใส่ linkUids เพื่อ Link Attack): ผู้โจมตีทุกตัวจะ Rest ทันที
export function declareAttack(
  state: GameState, side: Side, attackerUid: string, target?: AttackTarget, linkUids: string[] = [], opts?: { anyFinal?: boolean }
): Result {
  // มอนสเตอร์ไม้ตายโจมตีได้ทั้งใน Attack Phase และ Final Phase (ใน Final Phase โจมตีได้เฉพาะมอนสเตอร์ไม้ตาย)
  const atkUids = [...new Set([attackerUid, ...linkUids])];
  const allImpact = atkUids.every(u => { const f = findFc(state[side], u); return !!f && !isItemUid(state[side], f.uid) && isMonsterImpact(cardOfFc(f)); });
  // Sandbox (opts.anyFinal): มอนสเตอร์ธรรมดา/ไอเทมก็โจมตีใน Final Phase ได้
  const err = state.phase === "final" && (allImpact || opts?.anyFinal) ? guardTurn(state, side, "final")
    : state.phase === "final" && !baseGuard(state, side) && !state.battle && !state.moveWindow ? "Final Phase มีเฉพาะมอนสเตอร์ไม้ตายเท่านั้นที่โจมตีได้"
    : guardTurn(state, side, "attack");
  if (err) return { state, ok: false, msg: err };
  const lim = state.rules.firstTurnAttacks;
  if (state.turn === 1 && lim > 0 && state.attacksThisTurn >= lim)
    return { state, ok: false, msg: `ผู้เล่นคนแรกโจมตีได้ ${lim} ครั้งในเทิร์นแรกเท่านั้น (Link Attack นับเป็น 1 ครั้ง)` };

  const g = structuredClone(state);
  const me = g[side];
  const oppSide = other(side);
  const foe = g[oppSide];

  const uids = [...new Set([attackerUid, ...linkUids])];
  const fcs: FieldCard[] = [];
  for (const u of uids) {
    const fc = findFc(me, u);
    if (!fc) return { state, ok: false, msg: "ไม่พบผู้โจมตี" };
    const c = cardOfFc(fc);
    if (!c) return { state, ok: false, msg: "ไม่พบข้อมูลการ์ด" };
    if (fc.state !== "stand") return { state, ok: false, msg: `${c.name} อยู่ในสถานะ Rest โจมตีไม่ได้` };
    fcs.push(fc);
  }
  const lead = fcs[0];
  const leadCard = cardOfFc(lead)!;

  const legal = legalTargets(state, side, attackerUid, uids);
  const chosen: AttackTarget = target ??
    (foe.monsters.some(m => m.position === 1) ? { kind: "monster", position: 1 } : { kind: "fighter" });
  const isLegal = legal.some(t =>
    t.kind === chosen.kind && (t.kind === "fighter" || (chosen.kind === "monster" && t.position === chosen.position))
  );
  if (!isLegal) {
    return { state, ok: false, msg: chosen.kind === "fighter"
      ? "ตีผู้เล่นไม่ได้ เพราะศัตรูยังมีมอนสเตอร์ช่องกลาง (ต้องทำลายช่องกลางก่อน)" : "ไม่มีมอนสเตอร์ในช่องที่เลือก" };
  }

  // ผู้โจมตีทุกตัว Rest ตอนประกาศโจมตี (กลับมา Stand ตอนจบการต่อสู้ ถ้ายังโจมตีได้อีก)
  fcs.forEach(fc => { fc.attacks++; fc.state = "rest"; });
  g.attacksThisTurn++;
  const sweep = attackSweeps(g, side, uids);
  const label = sweep ? "มอนสเตอร์ทุกใบในสนามและผู้เล่น" : chosen.kind === "fighter" ? "ผู้เล่น" : `มอนสเตอร์ช่อง${POSITION_NAMES[chosen.position]}`;
  const names = fcs.map(f => cardOfFc(f)!.name).join(" + ");
  log(g, `${fcs.length > 1 ? "⚔ Link Attack! " : "⚔ "}${names} โจมตี${label}!`);
  // เอฟเฟกต์ "เมื่อโจมตี" ของผู้โจมตีจะทำงานหลังจังหวะ Counter (ใน resolveBattle) เพื่อให้ฝั่งป้องกันมีโอกาสใช้ Counter ก่อน
  void leadCard;

  g.battle = { attackerSide: side, attackerUid: lead.uid, linkUids: uids, target: chosen, negated: false, ...(sweep ? { sweep: true } : {}) };
  fx(g, { k: "attack", side, uids, units: fcs.map(f => ({ uid: f.uid, cardId: f.cardId, pos: posOf(g, side, f) })), target: chosen });

  if (g.rules.enableCounter && counterOptions(g, oppSide).length > 0) {
    log(g, `รอ ${nameOf(oppSide)} เลือกว่าจะใช้ Counter Act หรือไม่...`);
    return { state: g, ok: true, msg: "รอ Counter" };
  }
  resolveBattle(g);
  return { state: g, ok: true, msg: "โจมตีแล้ว" };
}

export function attack(state: GameState, side: Side, attackerUid: string, target?: AttackTarget): Result {
  return declareAttack(state, side, attackerUid, target);
}

// จังหวะ Counter ปัจจุบัน: ตอนศัตรูโจมตี หรือ ตอนศัตรูร่ายเวท
function counterTiming(state: GameState): CounterTiming | null {
  if (state.battle) return "attack";
  if (state.spellWindow) return "cast";
  return null;
}
const timingOk = (sk: AutoSkill, timing: CounterTiming) => {
  const t = sk.timing ?? "attack";
  return t === "any" || t === timing;
};
// timing = null → ใช้นอกจังหวะโจมตี/ร่ายเวท (ใช้ได้ทุกเวลา) ไม่กรองตามจังหวะ
const counterSkills = (card: Card, trig: AutoTrigger, timing: CounterTiming | null, only?: number) =>
  (card.autoSkills ?? []).filter((sk, i) => (only === undefined || i === only) && sk.trigger === trig && (timing === null || timingOk(sk, timing)));
// ดัชนีสกิล Counter Act บนสนามที่ใช้ได้ตอนนี้ (anytime = ใช้ได้ทุกเวลา ไม่ผูกกับจังหวะ)
function actSkillIdxs(card: Card, timing: CounterTiming | null, anytime: boolean): number[] {
  const out: number[] = [];
  (card.autoSkills ?? []).forEach((sk, i) => {
    if (sk.trigger !== "onCounterAct") return;
    if (anytime ? !sk.effects.some(e => e.type !== "nullifyProofSelf" && !WINDOW_ONLY_EFFECTS.has(e.type)) : !(timing === null || timingOk(sk, timing))) return;
    out.push(i);
  });
  return out;
}
// ---- จำกัดการใช้การ์ดต่อเทิร์น (ตามชื่อการ์ด นับรวมทุกใบชื่อเดียวกัน): ร่ายเวท / ใช้ Counter จากมือหรือการ์ด Set ----
const cardLimit = (c: Card) => (c.limitPerTurn && c.limitPerTurn > 0 ? Math.floor(c.limitPerTurn) : Infinity);
const cardUsesNow = (g: GameState, side: Side, name: string) => (g[side].cardUsesTurn === g.turn ? (g[side].cardUses?.[name] ?? 0) : 0);
const cardLimitReached = (g: GameState, side: Side, c: Card) => cardUsesNow(g, side, c.name) >= cardLimit(c);
const cardLimitMsg = (c: Card) => `${c.name} ใช้ได้ ${cardLimit(c)} ครั้งต่อเทิร์น (ใช้ครบแล้วในเทิร์นนี้)`;
function noteCardUse(g: GameState, side: Side, c: Card) {
  if (!Number.isFinite(cardLimit(c))) return;
  const p = g[side];
  if (p.cardUsesTurn !== g.turn) { p.cardUses = {}; p.cardUsesTurn = g.turn; }
  p.cardUses![c.name] = (p.cardUses![c.name] ?? 0) + 1;
}

// จำนวนครั้งต่อเทิร์นที่ใช้ Counter Act ได้ (ค่าเริ่มต้น 1, 0 = ไม่จำกัด)
const maxUses = (sk: AutoSkill | undefined) => { const m = sk?.maxPerTurn; return m === undefined ? 1 : m <= 0 ? Infinity : Math.floor(m); };
const actUses = (fc: FieldCard, turn: number, idx: number) => (fc.counterUsedTurn === turn ? (fc.counterUsedSkills ?? []).filter(i => i === idx).length : 0);
// true = ใช้ครบจำนวนครั้งของเทิร์นนี้แล้ว (ใช้ไม่ได้อีก)
const actUsed = (fc: FieldCard, turn: number, idx: number) => actUses(fc, turn, idx) >= maxUses(cardOfFc(fc)?.autoSkills?.[idx]);

function skillNeedsSoul(card: Card, timing: CounterTiming | null, only?: number, trig: AutoTrigger = "onCounterAct"): number {
  let need = 0;
  counterSkills(card, trig, timing, only).forEach(s => {
    let n = 0;
    s.effects.forEach(e => { if (e.type === "removeSoul") n += Math.floor(e.value); });
    need = Math.max(need, n);
  });
  return need;
}

// ---- ค่าใช้จ่ายเพิ่มเติมที่กำหนดในสกิล Counter (เกจ / Life) ----
interface ExtraCost { gauge: number; life: number; deck: number; hand: number; rest: boolean }
function extraCostOf(card: Card, trig: AutoTrigger, timing: CounterTiming | null, only?: number): ExtraCost {
  const out: ExtraCost = { gauge: 0, life: 0, deck: 0, hand: 0, rest: false };
  counterSkills(card, trig, timing, only).forEach(s => {
    if (s.cost?.restSelf) out.rest = true;
    out.gauge += Math.max(0, Math.floor(s.cost?.gauge ?? 0));
    out.life += Math.max(0, Math.floor(s.cost?.life ?? 0));
    out.deck += Math.max(0, Math.floor(s.cost?.deckToDrop ?? 0));
    out.hand += Math.max(0, Math.floor(s.cost?.handToDrop ?? 0));
  });
  return out;
}
const optSkill = (opt: CounterOption) => (opt.zone === "field" ? opt.skill : undefined);
const trigOfOpt = (opt: CounterOption): AutoTrigger => (opt.zone === "hand" || opt.zone === "set" ? "onCounter" : "onCounterAct");
// จำนวนการ์ดในมือที่ต้องเลือกทิ้งเป็นค่าใช้จ่าย (UI ใช้เพื่อเปิดหน้าเลือกการ์ด)
export function counterHandCost(card: Card, opt: CounterOption, timing: CounterTiming | null = null): number {
  return extraCostOf(card, trigOfOpt(opt), timing, optSkill(opt)).hand;
}
// withCall = รวม Call Cost ของการ์ดในมือเข้าไปด้วย (ใช้กับ Counter จากมือ — การ์ดที่ใช้เองไม่นับเป็นการ์ดที่ทิ้งได้)
function canAffordExtra(p: PlayerState, card: Card, trig: AutoTrigger, timing: CounterTiming | null, withCall: boolean, only?: number): boolean {
  const ex = extraCostOf(card, trig, timing, only);
  const cc = withCall && !callSelfFree(card) ? callCostAmounts(card) : { gauge: 0, life: 0 };
  const gaugeNeed = ex.gauge + cc.gauge;
  const lifeNeed = ex.life + cc.life;
  if (p.gaugePile.length < gaugeNeed) return false;
  if (lifeNeed > 0 && p.life <= lifeNeed) return false; // ต้องเหลือ Life อย่างน้อย 1
  if (p.deck.length < ex.deck) return false;
  if (p.hand.length - (withCall ? 1 : 0) < ex.hand) return false;
  return true;
}
// ค่าใช้จ่าย “Rest การ์ดนี้” (Act / Counter 【Act】 บนสนาม): ต้องเป็น Stand อยู่ถึงจะจ่ายได้
function canRestSelf(fc: FieldCard, card: Card, trig: AutoTrigger, timing: CounterTiming | null, only?: number): boolean {
  return !extraCostOf(card, trig, timing, only).rest || fc.state === "stand";
}
function payRestSelf(g: GameState, fc: FieldCard, card: Card, trig: AutoTrigger, timing: CounterTiming | null, only?: number) {
  if (!extraCostOf(card, trig, timing, only).rest) return;
  fc.state = "rest";
  log(g, `${card.name} Rest ตัวเองเป็นค่าใช้จ่าย`);
}
// Counter "คอลการ์ดใบนี้จากมือ" ที่ตั้งเป็นไม่จ่าย Call Cost
const callSelfFree = (card: Card) => { const e = callSelfEffect(card); return !!e && !e.payCallCost; };
// รายการ "คอลจาก Soul" ที่ใช้ได้ตอนนี้ของ side (การ์ดยังอยู่ในมือ/สุสานตามที่บันทึก และอยู่ในเทิร์นเดียวกัน)
export type SoulCallOffer = { index: number; cardId: string; from: "hand" | "drop"; pay: boolean };
export function soulCallOffers(state: GameState, side: Side): SoulCallOffer[] {
  const p = state[side];
  const out: SoulCallOffer[] = [];
  (p.soulCallOffers ?? []).forEach((o, index) => {
    if (o.turn !== state.turn) return;
    const c = getCard(o.cardId);
    const eff = callSelfEffect(c, "onLeaveSoul");
    if (!c || !eff) return;
    if (!(o.from === "hand" ? p.hand : p.dropZone).includes(o.cardId)) return;
    if (callSelfSlots(state, side, c).length === 0) return;
    out.push({ index, cardId: o.cardId, from: o.from, pay: !!eff.payCallCost });
  });
  return out;
}
// ใช้ความสามารถ "เมื่อการ์ดนี้ออกจาก Soul → คอลลงช่องที่เลือก" (จ่าย Call Cost เฉพาะเมื่อสกิลตั้งไว้)
export function useSoulCall(state: GameState, side: Side, offerIndex: number, position: number): Result {
  if (state.winner) return { state, ok: false, msg: "เกมจบแล้ว" };
  if (state.battle || state.spellWindow || state.pendingLook || state.pendingSoul || state.pendingTarget || state.pendingFreeCall || state.pendingZoneCall || state.moveWindow)
    return { state, ok: false, msg: "กำลังรอการตัดสินใจอื่นอยู่ — ทำให้เสร็จก่อนแล้วค่อยคอล (ตัวเลือกยังอยู่ตลอดเทิร์นนี้)" };
  const offer = soulCallOffers(state, side).find(o => o.index === offerIndex);
  if (!offer) return { state, ok: false, msg: "ความสามารถนี้ใช้ไม่ได้แล้ว (หมดเทิร์น การ์ดย้ายที่ หรือไม่มีช่องว่าง)" };
  if (![0, 1, 2].includes(position)) return { state, ok: false, msg: "เลือกช่องที่จะลงมอนสเตอร์ก่อน" };
  const g = structuredClone(state);
  const p = g[side];
  const card = getCard(offer.cardId)!;
  const eff = callSelfEffect(card, "onLeaveSoul")!;
  const plan = checkCall(g, side, card, position, false, undefined, !!eff.callOver);
  if (typeof plan === "string") return { state, ok: false, msg: plan };
  if (eff.payCallCost) {
    const costErr = payCost(g, side, card);
    if (costErr) return { state, ok: false, msg: costErr };
  }
  const zone = offer.from === "hand" ? p.hand : p.dropZone;
  zone.splice(zone.lastIndexOf(offer.cardId), 1);
  p.soulCallOffers = (p.soulCallOffers ?? []).filter((_, i) => i !== offerIndex);
  log(g, `${nameOf(side)} คอล ${card.name} ลงสนามหลังออกจาก Soul${eff.payCallCost ? " (จ่าย Call Cost)" : " (ไม่จ่าย Call Cost)"}`);
  fx(g, { k: "cast", side, cardId: offer.cardId, label: "CALL!" });
  const replaced = takeReplaced(g, side, plan);
  placeCalled(g, side, offer.cardId, card, position, plan);
  finishReplaced(g, side, replaced, card, position, eff.callOverTo);
  return { state: g, ok: true, msg: `${card.name} ลงสนามสำเร็จ` };
}
// ช่องมอนสเตอร์ที่คอลการ์ดใบนี้จากมือลงได้ตอนนี้ (UI ใช้แสดงปุ่มเลือกช่อง) — ว่างและ Size ไม่เกิน
export function callSelfSlots(state: GameState, side: Side, card: Card): number[] {
  const g = state;
  const over = !!(callSelfEffect(card) ?? callSelfEffect(card, "onLeaveSoul"))?.callOver; // คอลทับได้ = ช่องที่มีมอนสเตอร์อยู่ก็เลือกได้
  return [0, 1, 2].filter(pos => typeof checkCall(g, side, card, pos, false, undefined, over) !== "string");
}
// ตรวจรายการการ์ดในมือที่เลือกทิ้ง: คืน id ของการ์ด หรือข้อความผิดพลาด
function pickDiscard(p: PlayerState, need: number, opt: CounterOption): { ids: string[] } | { err: string } {
  if (need <= 0) return { ids: [] };
  const sel = opt.discard ?? [];
  const uniq = new Set(sel);
  if (sel.length !== need || uniq.size !== need) return { err: `ต้องเลือกการ์ดในมือที่จะทิ้ง ${need} ใบ` };
  for (const i of sel) {
    if (!Number.isInteger(i) || i < 0 || i >= p.hand.length) return { err: "เลือกการ์ดที่จะทิ้งไม่ถูกต้อง" };
    if (opt.zone === "hand" && i === opt.index) return { err: "ทิ้งการ์ด Counter ใบที่กำลังใช้ซ้ำไม่ได้" };
  }
  return { ids: sel.map(i => p.hand[i]) };
}
// จ่ายค่าใช้จ่ายที่ไม่ต้องเลือก (เกจ / Life / การ์ดบนเด็ค) — การทิ้งการ์ดบนมือทำแยกด้วย discardFromHand หลังการ์ดที่ใช้ออกจากมือแล้ว
function payExtra(g: GameState, side: Side, card: Card, trig: AutoTrigger, timing: CounterTiming | null, only?: number) {
  const ex = extraCostOf(card, trig, timing, only);
  if (ex.gauge > 0) { mPayGauge(g, side, ex.gauge); log(g, `${nameOf(side)} จ่ายเกจ ${ex.gauge} เพื่อใช้ ${card.name}`); }
  if (ex.life > 0) mLife(g, side, -ex.life);
  if (ex.deck > 0) {
    const p = g[side];
    let n = 0;
    for (let i = 0; i < ex.deck && p.deck.length > 0; i++) { p.dropZone.push(p.deck.shift()!); n++; }
    log(g, `${nameOf(side)} ทิ้งการ์ดบนเด็ค ${n} ใบลงสุสาน เพื่อใช้ ${card.name}`);
  }
}
function discardFromHand(g: GameState, side: Side, ids: string[], cardName: string) {
  if (ids.length === 0) return;
  const p = g[side];
  ids.forEach(id => {
    const at = p.hand.indexOf(id);
    if (at >= 0) { p.hand.splice(at, 1); p.dropZone.push(id); }
  });
  log(g, `${nameOf(side)} ทิ้งการ์ดบนมือ ${ids.length} ใบ (${ids.map(i => getCard(i)?.name ?? "?").join(", ")}) เพื่อใช้ ${cardName}`);
}
// ข้อความค่าใช้จ่ายเพิ่มเติม สำหรับแสดงบนปุ่ม (เช่น "เกจ 1 + Life 1") ว่างถ้าไม่มี
export function counterExtraCostLabel(card: Card, opt: CounterOption, timing: CounterTiming | null = null): string {
  const ex = extraCostOf(card, trigOfOpt(opt), timing, optSkill(opt));
  const parts: string[] = [];
  if (ex.gauge > 0) parts.push(`เกจ ${ex.gauge}`);
  if (ex.life > 0) parts.push(`Life ${ex.life}`);
  if (ex.deck > 0) parts.push(`ทิ้งเด็ค ${ex.deck}`);
  if (ex.hand > 0) parts.push(`ทิ้งมือ ${ex.hand}`);
  if (ex.rest) parts.push("Rest การ์ดนี้");
  return parts.join(" + ");
}

// ---- Counter 【Act】 ของการ์ด Set ในช่อง Set ----
const setKey = (p: PlayerState, i: number) => `${p.setZone[i]}#${p.setZone.slice(0, i).filter(x => x === p.setZone[i]).length}`;
const setActUsesOf = (state: GameState, side: Side, i: number) => { const p = state[side]; const k = setKey(p, i); return p.setActUsed?.[k] === state.turn ? (p.setActUses?.[k] ?? 1) : 0; };
// การ์ด Set ที่มี Act หลายอัน: ใช้จำนวนครั้งสูงสุดที่ตั้งไว้ในสกิล Act ใบนั้น
const setActMax = (c: Card) => Math.max(...(c.autoSkills ?? []).filter(sk => sk.trigger === "onCounterAct").map(maxUses), 1);
const setActUsedThisTurn = (state: GameState, side: Side, i: number) => { const c = getCard(state[side].setZone[i]); return setActUsesOf(state, side, i) >= (c ? setActMax(c) : 1); };
// ค่าใช้จ่ายแบบ Soul ของสกิล (ถอด Soul ฯลฯ) ต้องมีการ์ดของเราที่มี Soul พอ จึงใช้ได้
function setActAffordable(p: PlayerState, c: Card, timing: CounterTiming | null): boolean {
  let need = 0;
  counterSkills(c, "onCounterAct", timing).forEach(s => {
    let n = 0;
    s.effects.forEach(e => { if (e.type === "removeSoul" || e.type === "chooseRemoveSoul") n += Math.max(1, Math.floor(e.value)); });
    need = Math.max(need, n);
  });
  if (need === 0) return true;
  return [...p.monsters, ...itemsOf(p)].some(m => removableSoulCount(m) >= need);
}
function setActOptions(state: GameState, side: Side, timing: CounterTiming | null, anytime: boolean): CounterOption[] {
  const p = state[side];
  const out: CounterOption[] = [];
  p.setZone.forEach((id, i) => {
    const c = getCard(id);
    if (!c || !hasSetKeyword(c)) return;
    const has = anytime ? usableAnytime(c, "onCounterAct") : counterSkills(c, "onCounterAct", timing).length > 0;
    if (!has || setActUsedThisTurn(state, side, i) || !setActAffordable(p, c, timing) || !canAffordExtra(p, c, "onCounterAct", timing, false)) return;
    out.push({ zone: "setAct", index: i });
  });
  return out;
}

// ตัวเลือก Counter ของฝั่ง side ณ จังหวะปัจจุบัน
//  - 【Counter】: การ์ดในมือ (จ่ายค่าใช้จ่าย) และการ์ดในช่อง Set (จ่ายไว้แล้ว)
//  - Counter 【Act】: ความสามารถของการ์ดบนสนาม (ใช้ได้ 1 ครั้งต่อเทิร์น จ่ายตามที่เขียนในสกิล เช่น ถอด Soul)
export function counterOptions(state: GameState, side: Side): CounterOption[] {
  const timing = counterTiming(state);
  if (!state.rules.enableCounter || !timing) return [];
  if (state.battle && state.battle.attackerSide === side) return [];
  if (state.spellWindow && state.spellWindow.casterSide === side) return [];
  const p = state[side];
  const out: CounterOption[] = [];
  p.hand.forEach((id, i) => {
    const c = getCard(id);
    if (!c || counterSkills(c, "onCounter", timing).length === 0 || cardLimitReached(state, side, c)) return;
    if (callSelfEffect(c) && callSelfSlots(state, side, c).length === 0) return; // ไม่มีช่องให้ลง (เต็ม / Size เกิน)
    if (canAffordExtra(p, effCostCard(state, side, c), "onCounter", timing, true)) out.push({ zone: "hand", index: i });
  });
  p.setZone.forEach((id, i) => {
    const c = getCard(id);
    if (c && !callSelfEffect(c) && counterSkills(c, "onCounter", timing).length > 0 && !cardLimitReached(state, side, c) && canAffordExtra(p, c, "onCounter", timing, false)) out.push({ zone: "set", index: i });
  });
  out.push(...setActOptions(state, side, timing, false));
  [...p.monsters, ...itemsOf(p)].forEach(fc => {
    const c = cardOfFc(fc);
    if (!c) return;
    actSkillIdxs(c, timing, false).filter(idx => skillWorks(fc, c.autoSkills![idx])).forEach(idx => {
      if (actUsed(fc, state.turn, idx)) return;
      if (selfToSoulBlocked(state, side, fc, c.autoSkills![idx])) return; // ไม่มีการ์ดที่จะรับตัวเองเข้า Soul
      if (fc.soul.length < skillNeedsSoul(c, timing, idx)) return;
      if (!canAffordExtra(p, c, "onCounterAct", timing, false, idx) || !canRestSelf(fc, c, "onCounterAct", timing, idx)) return;
      out.push({ zone: "field", uid: fc.uid, skill: idx });
    });
  });
  return out;
}

// ข้อความสรุป Counter 【Act】 ที่เลือก (แสดงเมื่อการ์ดมี Act หลายอัน เพื่อแยกว่าเป็นอันไหน)
export function counterSkillLabel(card: Card, opt: CounterOption): string {
  if (opt.zone !== "field" || opt.skill === undefined) return "";
  const acts = (card.autoSkills ?? []).filter(sk => sk.trigger === "onCounterAct");
  if (acts.length <= 1) return "";
  const sk = card.autoSkills?.[opt.skill];
  if (!sk) return "";
  return skillLines({ ...card, customText: "", autoSkills: [sk] })[0] ?? sk.name ?? "";
}
export function counterCardOf(state: GameState, side: Side, opt: CounterOption): Card | undefined {
  const p = state[side];
  if (opt.zone === "hand") return getCard(p.hand[opt.index]);
  if (opt.zone === "set" || opt.zone === "setAct") return getCard(p.setZone[opt.index]);
  const fc = findFc(p, opt.uid);
  return fc ? cardOfFc(fc) : undefined;
}

function sameOption(a: CounterOption, b: CounterOption) {
  if (a.zone !== b.zone) return false;
  if (a.zone === "field" && b.zone === "field") return a.uid === b.uid && a.skill === b.skill;
  if (a.zone !== "field" && b.zone !== "field") return a.index === b.index;
  return false;
}

// จบจังหวะ Counter: ต่อสู้ต่อ หรือให้เวทมีผล
function finishWindow(g: GameState) {
  if (g.battle) resolveBattle(g);
  else if (g.spellWindow) resolveSpell(g);
  // endOppPhase ที่รอจังหวะ Counter/ต่อสู้จบ: จบเฟสของคู่แข่งตอนนี้ (ถ้าไม่มีหน้าต่างอื่นค้างอยู่)
  if (g.endPhaseRequest && !g.battle && !g.spellWindow && !g.pendingLook && !g.pendingSoul && !g.pendingTarget && !g.pendingZoneCall && !g.winner) {
    const owner = g.endPhaseRequest;
    g.endPhaseRequest = null;
    applyPhaseEnd(g, owner);
  }
}

function resolveSpell(g: GameState) {
  const w = g.spellWindow;
  g.spellWindow = null;
  if (!w) return;
  const card = getCard(w.cardId);
  if (!card) return;
  if (w.impactCall) {
    // Impact Call: ถ้าถูกยกเลิกการ์ดลงสุสาน ไม่ลงสนาม (ไม่คืนค่าใช้จ่าย)
    const p = g[w.casterSide];
    if (w.negated) {
      p.dropZone.push(w.cardId);
      log(g, `Impact Call ${card.name} ถูกยกเลิก — การ์ดลงสุสาน`);
      return;
    }
    const plan = checkCall(g, w.casterSide, card, w.impactCall.position, w.impactCall.ignoreSize, w.impactCall.soulN);
    if (typeof plan === "string") {
      p.dropZone.push(w.cardId);
      log(g, `Impact Call ${card.name} ลงสนามไม่สำเร็จ (${plan}) — การ์ดลงสุสาน`);
      return;
    }
    const fc = placeCalled(g, w.casterSide, w.cardId, card, w.impactCall.position, plan, "impact");
    // นับเป็นการร่าย Impact: สกิล "เมื่อร่าย" ของมอนสเตอร์ไม้ตายทำงานด้วย
    if ((card.autoSkills ?? []).some(sk => sk.trigger === "onCast")) applyEffects(g, w.casterSide, card, "onCast", { fc });
    fireCastTriggers(g, w.casterSide, card);
    return;
  }
  if (w.negated) { log(g, `${card.name} ถูกยกเลิก ไม่มีผล`); return; }
  const trig = castTrigger(card);
  if (!trig) { log(g, `${card.name} ไม่มีผลที่ทำงานตอนร่าย`); fireCastTriggers(g, w.casterSide, card); return; }
  g.spellReduce = w.reduceBy && w.reduceBy > 0 ? { side: other(w.casterSide), by: w.reduceBy } : null;
  applyEffects(g, w.casterSide, card, trig);
  g.spellReduce = null;
  fireCastTriggers(g, w.casterSide, card);
}

// หลังใช้ Counter 1 ใบ: ถ้ามีการเลือกการ์ดค้างให้รอก่อน ไม่งั้นถ้าไม่มี Counter เหลือให้ปิดจังหวะ
function afterCounter(g: GameState, side: Side) {
  if (g.pendingLook) { g.pendingLook.resumeCounter = true; return; }
  if (g.pendingSoul) { g.pendingSoul.resumeCounter = true; return; }
  if (g.pendingTarget) { g.pendingTarget.resumeCounter = true; return; }
  if (g.pendingZoneCall) { g.pendingZoneCall.resumeCounter = true; return; }
  if (g.winner) { g.battle = null; g.spellWindow = null; return; }
  if (g.battle?.triggered) { finishWindow(g); return; } // จังหวะ Counter ผ่านไปแล้ว เหลือแค่คิดดาเมจหลังเลือกเสร็จ
  if (counterOptions(g, side).length === 0) finishWindow(g);
}

// ทำงานของ Counter 1 ใบ (ใช้ร่วมกันทั้งตอนอยู่ในจังหวะโจมตี/ร่ายเวท และตอนใช้ได้ทุกเวลา)
function runCounterOption(g: GameState, side: Side, opt: CounterOption, timing: CounterTiming | null): string | null {
  const p = g[side];
  const b = g.battle;
  const tgt = b && b.target.kind === "monster" ? p.monsters.find(m => m.position === (b.target as { position: number }).position) : undefined;

  if (opt.zone === "hand") {
    const cardId = p.hand[opt.index];
    const card = getCard(cardId)!;
    if (cardLimitReached(g, side, card)) return cardLimitMsg(card);
    if (!canAffordExtra(p, effCostCard(g, side, card), "onCounter", timing, true)) return "ค่าใช้จ่ายของ Counter นี้ไม่พอ (เกจ / Life / การ์ดบนเด็ค / การ์ดบนมือ)";
    const dis = pickDiscard(p, extraCostOf(card, "onCounter", timing).hand, opt);
    if ("err" in dis) return dis.err;
    const callEff = callSelfEffect(card);
    let plan: CallPlan | null = null;
    if (callEff) {
      // Counter "คอลการ์ดใบนี้จากมือ": ลงช่องที่เลือก (จ่าย Call Cost เฉพาะเมื่อตั้งไว้)
      if (opt.position === undefined || ![0, 1, 2].includes(opt.position)) return "เลือกช่องที่จะลงมอนสเตอร์ก่อน";
      const chk = checkCall(g, side, card, opt.position, false, undefined, !!callEff.callOver);
      if (typeof chk === "string") return chk;
      plan = chk;
    }
    const costErr = callEff && !callEff.payCallCost ? null : payCost(g, side, card);
    if (costErr) return costErr;
    payExtra(g, side, card, "onCounter", timing);
    p.hand.splice(opt.index, 1);
    if (!plan) p.dropZone.push(cardId);
    discardFromHand(g, side, dis.ids, card.name);
    noteCardUse(g, side, card);
    log(g, `🛡 ${nameOf(side)} ใช้ Counter จากมือ: ${card.name}!`);
    fx(g, { k: "cast", side, cardId, label: "COUNTER!" });
    if (plan) {
      log(g, `${card.name} ถูกคอลจากมือลงสนามด้วย Counter${callEff!.payCallCost ? " (จ่าย Call Cost)" : " (ไม่จ่าย Call Cost)"}`);
      const replaced = takeReplaced(g, side, plan);
      placeCalled(g, side, cardId, card, opt.position!, plan);
      finishReplaced(g, side, replaced, card, opt.position!, callEff!.callOverTo);
      // ถูกโจมตีผู้เล่นตอนช่องกลางว่าง: คอลมอนลงช่องกลางแล้ว มอนตัวนั้นรับการโจมตีแทน (ยกเว้นผู้โจมตีมี ignoreCenter ที่ตีผู้เล่นได้อยู่ดี)
      const bt = g.battle;
      if (bt && bt.attackerSide !== side && bt.target.kind === "fighter" && opt.position === 1
        && !legalTargets(g, bt.attackerSide, bt.attackerUid, bt.linkUids).some(t => t.kind === "fighter")) {
        bt.target = { kind: "monster", position: 1 };
        log(g, `${card.name} ลงช่องกลาง — รับการโจมตีแทนผู้เล่น!`);
      }
    }
    runSkills(g, side, card, counterSkills(card, "onCounter", timing), { fc: tgt });
  } else if (opt.zone === "set") {
    const cardId = p.setZone[opt.index];
    const card = getCard(cardId)!;
    if (cardLimitReached(g, side, card)) return cardLimitMsg(card);
    if (!canAffordExtra(p, card, "onCounter", timing, false)) return "ค่าใช้จ่ายของ Counter นี้ไม่พอ (เกจ / Life / การ์ดบนเด็ค / การ์ดบนมือ)";
    const dis = pickDiscard(p, extraCostOf(card, "onCounter", timing).hand, opt);
    if ("err" in dis) return dis.err;
    payExtra(g, side, card, "onCounter", timing);
    discardFromHand(g, side, dis.ids, card.name);
    popSet(p, opt.index);
    p.dropZone.push(cardId);
    noteCardUse(g, side, card);
    log(g, `🛡 ${nameOf(side)} เปิดการ์ด Set: ${card.name}!`);
    fx(g, { k: "cast", side, cardId, label: "COUNTER!" });
    runSkills(g, side, card, counterSkills(card, "onCounter", timing), { fc: tgt });
  } else if (opt.zone === "setAct") {
    const cardId = p.setZone[opt.index];
    const card = getCard(cardId)!;
    if (!canAffordExtra(p, card, "onCounterAct", timing, false)) return "ค่าใช้จ่ายของ Counter 【Act】 นี้ไม่พอ (เกจ / Life / การ์ดบนเด็ค / การ์ดบนมือ)";
    const dis = pickDiscard(p, extraCostOf(card, "onCounterAct", timing).hand, opt);
    if ("err" in dis) return dis.err;
    payExtra(g, side, card, "onCounterAct", timing);
    discardFromHand(g, side, dis.ids, card.name);
    const sk0 = setKey(p, opt.index);
    const usedNow = setActUsesOf(g, side, opt.index) + 1;
    p.setActUsed = { ...(p.setActUsed ?? {}), [sk0]: g.turn };
    p.setActUses = { ...(p.setActUses ?? {}), [sk0]: usedNow };
    const maxN = setActMax(card);
    log(g, `🛡 ${nameOf(side)} ใช้ Counter 【Act】 ของการ์ด Set: ${card.name} (การ์ดยังอยู่ในช่อง Set${maxN !== 1 ? ` · ครั้งที่ ${usedNow}/${Number.isFinite(maxN) ? maxN : "∞"} ของเทิร์นนี้` : ""})`);
    fx(g, { k: "cast", side, cardId, label: "COUNTER ACT!" });
    runSkills(g, side, card, counterSkills(card, "onCounterAct", timing), {});
  } else {
    const fc = findFc(p, opt.uid)!;
    const card = cardOfFc(fc)!;
    // เลือกสกิล Act ที่ระบุ (ถ้าไม่ระบุและมีหลายอัน ใช้อันแรกที่ใช้ได้)
    const only = opt.skill ?? actSkillIdxs(card, timing, timing === null).find(i => !actUsed(fc, g.turn, i));
    if (only === undefined || !counterSkills(card, "onCounterAct", timing, only).length) return "ไม่พบ Counter 【Act】 ที่เลือก";
    if (actUsed(fc, g.turn, only)) return "Counter 【Act】 นี้ใช้ครบจำนวนครั้งของเทิร์นนี้แล้ว";
    if (fc.soul.length < skillNeedsSoul(card, timing, only)) return "Soul ไม่พอสำหรับ Counter 【Act】 นี้";
    if (selfToSoulBlocked(g, side, fc, card.autoSkills?.[only])) return "ไม่มีการ์ดอื่นบนสนามที่ตรงเงื่อนไขให้นำการ์ดนี้เข้า Soul";
    if (!canAffordExtra(p, card, "onCounterAct", timing, false, only)) return "ค่าใช้จ่ายของ Counter 【Act】 นี้ไม่พอ (เกจ / Life / การ์ดบนเด็ค / การ์ดบนมือ)";
    if (!canRestSelf(fc, card, "onCounterAct", timing, only)) return "ต้อง Rest การ์ดนี้เป็นค่าใช้จ่าย แต่การ์ดไม่ได้อยู่ในสถานะ Stand";
    const dis = pickDiscard(p, extraCostOf(card, "onCounterAct", timing, only).hand, opt);
    if ("err" in dis) return dis.err;
    payExtra(g, side, card, "onCounterAct", timing, only);
    payRestSelf(g, fc, card, "onCounterAct", timing, only);
    discardFromHand(g, side, dis.ids, card.name);
    if (fc.counterUsedTurn !== g.turn) fc.counterUsedSkills = [];
    fc.counterUsedTurn = g.turn;
    fc.counterUsedSkills = [...(fc.counterUsedSkills ?? []), only];
    const multi = (card.autoSkills ?? []).filter(sk => sk.trigger === "onCounterAct").length > 1;
    const sk = card.autoSkills?.[only];
    const maxN = maxUses(sk);
    const nth = actUses(fc, g.turn, only);
    log(g, `🛡 ${nameOf(side)} ใช้ Counter 【Act】${multi && sk?.name ? ` 「${sk.name}」` : ""} ของ ${card.name} บนสนาม!${maxN !== 1 ? ` (ครั้งที่ ${nth}/${Number.isFinite(maxN) ? maxN : "∞"} ของเทิร์นนี้)` : ""}`);
    runSkills(g, side, card, counterSkills(card, "onCounterAct", timing, only), { fc });
  }
  recalcAuras(g);
  return null;
}

// ---- 【Act】: ความสามารถของการ์ดบนสนามที่กดใช้เองได้เฉพาะ "Main Phase ของเทิร์นเรา" (ต่างจาก Counter 【Act】 ที่ใช้ตอนศัตรูโจมตี/ร่ายเวท) ----
export type MainActOption = { uid: string; skill: number; discard?: number[] };

function mainActUsable(g: GameState, side: Side, fc: FieldCard, card: Card, idx: number): boolean {
  const sk = card.autoSkills?.[idx];
  if (!sk || sk.trigger !== "onAct") return false;
  if (!skillWorks(fc, sk)) return false;                                    // ถูก Nullify (ยกเว้นสกิลที่กันได้)
  if (actUsed(fc, g.turn, idx)) return false;                                // ใช้ครบจำนวนครั้งของเทิร์นนี้แล้ว
  if (fc.soul.length < skillNeedsSoul(card, null, idx, "onAct")) return false; // ค่าใช้จ่าย: ถอด Soul ไม่พอ
  if (selfToSoulBlocked(g, side, fc, sk)) return false;
  if (sk.event) return false;                                                // ตัวกรองเหตุการณ์ใช้กับทริกเกอร์ตอบสนองเท่านั้น
  if (sk.when && sk.when.length > 0 && !sk.when.every(c => evalCond(g, side, { fc }, c))) return false; // เงื่อนไขเพิ่มเติมของสกิล (เช็กเงียบ ๆ ไม่ลง log)
  if (!canRestSelf(fc, card, "onAct", null, idx)) return false;            // ค่าใช้จ่าย: Rest การ์ดนี้ (ต้อง Stand อยู่)
  return canAffordExtra(g[side], card, "onAct", null, false, idx);         // เกจ / Life / การ์ดบนเด็ค / การ์ดบนมือ
}

// รายการ Act ที่กดใช้ได้ตอนนี้ (ว่างถ้าไม่ใช่ Main Phase ของเรา หรือกำลังรอตัดสินใจอยู่)
export function mainActOptions(state: GameState, side: Side): MainActOption[] {
  if (guardTurn(state, side, "main")) return [];
  const p = state[side];
  const out: MainActOption[] = [];
  fieldCardsOf(p).forEach(fc => {
    const c = cardOfFc(fc);
    if (!c) return;
    (c.autoSkills ?? []).forEach((_, i) => { if (mainActUsable(state, side, fc, c, i)) out.push({ uid: fc.uid, skill: i }); });
  });
  return out;
}
// ข้อความอธิบาย / ค่าใช้จ่าย / จำนวนการ์ดที่ต้องทิ้งของ Act (ให้หน้าจอแสดงในเมนู)
export function actSkillText(card: Card, idx: number): string {
  const sk = card.autoSkills?.[idx];
  return sk ? (skillLines({ ...card, customText: "", autoSkills: [sk] })[0] ?? "") : "";
}
export function actExtraCostLabel(card: Card, idx: number): string {
  const ex = extraCostOf(card, "onAct", null, idx);
  const parts: string[] = [];
  if (ex.gauge > 0) parts.push(`เกจ ${ex.gauge}`);
  if (ex.life > 0) parts.push(`Life ${ex.life}`);
  if (ex.deck > 0) parts.push(`ทิ้งเด็ค ${ex.deck}`);
  if (ex.hand > 0) parts.push(`ทิ้งมือ ${ex.hand}`);
  if (ex.rest) parts.push("Rest การ์ดนี้");
  const soul = skillNeedsSoul(card, null, idx, "onAct");
  if (soul > 0) parts.push(`ถอด Soul ${soul}`);
  return parts.join(" + ");
}
export function actHandCost(card: Card, idx: number): number { return extraCostOf(card, "onAct", null, idx).hand; }
export function actUsesLabel(state: GameState, side: Side, uid: string, idx: number): string {
  const fc = findFc(state[side], uid);
  const card = fc ? cardOfFc(fc) : null;
  if (!fc || !card) return "";
  const max = maxUses(card.autoSkills?.[idx]);
  return max === 1 ? "" : `ใช้ไปแล้ว ${actUses(fc, state.turn, idx)}/${Number.isFinite(max) ? max : "∞"} ครั้งในเทิร์นนี้`;
}
// ข้อมูลของ Act ไว้แสดงในเมนู (ใช้การ์ดที่รวมสกิลที่ได้รับมาแล้ว จึงตรงกับลำดับสกิลที่ใช้จริง)
export function actInfo(state: GameState, side: Side, uid: string, idx: number): { name: string; text: string; cost: string; handCost: number; uses: string } | null {
  const fc = findFc(state[side], uid);
  const card = fc ? cardOfFc(fc) : null;
  if (!fc || !card) return null;
  return { name: card.name, text: actSkillText(card, idx), cost: actExtraCostLabel(card, idx), handCost: actHandCost(card, idx), uses: actUsesLabel(state, side, uid, idx) };
}

// กดใช้ Act (จ่ายค่าใช้จ่ายแล้วทำเอฟเฟกต์ทันที การ์ดยังอยู่บนสนาม)
export function activateAct(state: GameState, side: Side, opt: MainActOption): Result {
  const why = guardTurn(state, side, "main");
  if (why) return { state, ok: false, msg: why };
  const fail = (msg: string): Result => ({ state, ok: false, msg });
  const g = structuredClone(state);
  const p = g[side];
  const fc = findFc(p, opt.uid);
  if (!fc) return fail("ไม่พบการ์ดใบนี้บนสนามแล้ว");
  const card = cardOfFc(fc);
  const idx = opt.skill;
  const sk = card?.autoSkills?.[idx];
  if (!card || !sk || sk.trigger !== "onAct") return fail("ไม่พบความสามารถ Act ที่เลือก");
  if (!skillWorks(fc, sk)) return fail("ความสามารถนี้ถูกยกเลิก (Nullify) ใช้ไม่ได้");
  if (actUsed(fc, g.turn, idx)) return fail("Act นี้ใช้ครบจำนวนครั้งของเทิร์นนี้แล้ว");
  if (fc.soul.length < skillNeedsSoul(card, null, idx, "onAct")) return fail("Soul ไม่พอสำหรับ Act นี้");
  if (selfToSoulBlocked(g, side, fc, sk)) return fail("ไม่มีการ์ดอื่นบนสนามที่ตรงเงื่อนไขให้นำการ์ดนี้เข้า Soul");
  if (sk.event) return fail("Act นี้ตั้งตัวกรองเหตุการณ์ไว้ จึงใช้เองไม่ได้");
  const badCond = sk.when?.find(c => !evalCond(g, side, { fc }, c));
  if (badCond) return fail(`เงื่อนไขของ Act นี้ยังไม่ครบ (ต้องการ ${condText(badCond)})`);
  if (!canAffordExtra(p, card, "onAct", null, false, idx)) return fail("ค่าใช้จ่ายของ Act นี้ไม่พอ (เกจ / Life / การ์ดบนเด็ค / การ์ดบนมือ)");
  if (!canRestSelf(fc, card, "onAct", null, idx)) return fail("ต้อง Rest การ์ดนี้เป็นค่าใช้จ่าย แต่การ์ดไม่ได้อยู่ในสถานะ Stand");
  const dis = pickDiscard(p, extraCostOf(card, "onAct", null, idx).hand, { zone: "field", uid: opt.uid, discard: opt.discard });
  if ("err" in dis) return fail(dis.err);
  payExtra(g, side, card, "onAct", null, idx);
  payRestSelf(g, fc, card, "onAct", null, idx);
  discardFromHand(g, side, dis.ids, card.name);
  if (fc.counterUsedTurn !== g.turn) fc.counterUsedSkills = [];
  fc.counterUsedTurn = g.turn;
  fc.counterUsedSkills = [...(fc.counterUsedSkills ?? []), idx];
  const maxN = maxUses(sk);
  const nth = actUses(fc, g.turn, idx);
  log(g, `⚡ ${nameOf(side)} ใช้ Act${sk.name ? ` 「${sk.name}」` : ""} ของ ${card.name}${maxN !== 1 ? ` (ครั้งที่ ${nth}/${Number.isFinite(maxN) ? maxN : "∞"} ของเทิร์นนี้)` : ""}`);
  fx(g, { k: "cast", side, cardId: card.id, label: "ACT!" });
  runSkills(g, side, card, counterSkills(card, "onAct", null, idx), { fc });
  recalcAuras(g);
  return { state: g, ok: true, msg: `ใช้ Act ของ ${card.name} สำเร็จ` };
}

export function counterAct(state: GameState, side: Side, opt: CounterOption): Result {
  const timing = counterTiming(state);
  if (!timing) return { state, ok: false, msg: "ไม่มีจังหวะให้ Counter" };
  if (state.pendingLook || state.pendingSoul || state.pendingTarget || state.pendingZoneCall) return { state, ok: false, msg: "กำลังรอเลือกการ์ด (ดูกอง / ถอด Soul)" };
  if (state.battle && state.battle.attackerSide === side) return { state, ok: false, msg: "Counter ได้เฉพาะฝั่งที่ถูกโจมตี" };
  if (state.spellWindow && state.spellWindow.casterSide === side) return { state, ok: false, msg: "Counter ได้เฉพาะฝั่งตรงข้ามของผู้ร่ายเวท" };
  if (!counterOptions(state, side).some(o => sameOption(o, opt))) return { state, ok: false, msg: "ใช้การ์ดนี้เป็น Counter ไม่ได้ในตอนนี้ (เช่น เกจ/Soul ไม่พอ ใช้ไปแล้วในเทิร์นนี้ หรือจังหวะไม่ตรงกับการ์ด)" };
  const g = structuredClone(state);
  const err = runCounterOption(g, side, opt, timing);
  if (err) return { state, ok: false, msg: err };
  afterCounter(g, side);
  return { state: g, ok: true, msg: "ใช้ Counter" };
}

/* ------------------------------------------------------------------ */
/* Counter ใช้ได้ทุกเวลา: Main / Attack / Final ของเทิร์นใครก็ได้       */
/* (นอกจังหวะที่กำลังรอ Counter ของการโจมตี/เวท)                       */
/* ------------------------------------------------------------------ */
// เอฟเฟกต์ที่มีความหมายเฉพาะตอนมีการโจมตี/เวทกำลังรอ — ใช้นอกจังหวะไม่ได้ผล จึงไม่เสนอให้กดใช้ลอย ๆ
const WINDOW_ONLY_EFFECTS = new Set<string>(["negateAttack", "destroyAttacker", "restAttacker", "negateSpell", "reduceDamage"]);
const usableAnytime = (card: Card, trig: AutoTrigger) =>
  counterSkills(card, trig, null).some(sk => sk.effects.some(e => e.type !== "nullifyProofSelf" && !WINDOW_ONLY_EFFECTS.has(e.type)));

export function freeCounterOptions(state: GameState, side: Side): CounterOption[] {
  if (!state.rules.enableCounter || state.winner || !mulliganDone(state)) return [];
  if (state.battle || state.spellWindow || state.pendingLook || state.pendingSoul || state.pendingTarget || state.pendingFreeCall || state.pendingZoneCall || state.moveWindow) return [];
  const p = state[side];
  const out: CounterOption[] = [];
  p.hand.forEach((id, i) => {
    const c = getCard(id);
    if (!c || !usableAnytime(c, "onCounter") || cardLimitReached(state, side, c)) return;
    if (callSelfEffect(c) && callSelfSlots(state, side, c).length === 0) return;
    if (canAffordExtra(p, effCostCard(state, side, c), "onCounter", null, true)) out.push({ zone: "hand", index: i });
  });
  p.setZone.forEach((id, i) => {
    const c = getCard(id);
    if (c && !callSelfEffect(c) && usableAnytime(c, "onCounter") && !cardLimitReached(state, side, c) && canAffordExtra(p, c, "onCounter", null, false)) out.push({ zone: "set", index: i });
  });
  out.push(...setActOptions(state, side, null, true));
  [...p.monsters, ...itemsOf(p)].forEach(fc => {
    const c = cardOfFc(fc);
    if (!c) return;
    actSkillIdxs(c, null, true).filter(idx => skillWorks(fc, c.autoSkills![idx])).forEach(idx => {
      if (actUsed(fc, state.turn, idx)) return;
      if (fc.soul.length < skillNeedsSoul(c, null, idx)) return;
      if (selfToSoulBlocked(state, side, fc, c.autoSkills![idx])) return;
      if (!canAffordExtra(p, c, "onCounterAct", null, false, idx) || !canRestSelf(fc, c, "onCounterAct", null, idx)) return;
      out.push({ zone: "field", uid: fc.uid, skill: idx });
    });
  });
  return out;
}

export function useCounterAnytime(state: GameState, side: Side, opt: CounterOption): Result {
  if (state.winner) return { state, ok: false, msg: "เกมจบแล้ว" };
  if (!mulliganDone(state)) return { state, ok: false, msg: "ต้องรอให้ทั้งสองฝั่งเลือก Mulligan ให้เสร็จก่อน" };
  if (state.battle || state.spellWindow) return { state, ok: false, msg: "กำลังอยู่ในจังหวะ Counter ของการโจมตี/เวท — ใช้ผ่านหน้าต่าง Counter" };
  if (state.pendingLook || state.pendingSoul || state.pendingTarget || state.pendingFreeCall || state.pendingZoneCall || state.moveWindow) return { state, ok: false, msg: "กำลังรอการตัดสินใจ (เลือกการ์ด / Move) ก่อน" };
  if (!freeCounterOptions(state, side).some(o => sameOption(o, opt)))
    return { state, ok: false, msg: "ใช้ Counter ใบนี้ไม่ได้ในตอนนี้ (เกจ/Life/Soul ไม่พอ ใช้ไปแล้วในเทิร์นนี้ หรือสกิลมีผลเฉพาะตอนศัตรูโจมตี/ร่ายเวท)" };
  const g = structuredClone(state);
  const err = runCounterOption(g, side, opt, null);
  if (err) return { state, ok: false, msg: err };
  return { state: g, ok: true, msg: "ใช้ Counter" };
}

// ---- QoL: ไฮไลต์การ์ดในมือที่เล่นได้ + เหตุผลที่เล่นไม่ได้ ----
// ลองเล่นจริงบนสำเนาสถานะ (ไม่กระทบเกม) จึงได้เหตุผลตรงกับที่เกมจะแจ้งตอนกด
export function handPlayability(state: GameState, side: Side, handIndex: number): { ok: boolean; reason: string } {
  const card = getCard(state[side].hand[handIndex]);
  if (!card) return { ok: false, reason: "" };
  let results: Result[] = [];
  if (card.type === "Monster") {
    const impact = isMonsterImpact(card);
    results = [1, 0, 2].map(pos => impact ? impactCall(state, side, handIndex, pos) : callMonster(state, side, handIndex, pos));
  } else if (card.type === "Spell" || card.type === "Impact") {
    results = [castSpell(state, side, handIndex)];
  } else if (card.type === "Item") {
    results = [equipItem(state, side, handIndex)];
  } else {
    return { ok: false, reason: "" };
  }
  if (results.some(r => r.ok)) return { ok: true, reason: "" };
  const msgs = results.map(r => r.msg).filter(Boolean);
  // เหตุผลเรื่องค่าใช้จ่าย/เงื่อนไขอธิบายได้ดีกว่าเรื่องช่องว่าง จึงเลือกก่อน
  const reason = msgs.find(m => /เกจ|Life|Size|ต้องมี|เงื่อนไข|Soul/.test(m)) ?? msgs[0] ?? "เล่นการ์ดใบนี้ไม่ได้ตอนนี้";
  return { ok: false, reason };
}

// Counter ในมือที่ "มีสกิลตรงจังหวะ" แต่ใช้ไม่ได้ตอนนี้ (เช่น เกจ/Life ไม่พอ) พร้อมเหตุผล — ไว้แสดงเป็นตัวมืดในหน้าต่าง Counter
export function counterBlockedHand(state: GameState, side: Side): { index: number; reason: string }[] {
  const timing = counterTiming(state);
  if (!timing) return [];
  const p = state[side];
  const usable = counterOptions(state, side);
  const out: { index: number; reason: string }[] = [];
  p.hand.forEach((id, i) => {
    const c = getCard(id);
    if (!c || counterSkills(c, "onCounter", timing).length === 0) return;
    if (usable.some(o => o.zone === "hand" && o.index === i)) return;
    const ex = extraCostOf(c, "onCounter", timing);
    const cc = callCostAmounts(c);
    const gNeed = ex.gauge + cc.gauge;
    const lNeed = ex.life + cc.life;
    let reason = "ใช้ไม่ได้ตอนนี้";
    if (p.gaugePile.length < gNeed) reason = `เกจไม่พอ: ต้องจ่ายเกจ ${gNeed} แต่มีเกจ ${p.gaugePile.length}`;
    else if (lNeed > 0 && p.life <= lNeed) reason = `Life ไม่พอ: ต้องจ่าย Life ${lNeed} (ต้องเหลืออย่างน้อย 1) แต่มี Life ${p.life}`;
    out.push({ index: i, reason });
  });
  return out;
}

export function passCounter(state: GameState, side: Side): Result {
  if (!counterTiming(state)) return { state, ok: false, msg: "ไม่มีจังหวะให้ตัดสินใจ" };
  if (state.pendingLook || state.pendingSoul || state.pendingTarget || state.pendingZoneCall) return { state, ok: false, msg: "กำลังรอเลือกการ์ด (ดูกอง / ถอด Soul)" };
  if (state.battle && state.battle.attackerSide === side) return { state, ok: false, msg: "ไม่ใช่ฝั่งป้องกัน" };
  if (state.spellWindow && state.spellWindow.casterSide === side) return { state, ok: false, msg: "ไม่ใช่ฝั่งที่ต้องตัดสินใจ" };
  const g = structuredClone(state);
  log(g, `${nameOf(side)} ไม่ใช้ Counter`);
  finishWindow(g);
  return { state: g, ok: true, msg: "ดำเนินต่อ" };
}

// เลือกการ์ดที่จะถอด Soul (targetUid = null คือไม่ถอด: ข้ามเอฟเฟกต์ที่ขึ้นกับการถอดของสกิลนี้)
export type SoulPick = { zone: "hand" | "drop"; index: number };
export function resolveSoulChoice(state: GameState, side: Side, targetUid: string | null, picks?: SoulPick[]): Result {
  const ps = state.pendingSoul;
  if (!ps || ps.side !== side) return { state, ok: false, msg: "ไม่มีการเลือกถอด Soul ที่รอคุณอยู่" };
  if (targetUid !== null && !ps.candidates.includes(targetUid)) return { state, ok: false, msg: "การ์ดใบนี้ถอด Soul ไม่ได้ (Soul ไม่พอ)" };
  const g = structuredClone(state);
  const p = g[side];
  g.pendingSoul = null;
  const card = getCard(ps.cardId);
  let chosen: FieldCard | undefined;
  let skills = ps.cont?.skills ?? [];
  if (targetUid === null) {
    log(g, ps.mode === "self" ? `${nameOf(side)} เลือกไม่นำการ์ดเข้า Soul` : ps.mode === "add" ? `${nameOf(side)} เลือกไม่ใส่ Soul` : `${nameOf(side)} เลือกไม่ถอด Soul`);
    if (ps.cont?.firstIsRest) skills = skills.slice(1);
  } else {
    chosen = findFc(p, targetUid) ?? undefined;
    if (chosen && ps.mode === "self") {
      const selfFc = ps.selfUid ? findFc(p, ps.selfUid) : null;
      if (selfFc && selfFc.uid !== chosen.uid) moveSelfToSoul(g, side, selfFc, chosen);
    } else if (chosen && ps.mode === "add") {
      // นำการ์ดจากสุสาน/บนกองเด็คเข้า Soul ของการ์ดที่เลือก
      let got: string[] = [];
      if (ps.src === "deck") { for (let i = 0; i < ps.n && p.deck.length > 0; i++) got.push(p.deck.shift()!); }
      else if (ps.src === "hand" || ps.src === "handDrop") {
        // ผู้เล่นเลือกใบเองจากมือ (และสุสานถ้า handDrop) — ถ้าไม่ได้ส่งมา (เช่นบอท) เลือกให้อัตโนมัติ: มือก่อน แล้วสุสานใบล่าสุด
        const typeOk = (id: string) => matchesType(getCard(id), ps.filter);
        const selfIdx = isCastLike(card) ? p.dropZone.lastIndexOf(ps.cardId) : -1;
        let use = picks;
        if (!use) {
          use = [];
          p.hand.forEach((id, i) => { if (use!.length < ps.n && typeOk(id)) use!.push({ zone: "hand", index: i }); });
          if (ps.src === "handDrop") for (let i = p.dropZone.length - 1; i >= 0 && use.length < ps.n; i--) if (i !== selfIdx && typeOk(p.dropZone[i])) use.push({ zone: "drop", index: i });
        }
        const seen = new Set<string>();
        for (const pk of use) {
          const arr = pk.zone === "hand" ? p.hand : p.dropZone;
          const key = `${pk.zone}:${pk.index}`;
          if (pk.zone === "drop" && ps.src !== "handDrop") return { state, ok: false, msg: "เวทนี้ไม่ได้ให้เลือกการ์ดจากสุสาน" };
          if (!Number.isInteger(pk.index) || pk.index < 0 || pk.index >= arr.length || seen.has(key) || (pk.zone === "drop" && pk.index === selfIdx) || !typeOk(arr[pk.index]))
            return { state, ok: false, msg: "เลือกการ์ดที่นำเข้า Soul ไม่ถูกต้อง (ใบนั้นใช้ไม่ได้หรือซ้ำกัน)" };
          seen.add(key);
        }
        if (use.length > ps.n) return { state, ok: false, msg: `เลือกได้ไม่เกิน ${ps.n} ใบ` };
        if (use.length === 0) return { state, ok: false, msg: "ต้องเลือกการ์ดที่จะนำเข้า Soul อย่างน้อย 1 ใบ (หรือกด “ไม่ใส่ Soul”)" };
        got = use.map(pk => (pk.zone === "hand" ? p.hand : p.dropZone)[pk.index]);
        [...use].sort((a, b) => b.index - a.index).forEach(pk => (pk.zone === "hand" ? p.hand : p.dropZone).splice(pk.index, 1));
      }
      else {
        // ไม่หยิบเวท/Impact ที่กำลังใช้อยู่ (อยู่ในสุสานแล้ว) มาเป็น Soul ของตัวเอง
        const selfType = card?.type;
        const selfIdx = isCastLike(card) ? p.dropZone.lastIndexOf(ps.cardId) : -1;
        const held = selfIdx >= 0 ? p.dropZone.splice(selfIdx, 1)[0] : null;
        got = pickFromDrop(g, side, ps.n, ps.filter);
        if (held) p.dropZone.push(held);
      }
      if (got.length > 0) {
        chosen.soul.push(...got);
        log(g, `${card?.name ?? "เวท"} นำการ์ดจาก${soulSrcLabel(ps.src)} ${got.length} ใบเข้า Soul ของ ${cardOfFc(chosen)?.name ?? "การ์ด"} (รวม ${chosen.soul.length})`);
        fx(g, { k: "soulIn", side, uid: chosen.uid, pos: posOf(g, side, chosen), n: got.length, from: ps.src === "deck" ? "deck" : "drop" }); // มือ/สุสาน ใช้เอฟเฟกต์เดียวกับสุสาน
        recalcAuras(g);
      } else log(g, `${card?.name ?? "เวท"}: ไม่มีการ์ดให้นำเข้า Soul แล้ว`);
    } else if (chosen) mRemoveSoul(g, side, chosen, ps.n);
    else if (ps.cont?.firstIsRest) skills = skills.slice(1);
  }
  if (card && skills.length > 0 && !g.winner) {
    const baseFc = ps.cont?.fcUid ? findFc(p, ps.cont.fcUid) ?? undefined : undefined;
    runSkills(g, side, card, skills, { fc: chosen ?? baseFc });
  }
  if (ps.resumeCounter) afterCounter(g, side);
  return { state: g, ok: true, msg: "เลือกเสร็จแล้ว" };
}

// ดูการ์ดบนสุดของกองแล้วเลือก: ขึ้นมือ / ลงดรอป / ใต้สุดของกอง (ที่ไม่ได้เลือกจะวางกลับบนสุดตามลำดับเดิม)
export function resolveLook(state: GameState, side: Side, pick: { hand: number[]; drop: number[]; bottom: number[] }): Result {
  const pl = state.pendingLook;
  if (!pl || pl.side !== side) return { state, ok: false, msg: "ไม่มีการเลือกการ์ดที่รอคุณอยู่" };
  const all = [...pick.hand, ...pick.drop, ...pick.bottom];
  if (new Set(all).size !== all.length || all.some(i => i < 0 || i >= pl.cards.length))
    return { state, ok: false, msg: "เลือกการ์ดซ้ำกัน หรือเลือกนอกช่วง" };
  if (pick.hand.length > pl.toHand) return { state, ok: false, msg: `ขึ้นมือได้สูงสุด ${pl.toHand} ใบ` };
  if (pick.drop.length > pl.toDrop) return { state, ok: false, msg: `ลงดรอปได้สูงสุด ${pl.toDrop} ใบ` };
  if (pick.bottom.length > pl.toBottom) return { state, ok: false, msg: `ใส่ใต้กองได้สูงสุด ${pl.toBottom} ใบ` };

  const g = structuredClone(state);
  const p = g[side];
  const top = p.deck.splice(0, pl.cards.length);
  const keep: string[] = [];
  const bottom: string[] = [];
  top.forEach((id, i) => {
    if (pick.hand.includes(i)) p.hand.push(id);
    else if (pick.drop.includes(i)) p.dropZone.push(id);
    else if (pick.bottom.includes(i)) bottom.push(id);
    else keep.push(id);
  });
  p.deck.unshift(...keep);
  p.deck.push(...bottom);
  const parts: string[] = [];
  if (pick.hand.length) parts.push(`ขึ้นมือ ${pick.hand.length}`);
  if (pick.drop.length) parts.push(`ลงดรอป ${pick.drop.length}`);
  if (pick.bottom.length) parts.push(`ใต้กอง ${pick.bottom.length}`);
  if (keep.length) parts.push(`วางกลับบนกอง ${keep.length}`);
  log(g, `${nameOf(side)} เลือกจากการดูกอง: ${parts.join(" · ") || "ไม่เลือก"}`);
  g.pendingLook = null;

  const card = getCard(pl.cardId);
  if (card && pl.cont) {
    const fc = pl.cont.fcUid ? findFc(p, pl.cont.fcUid) ?? undefined : undefined;
    runSkills(g, side, card, pl.cont.skills, { fc });
  }
  if (pl.resumeCounter) afterCounter(g, side); // ผู้ที่ใช้ Counter คือผู้ที่ดูกอง
  return { state: g, ok: true, msg: "เลือกเสร็จแล้ว" };
}

// คำนวณผลการต่อสู้ (รองรับ Link Attack: รวม Power และ Critical ของผู้โจมตีทุกตัว)
function resolveBattle(g: GameState) {
  const b = g.battle;
  if (!b) return;
  g.battle = null;
  const side = b.attackerSide;
  const oppSide = other(side);
  const me = g[side];
  const foe = g[oppSide];

  let parts = b.linkUids
    .map(u => findFc(me, u))
    .filter((x): x is FieldCard => !!x)
    .map(fc => ({ fc, card: cardOfFc(fc)!, isItem: isItemUid(me, fc.uid) }))
    .filter(x => !!x.card);
  if (parts.length === 0) { log(g, "ผู้โจมตีหายไปแล้ว การโจมตีไม่เกิดผล"); return; }

  // จบการต่อสู้: ตัวที่ยังอยู่และยังโจมตีได้อีกจะ Stand กลับ ที่เหลือ Rest ค้างไว้จนเทิร์นถัดไปของเรา
  const finish = () => {
    parts.forEach(({ fc, card }) => {
      const alive = me.monsters.some(m => m.uid === fc.uid) || isItemUid(me, fc.uid);
      if (!alive) return;
      if (fc.attacks < maxAttacks(card) && standLocked(g, fc)) {
        fc.state = "rest";
        log(g, `${card.name} ถูกห้าม Stand ในเทิร์นนี้ — Stand กลับไม่ได้ (Rest ค้างไว้)`);
      } else if (fc.attacks < maxAttacks(card)) {
        fc.state = "stand";
        log(g, `${card.name} Stand กลับมา (โจมตีได้อีก ${maxAttacks(card) - fc.attacks} ครั้ง)`);
      } else {
        fc.state = "rest";
      }
    });
    checkWin(g);
  };

  // หลังจังหวะ Counter: เอฟเฟกต์ "เมื่อโจมตี" ของผู้โจมตีทำงาน (เช่น ทำลายมอนสเตอร์ศัตรู) ก่อนคิดดาเมจ
  if (!b.triggered) {
    bumpCounter(g, side, "atk");       // Link Attack นับเป็นการโจมตี 1 ครั้ง
    bumpCounter(g, oppSide, "hit");
    parts.forEach(({ fc, card }) => {
      applyEffects(g, side, card, "onAttack", { fc });
      fireSet(g, side, "onAttack", { fc });
    });
    if (g.winner) return;
    if (parts[0]) {
      // การ์ดอื่นของเราที่ตอบสนองต่อการโจมตี / การ์ดฝั่งศัตรูที่ตอบสนองต่อการ "โดนตี"
      fireFieldTriggers(g, side, "onAllyAttack", parts[0].card, parts.map(x => x.fc.uid));
      fireFieldTriggers(g, oppSide, "onAttacked", parts[0].card);
    }
    if (g.pendingLook || g.pendingSoul || g.pendingTarget || g.pendingZoneCall) {
      // ต้องรอผู้เล่นเลือกก่อน: คงการต่อสู้ไว้ (ไม่เปิดหน้าต่าง Counter ซ้ำ) แล้วค่อยคิดดาเมจหลังเลือกเสร็จ
      g.battle = { ...b, triggered: true };
      if (g.pendingLook) g.pendingLook.resumeCounter = true;
      if (g.pendingSoul) g.pendingSoul.resumeCounter = true;
      if (g.pendingTarget) g.pendingTarget.resumeCounter = true;
      if (g.pendingZoneCall) g.pendingZoneCall.resumeCounter = true;
      return;
    }
    parts = parts.filter(x => me.monsters.some(m => m.uid === x.fc.uid) || isItemUid(me, x.fc.uid));
    if (parts.length === 0) { log(g, "ผู้โจมตีหายไปแล้ว การโจมตีไม่เกิดผล"); return; }
  }

  // การโจมตีถูกยกเลิก (Counter): ถือว่าโจมตีไปแล้ว (นับจำนวนครั้ง + ความสามารถ "เมื่อโจมตี" ทำงานไปแล้วด้านบน) แต่ไม่มีการต่อสู้/ดาเมจ
  if (b.negated) {
    log(g, "การโจมตีถูกยกเลิก — ดาเมจไม่เข้า (แต่นับว่าโจมตีแล้ว และความสามารถ \"เมื่อโจมตี\" ทำงานแล้ว)");
    finish();
    return;
  }

  const total = parts.reduce((a, { fc }) => {
    const s = statsOf(fc);
    return { power: a.power + s.power, critical: a.critical + s.critical };
  }, { power: 0, critical: 0 });
  const penetrate = parts.some(x => hasKeyword(x.card, "penetrate"));
  const chosen = b.target;
  // Counter "ลดความเสียหาย": ผู้ป้องกันได้รับดาเมจ (Critical รวม) น้อยลง — ใช้กับดาเมจใส่ผู้เล่นทั้งแบบปกติและ Penetrate
  const cutBy = Math.max(0, b.reduceBy ?? 0) + damageCutOf(g, oppSide); // Counter ลดความเสียหาย + ความสามารถถาวร damageShield ของผู้ป้องกัน
  const dmgAfter = (full: number) => capDamage(g, oppSide, Math.max(0, full - cutBy)); // หักค่าลดดาเมจก่อน แล้วค่อยจำกัดด้วยเพดาน damageCap
  const linkNote = parts.length > 1 ? ` (Link Attack รวม Power ${total.power} / Critical ${total.critical})` : "";

  // ต่อสู้กับมอนสเตอร์ 1 ใบ (penetrateOk = ให้ Penetrate ทะลวงไปโดนผู้เล่นได้ — ใช้เมื่อเป้าคือช่องกลาง)
  const fightMonster = (tgt: FieldCard, penetrateOk: boolean) => {
    const tgtCard = cardOfFc(tgt);
    const tgtStats = statsOf(tgt);
    const tgtName = tgtCard?.name ?? "มอนสเตอร์";

    // ผู้โจมตีทำดาเมจใส่เป้าหมาย: Power ≥ Defense ของเป้า -> เป้าถูกทำลาย
    let targetDestroyed = false;
    if (tgtCard && hasKeywordActive(tgt, tgtCard, "indestructibleBattle")) {
      log(g, `${tgtName} ไม่ถูกทำลายจากการต่อสู้`);
    } else if (total.power >= tgtStats.defense) {
      log(g, `Power ${total.power} ≥ Def ${tgtStats.defense} → ทำลาย ${tgtName}${linkNote}`);
      targetDestroyed = mDestroyMonster(g, oppSide, tgt.uid, "battle");
    } else {
      log(g, `Power ${total.power} < Def ${tgtStats.defense} → ${tgtName} รอด${linkNote}`);
    }

    // Counterattack: ถ้าเป้าหมายที่ถูกโจมตียังอยู่บนสนามหลังการโจมตี เลือกผู้โจมตี 1 ตัวที่ Defense ≤ Power ของเป้า แล้วทำลาย
    if (tgtCard && hasKeywordActive(tgt, tgtCard, "counterattack") && !g.winner && foe.monsters.some(m => m.uid === tgt.uid)) {
      const victims = parts
        .filter(({ fc, card, isItem }) => !isItem && me.monsters.some(m => m.uid === fc.uid) && !(hasKeywordActive(fc, card, "indestructibleBattle") || hasKeywordActive(fc, card, "indestructible")) && statsOf(fc).defense <= tgtStats.power)
        .sort((x, y) => statsOf(y.fc).critical - statsOf(x.fc).critical);
      if (victims.length > 0) {
        const v = victims[0];
        log(g, `Counterattack! ${tgtName} (Power ${tgtStats.power}) ยังอยู่บนสนาม → ทำลาย ${v.card.name} (Def ${statsOf(v.fc).defense})`);
        mDestroyMonster(g, side, v.fc.uid);
      }
    }

    if (targetDestroyed) {
      parts.forEach(({ fc, card }) => {
        const alive = me.monsters.some(m => m.uid === fc.uid) || isItemUid(me, fc.uid);
        if (alive) { applyEffects(g, side, card, "onDestroyEnemy", { fc }); fireSet(g, side, "onDestroyEnemy", { fc }); }
      });
      if (penetrate && penetrateOk && !g.winner) {
        const pen = dmgAfter(total.critical);
        log(g, `Penetrate! ทะลวงเกราะ ดาเมจ ${total.critical}${pen !== total.critical ? ` → ลดเหลือ ${pen}${cutBy > 0 ? ` (ลด ${cutBy})` : ""}${capDamage(g, oppSide, 1e9) < 1e9 ? ` (เพดาน ${damageCapOf(g, oppSide)})` : ""}` : ""}`);
        if (pen > 0) takeDamage(g, oppSide, pen);
        if (pen > 0 && !g.winner) parts.forEach(({ fc, card }) => {
          const alive = me.monsters.some(m => m.uid === fc.uid) || isItemUid(me, fc.uid);
          if (alive) { applyEffects(g, side, card, "onDamage", { fc }); fireSet(g, side, "onDamage", { fc }); }
        });
      }
    }
  };
  // โจมตีผู้เล่น (ไอเทมป้องกันได้ถ้า Power < Defense)
  const hitPlayer = () => {
    // ไอเทมของฝั่งที่ถูกโจมตีมี Defense: ถ้า Power รวมของผู้โจมตี < Defense ของไอเทม → ป้องกันได้ ผู้เล่นไม่ได้รับดาเมจ
    const guard = itemsOf(foe).filter(it => !it.nullified).sort((a, b) => statsOf(b).defense - statsOf(a).defense)[0]; // ไอเทมหลายใบ: ใช้ใบที่ Defense สูงสุดป้องกัน
    const guardCard = guard ? cardOfFc(guard) : undefined;
    const guardDef = guard && guardCard && !guard.nullified ? statsOf(guard).defense : 0;
    if (guardDef > 0 && total.power < guardDef) {
      log(g, `🛡 ${guardCard!.name} ป้องกันไว้! Power ${total.power} < Def ${guardDef} → ผู้เล่นไม่ได้รับดาเมจ${linkNote}`);
    } else {
      if (guardDef > 0) log(g, `${guardCard!.name} ป้องกันไม่ไหว (Power ${total.power} ≥ Def ${guardDef})`);
      const dealt = dmgAfter(total.critical);
      log(g, `ทำดาเมจใส่ผู้เล่น ${total.critical}${dealt !== total.critical ? ` → ลดเหลือ ${dealt}${cutBy > 0 ? ` (ลด ${cutBy})` : ""}${capDamage(g, oppSide, 1e9) < 1e9 ? ` (เพดาน ${damageCapOf(g, oppSide)})` : ""}` : ""}${linkNote}`);
      if (dealt > 0) takeDamage(g, oppSide, dealt);
      if (dealt > 0 && !g.winner) parts.forEach(({ fc, card }) => {
        const alive = me.monsters.some(m => m.uid === fc.uid) || isItemUid(me, fc.uid);
        if (alive) { applyEffects(g, side, card, "onDamage", { fc }); fireSet(g, side, "onDamage", { fc }); }
      });
    }
  };

  if (b.sweep) {
    // โจมตีทั้งสนาม: ต่อสู้กับมอนสเตอร์ศัตรูทุกใบทีละใบ (ช่องกลาง → ซ้าย → ขวา) แล้วโจมตีผู้เล่นด้วย
    log(g, `🌪 ${parts.map(x => x.card.name).join(" + ")} โจมตีมอนสเตอร์ทุกใบในสนามศัตรูและผู้เล่น!${linkNote}`);
    const order = [1, 0, 2];
    const victims = [...foe.monsters].sort((x, y) => order.indexOf(x.position) - order.indexOf(y.position));
    for (const t of victims) {
      if (g.winner) break;
      if (!foe.monsters.some(m => m.uid === t.uid)) continue; // ถูกกำจัดไปก่อนแล้ว
      fightMonster(t, false);
    }
    const attackerAlive = parts.some(({ fc }) => me.monsters.some(m => m.uid === fc.uid) || isItemUid(me, fc.uid));
    if (!g.winner) {
      if (attackerAlive) hitPlayer();
      else log(g, "ผู้โจมตีถูกทำลายกลางทาง จึงไม่ได้โจมตีผู้เล่น");
    }
  } else if (chosen.kind === "monster") {
    const tgt = foe.monsters.find(m => m.position === chosen.position);
    if (!tgt) {
      log(g, "เป้าหมายหายไปแล้ว การโจมตีไม่เกิดผล");
      finish();
      return;
    }
    fightMonster(tgt, chosen.position === 1);
  } else {
    hitPlayer();
  }

  finish();
}

/* ------------------------------------------------------------------ */
/* Sandbox manual actions                                              */
/* ------------------------------------------------------------------ */
export function sandboxMoveCard(
  state: GameState,
  side: Side,
  from: "hand" | "field" | "dropZone" | "deck" | "gauge",
  to: "hand" | "dropZone" | "gauge" | "field" | "deck" | "deckBottom",
  uidOrIndex: string | number
): GameState {
  const g = structuredClone(state);
  const p = g[side];
  let cardId: string | null = null;

  if (from === "hand") {
    const idx = typeof uidOrIndex === "number" ? uidOrIndex : parseInt(uidOrIndex);
    cardId = p.hand.splice(idx, 1)[0] ?? null;
  } else if (from === "field") {
    const m = p.monsters.find(mo => mo.uid === uidOrIndex);
    if (m) {
      cardId = m.cardId;
      p.dropZone.push(...m.soul);
      p.monsters = p.monsters.filter(mo => mo.uid !== uidOrIndex);
    } else if (isItemUid(p, String(uidOrIndex))) {
      const it = detachItem(p, String(uidOrIndex));
      cardId = it?.cardId ?? null;
    }
  } else if (from === "dropZone") {
    const idx = typeof uidOrIndex === "number" ? uidOrIndex : parseInt(uidOrIndex);
    cardId = p.dropZone.splice(idx, 1)[0] ?? null;
  } else if (from === "gauge") {
    const idx = typeof uidOrIndex === "number" ? uidOrIndex : parseInt(uidOrIndex);
    cardId = p.gaugePile.splice(idx, 1)[0] ?? null;
    syncGauge(p);
  } else if (from === "deck") {
    // uidOrIndex = ตำแหน่งในกอง (ใช้ตอนค้นเด็ค) ถ้าไม่ระบุ = ใบบนสุด
    const idx = typeof uidOrIndex === "number" ? uidOrIndex : 0;
    cardId = p.deck.splice(idx, 1)[0] ?? null;
  }

  if (!cardId) return state;

  if (to === "hand") p.hand.push(cardId);
  else if (to === "dropZone") p.dropZone.push(cardId);
  else if (to === "deck") p.deck.unshift(cardId);
  else if (to === "deckBottom") p.deck.push(cardId);
  else if (to === "gauge") { p.gaugePile.push(cardId); syncGauge(p); }
  else if (to === "field") {
    const free = [1, 0, 2].find(pos => !p.monsters.some(m => m.position === pos));
    if (free !== undefined) p.monsters.push(newFieldCard(cardId, free));
    else p.hand.push(cardId);
  }

  log(g, `[Sandbox] ${nameOf(side)} ย้ายการ์ดจาก ${from} ไป ${to}`);
  return g;
}

// Sandbox: วางการ์ดจากมือ / สุสาน / เกจ / เด็ค ลงสนามฟรี (ไม่จ่าย Call Cost ไม่เช็กเงื่อนไข/Size ไม่รันเอฟเฟกต์ตอนลง)
// to = ช่องมอนสเตอร์ (ถ้ามีการ์ดอยู่แล้วจะส่งใบเดิมลงสุสาน) / ช่องไอเทม (ไอเทมเดิมลงสุสาน) / ช่อง Set — วางการ์ดชนิดไหนก็ได้ ใช้จัดสนามเพื่อทดสอบ
export type SandboxPlaceFrom = "hand" | "dropZone" | "gauge" | "deck";
export type SandboxPlaceTo = { kind: "monster"; position: number } | { kind: "item" } | { kind: "set" };
export function sandboxPlace(state: GameState, side: Side, from: SandboxPlaceFrom, index: number, to: SandboxPlaceTo): GameState {
  const g = structuredClone(state);
  const p = g[side];
  let cardId: string | undefined;
  if (from === "hand") cardId = p.hand.splice(index, 1)[0];
  else if (from === "dropZone") cardId = p.dropZone.splice(index, 1)[0];
  else if (from === "gauge") { cardId = p.gaugePile.splice(index, 1)[0]; syncGauge(p); }
  else cardId = p.deck.splice(index, 1)[0];
  if (!cardId) return state;
  const name = getCard(cardId)?.name ?? "การ์ด";
  if (to.kind === "monster") {
    const old = p.monsters.find(m => m.position === to.position);
    if (old) {
      p.dropZone.push(old.cardId, ...old.soul);
      p.monsters = p.monsters.filter(m => m.uid !== old.uid);
      log(g, `[Sandbox] ${getCard(old.cardId)?.name ?? "มอนสเตอร์เดิม"} ถูกแทนที่ลงสุสาน`);
    }
    p.monsters.push(newFieldCard(cardId, to.position));
    log(g, `[Sandbox] ${nameOf(side)} วาง ${name} ลงช่องมอนสเตอร์`);
  } else if (to.kind === "item") {
    if (p.item) { p.dropZone.push(p.item.cardId, ...p.item.soul); log(g, `[Sandbox] ${getCard(p.item.cardId)?.name ?? "ไอเทมเดิม"} ถูกแทนที่ลงสุสาน`); }
    p.item = newFieldCard(cardId, 0);
    log(g, `[Sandbox] ${nameOf(side)} วาง ${name} ลงช่องไอเทม`);
  } else {
    p.setZone.push(cardId);
    log(g, `[Sandbox] ${nameOf(side)} วาง ${name} ลงช่อง Set`);
  }
  recalcAuras(g);
  return g;
}

// Sandbox: ปรับ Power / Defense / Critical ของการ์ดบนสนามด้วยมือ (คงอยู่ตราบที่การ์ดอยู่บนสนาม)
export function sandboxAdjustStat(state: GameState, side: Side, uidStr: string, stat: "power" | "defense" | "critical", delta: number): GameState {
  const g = structuredClone(state);
  const fc = findFc(g[side], uidStr);
  if (!fc) return state;
  if (stat === "power") fc.manualPower = (fc.manualPower ?? 0) + delta;
  else if (stat === "defense") fc.manualDefense = (fc.manualDefense ?? 0) + delta;
  else fc.manualCritical = (fc.manualCritical ?? 0) + delta;
  log(g, `[Sandbox] ${cardOfFc(fc)?.name ?? "การ์ด"} ${stat === "power" ? "Power" : stat === "defense" ? "Defense" : "Critical"} ${delta > 0 ? "+" : ""}${delta}`);
  return g;
}

// Sandbox: ปรับ Size ของมอนสเตอร์บนสนาม (delta บวก/ลบ, reset = กลับเป็น Size เดิมของการ์ด) ไม่จำกัดค่า
export function sandboxAdjustSize(state: GameState, side: Side, uidStr: string, delta: number, reset = false): GameState {
  const g = structuredClone(state);
  const fc = findFc(g[side], uidStr);
  if (!fc) return state;
  const base = cardOfFc(fc)?.size ?? 0;
  if (reset) fc.manualSize = 0;
  else fc.manualSize = Math.max(-base, (fc.manualSize ?? 0) + delta); // Size รวมต้องไม่ต่ำกว่า 0
  log(g, `[Sandbox] ${cardOfFc(fc)?.name ?? "การ์ด"} Size = ${sizeOfFc(fc)}`);
  return g;
}


/* ------------------------------------------------------------------ */
/* Sandbox: ปรับค่าการ์ดบนมือ                                          */
/* ------------------------------------------------------------------ */
export type HandStat = "power" | "defense" | "critical" | "size";

const modIsEmpty = (m: HandMod | null | undefined) => !m || (!m.power && !m.defense && !m.critical && !m.size);

// ค่ารวมของการ์ดบนมือ (ค่าพื้นฐาน + ค่าที่ปรับเอง) — mod = null/undefined คือไม่ได้ปรับ
export function handStatsOf(card: Card, mod?: HandMod | null): { power: number; defense: number; critical: number; size: number } {
  const ok = !!mod && mod.id === card.id;
  return {
    power: card.power + (ok ? mod!.power ?? 0 : 0),
    defense: card.defense + (ok ? mod!.defense ?? 0 : 0),
    critical: card.critical + (ok ? mod!.critical ?? 0 : 0),
    size: Math.max(0, card.size + (ok ? mod!.size ?? 0 : 0)),
  };
}

export function handModOf(p: PlayerState, index: number): HandMod | null {
  const m = p.handMods?.[index];
  return m && m.id === p.hand[index] && !modIsEmpty(m) ? m : null;
}

// ปรับ Power / Defense / Critical / Size ของการ์ดบนมือ (reset = ล้างค่าที่ปรับของใบนั้น)
export function sandboxAdjustHandStat(state: GameState, side: Side, handIndex: number, stat: HandStat, delta: number, reset = false): GameState {
  const g = structuredClone(state);
  const p = g[side];
  const id = p.hand[handIndex];
  const card = id ? getCard(id) : undefined;
  if (!id || !card) return state;
  const mods: (HandMod | null)[] = p.hand.map((_, i) => p.handMods?.[i] ?? null);
  let m = mods[handIndex];
  if (!m || m.id !== id) m = { id };
  if (reset) m = { id };
  else if (stat === "size") m.size = Math.max(-card.size, (m.size ?? 0) + delta); // Size รวมต้องไม่ต่ำกว่า 0
  else m[stat] = (m[stat] ?? 0) + delta;
  mods[handIndex] = modIsEmpty(m) ? null : m;
  p.handMods = mods.some(Boolean) ? mods : undefined;
  if (reset) log(g, `[Sandbox] รีเซ็ตค่าที่ปรับของ ${card.name} (บนมือ)`);
  else log(g, `[Sandbox] ${card.name} (บนมือ) ${stat === "power" ? "Power" : stat === "defense" ? "Defense" : stat === "critical" ? "Critical" : "Size"} ${delta > 0 ? "+" : ""}${delta}`);
  return g;
}

// ทำให้ค่าที่ปรับของการ์ดบนมือ "ติดตามตัวการ์ด" หลังทุก action (มือถูกจั่ว/ลง/ทิ้ง/สลับตำแหน่ง ฯลฯ)
//  - เทียบมือก่อน/หลัง: ส่วนหน้า-ส่วนท้ายที่เหมือนกันคงค่าไว้ ส่วนกลางจับคู่ด้วย cardId ตามลำดับ
//  - การ์ดที่มีค่าปรับแล้วออกจากมือไปลงสนาม (มอนสเตอร์/ไอเทมใบใหม่ชนิดเดียวกัน) → ค่านั้นติดไปเป็นค่าที่ปรับเองของการ์ดบนสนาม
export function reconcileHandMods(prev: GameState, next: GameState): void {
  (["host", "guest"] as Side[]).forEach(sd => {
    const a = prev[sd], b = next[sd];
    const prevMods = a.handMods;
    if (!prevMods && !b.handMods) return; // ไม่มีการปรับเลย = ไม่ต้องทำอะไร
    const ah = a.hand, bh = b.hand;
    const sameHand = ah.length === bh.length && ah.every((x, i) => x === bh[i]);
    if (sameHand) return; // มือเหมือนเดิม: ค่าที่ action กำหนดไว้ใน next ใช้ได้เลย
    const mods: (HandMod | null)[] = new Array(bh.length).fill(null);
    let pre = 0;
    while (pre < ah.length && pre < bh.length && ah[pre] === bh[pre]) pre++;
    let suf = 0;
    while (suf < ah.length - pre && suf < bh.length - pre && ah[ah.length - 1 - suf] === bh[bh.length - 1 - suf]) suf++;
    for (let i = 0; i < pre; i++) mods[i] = prevMods?.[i] ?? null;
    for (let i = 0; i < suf; i++) mods[bh.length - 1 - i] = prevMods?.[ah.length - 1 - i] ?? null;
    // ส่วนกลาง: จับคู่ตาม cardId
    const left: { id: string; mod: HandMod | null; used: boolean }[] = [];
    for (let i = pre; i < ah.length - suf; i++) left.push({ id: ah[i], mod: prevMods?.[i] ?? null, used: false });
    for (let j = pre; j < bh.length - suf; j++) {
      const hit = left.find(x => !x.used && x.id === bh[j]);
      if (hit) { hit.used = true; mods[j] = hit.mod; }
    }
    // ใบที่ออกจากมือและมีค่าปรับ → ส่งต่อให้การ์ดใหม่บนสนามที่ cardId ตรงกัน
    const departed = left.filter(x => !x.used && !modIsEmpty(x.mod));
    if (departed.length) {
      const before = new Set<string>([...a.monsters.map(m => m.uid), ...(a.item ? [a.item.uid] : [])]);
      const fresh = [...b.monsters, ...itemsOf(b)].filter(f => !before.has(f.uid));
      departed.forEach(d => {
        const fc = fresh.find(f => f.cardId === d.id && !f.manualPower && !f.manualDefense && !f.manualCritical && !f.manualSize);
        if (!fc || !d.mod) return;
        if (d.mod.power) fc.manualPower = d.mod.power;
        if (d.mod.defense) fc.manualDefense = d.mod.defense;
        if (d.mod.critical) fc.manualCritical = d.mod.critical;
        if (d.mod.size) fc.manualSize = d.mod.size;
      });
    }
    mods.forEach((m, i) => { if (m && m.id !== bh[i]) mods[i] = null; });
    b.handMods = mods.some(m => !modIsEmpty(m)) ? mods : undefined;
  });
}

// Sandbox: ใส่การ์ดเข้า Soul ของการ์ดที่เลือก จากมือ / สุสาน / เกจ / เด็ค (index = ตำแหน่งในโซนนั้น)
export function sandboxAddSoul(state: GameState, side: Side, uidStr: string, from: "hand" | "dropZone" | "gauge" | "deck", index: number): GameState {
  const g = structuredClone(state);
  const p = g[side];
  const fc = findFc(p, uidStr);
  if (!fc) return state;
  const list = from === "hand" ? p.hand : from === "dropZone" ? p.dropZone : from === "gauge" ? p.gaugePile : p.deck;
  const cardId = list.splice(index, 1)[0];
  if (!cardId) return state;
  if (from === "gauge") syncGauge(p);
  fc.soul.push(cardId);
  log(g, `[Sandbox] ใส่การ์ด 1 ใบเข้า Soul ของ ${cardOfFc(fc)?.name ?? "การ์ด"} (จาก${from === "hand" ? "มือ" : from === "dropZone" ? "สุสาน" : from === "gauge" ? "เกจ" : "เด็ค"}) รวม Soul ${fc.soul.length}`);
  return g;
}

// Sandbox: ถอด Soul ใบที่เลือกของการ์ด ไปที่ มือ / สุสาน / เกจ / บนเด็ค / ใต้เด็ค (ไม่ทำงานเอฟเฟกต์อัตโนมัติ — เล่นเองบนโต๊ะ)
export function sandboxRemoveSoul(state: GameState, side: Side, uidStr: string, soulIndex: number, to: "hand" | "dropZone" | "gauge" | "deckTop" | "deckBottom"): GameState {
  const g = structuredClone(state);
  const p = g[side];
  const fc = findFc(p, uidStr);
  if (!fc) return state;
  if (crossnizedSoulIndexes(fc).has(soulIndex)) return state; // LGND-Crossnize: ถอดออกไม่ได้
  const cardId = fc.soul.splice(soulIndex, 1)[0];
  if (!cardId) return state;
  if (to === "hand") p.hand.push(cardId);
  else if (to === "dropZone") p.dropZone.push(cardId);
  else if (to === "gauge") { p.gaugePile.push(cardId); syncGauge(p); }
  else if (to === "deckTop") p.deck.unshift(cardId);
  else p.deck.push(cardId);
  log(g, `[Sandbox] ถอด Soul 1 ใบของ ${cardOfFc(fc)?.name ?? "การ์ด"} (เหลือ ${fc.soul.length})`);
  return g;
}

// Sandbox: สับเด็คสุ่มใหม่ (ใช้หลังค้น/ดูการ์ดในเด็ค)
export function sandboxShuffleDeck(state: GameState, side: Side): GameState {
  const g = structuredClone(state);
  const d = g[side].deck;
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  log(g, `[Sandbox] ${nameOf(side)} สับเด็ค`);
  fx(g, { k: "shuffle", side });
  return g;
}

export function sandboxPayGauge(state: GameState, side: Side, n = 1): GameState {
  const g = structuredClone(state);
  mPayGauge(g, side, n);
  return g;
}

export function sandboxFlipRest(state: GameState, side: Side, monsterUid: string): GameState {
  const g = structuredClone(state);
  const p = g[side];
  const m = findFc(p, monsterUid);
  if (m) m.state = m.state === "stand" ? "rest" : "stand";
  return g;
}

export function sandboxAdjustPower(state: GameState, side: Side, monsterUid: string, delta: number): GameState {
  const g = structuredClone(state);
  const m = g[side].monsters.find(mo => mo.uid === monsterUid);
  if (m) m.tempPower += delta;
  return g;
}

export function sandboxMoveToPosition(state: GameState, side: Side, monsterUid: string, pos: number): GameState {
  const g = structuredClone(state);
  const p = g[side];
  const m = p.monsters.find(mo => mo.uid === monsterUid);
  if (!m || m.position === pos) return state;
  const occ = p.monsters.find(mo => mo.position === pos);
  if (occ) occ.position = m.position;
  m.position = pos;
  return g;
}

// Sandbox: ตั้งเฟสของเทิร์นปัจจุบัน (ย้อนกลับ/ข้ามได้) — ไม่รันเอฟเฟกต์ของเฟสนั้น ล้างหน้าต่างที่ค้างอยู่ (Counter / Move / เลือกเป้าหมาย)
export function sandboxSetPhase(state: GameState, phase: "charge" | "main" | "attack" | "final"): GameState {
  if (state.winner || state.phase === phase) return state;
  const g = structuredClone(state);
  const cleared: string[] = [];
  if (g.battle) { g.battle = null; cleared.push("การต่อสู้ที่รอ Counter"); }
  if (g.spellWindow) {
    if (g.spellWindow.impactCall) g[g.spellWindow.casterSide].dropZone.push(g.spellWindow.cardId); // การ์ด Impact Call ที่ค้างอยู่ลงสุสาน
    g.spellWindow = null; cleared.push("จังหวะ Counter ของเวท");
  }
  if (g.moveWindow) { g.moveWindow = null; cleared.push("ช่วง Move"); }
  if (g.pendingLook || g.pendingSoul || g.pendingTarget || g.pendingZoneCall) { g.pendingLook = null; g.pendingSoul = null; g.pendingTarget = null; g.pendingZoneCall = null; cleared.push("การเลือกที่ค้างอยู่"); }
  const names: Record<string, string> = { charge: "Charge & Draw", main: "Main Phase", attack: "Attack Phase", final: "Final Phase" };
  log(g, `🛠 [Sandbox] ${nameOf(g.currentTurn)} ตั้งเฟสเป็น ${names[phase]}${cleared.length ? ` (ล้าง: ${cleared.join(", ")})` : ""}`);
  g.phase = phase;
  recalcAuras(g);
  return g;
}

export function sandboxFreeDraw(state: GameState, side: Side): GameState {
  const g = structuredClone(state);
  mDraw(g, side, 1, false);
  return g;
}

// Sandbox: ย้ายการ์ดในช่อง Set ไปที่อื่น (มือ / สุสาน / เกจ / เด็ค / Soul ของการ์ดบนสนาม) ผลต่อเนื่องของ Set คำนวณใหม่ทันที
// Sandbox: ใส่การ์ดเข้า Soul ของการ์ด Set ใบที่เลือก (จากมือ / สุสาน / เกจ / เด็ค)
export function sandboxAddSetSoul(state: GameState, side: Side, setIndex: number, from: "hand" | "dropZone" | "gauge" | "deck", index: number): GameState {
  const g = structuredClone(state);
  const p = g[side];
  if (p.setZone[setIndex] === undefined) return state;
  const list = from === "hand" ? p.hand : from === "dropZone" ? p.dropZone : from === "gauge" ? p.gaugePile : p.deck;
  const cardId = list.splice(index, 1)[0];
  if (!cardId) return state;
  if (from === "gauge") syncGauge(p);
  const souls = normSetSoul(p)[setIndex];
  souls.push(cardId);
  log(g, `[Sandbox] ใส่การ์ด 1 ใบเข้า Soul ของการ์ด Set ${getCard(p.setZone[setIndex])?.name ?? ""} (จาก${from === "hand" ? "มือ" : from === "dropZone" ? "สุสาน" : from === "gauge" ? "เกจ" : "เด็ค"}) รวม Soul ${souls.length}`);
  recalcAuras(g);
  return g;
}

// Sandbox: ถอด Soul ใบที่เลือกของการ์ด Set ไปที่ มือ / สุสาน / เกจ / บนเด็ค / ใต้เด็ค
export function sandboxRemoveSetSoul(state: GameState, side: Side, setIndex: number, soulIndex: number, to: "hand" | "dropZone" | "gauge" | "deckTop" | "deckBottom"): GameState {
  const g = structuredClone(state);
  const p = g[side];
  if (p.setZone[setIndex] === undefined) return state;
  const souls = normSetSoul(p)[setIndex];
  const cardId = souls.splice(soulIndex, 1)[0];
  if (!cardId) return state;
  if (to === "hand") p.hand.push(cardId);
  else if (to === "dropZone") p.dropZone.push(cardId);
  else if (to === "gauge") { p.gaugePile.push(cardId); syncGauge(p); }
  else if (to === "deckTop") p.deck.unshift(cardId);
  else p.deck.push(cardId);
  log(g, `[Sandbox] ถอด Soul 1 ใบของการ์ด Set ${getCard(p.setZone[setIndex])?.name ?? ""} (เหลือ ${souls.length})`);
  recalcAuras(g);
  return g;
}

export function sandboxMoveSet(
  state: GameState,
  side: Side,
  index: number,
  to: "hand" | "dropZone" | "gauge" | "deck" | "deckBottom" | "soul",
  soulUid?: string
): GameState {
  const g = structuredClone(state);
  const p = g[side];
  const id = p.setZone[index];
  if (id === undefined) return state;
  const host = to === "soul" ? findFc(p, soulUid ?? "") : null;
  if (to === "soul" && !host) return state;
  popSet(p, index); // Soul ใต้การ์ด Set ลงสุสาน
  if (to === "hand") p.hand.push(id);
  else if (to === "dropZone") p.dropZone.push(id);
  else if (to === "gauge") { p.gaugePile.push(id); syncGauge(p); }
  else if (to === "deck") p.deck.unshift(id);
  else if (to === "deckBottom") p.deck.push(id);
  else if (host) host.soul.push(id);
  log(g, `[Sandbox] ${nameOf(side)} ย้าย ${getCard(id)?.name ?? "การ์ด Set"} จากช่อง Set ไป ${to === "soul" ? "Soul" : to}`);
  recalcAuras(g);
  return g;
}

// Sandbox: ทำลายการ์ดในช่อง Set (ลงสุสาน ผลต่อเนื่องหยุด)
export function sandboxDestroySet(state: GameState, side: Side, index: number): GameState {
  const g = structuredClone(state);
  if (!mDestroySet(g, side, index)) return state;
  return g;
}
