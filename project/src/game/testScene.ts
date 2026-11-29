import type { Card, Deck, Flag, FieldCard, GameState, RuleSet } from "@/types";
import { DEFAULT_RULES } from "@/types";
import { createInitialState, drawPhase, chargeAndDraw, endTurn, declareAttack, setCardCache, setCardSizeCache, type Result } from "@/game/engine";
import { getCards, uid } from "@/storage";

// ฉากทดสอบการ์ด: การ์ดใบนี้อยู่ในมือเรา + ตุ๊กตาซ้อมฝั่งศัตรู ไม่ต้องสร้างเด็คและไม่ต้องจั่วให้ออก
export const DUMMY_ID = "__dummy__";

const DUMMY_ART = "data:image/svg+xml;utf8," + encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='448'><defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#475569'/><stop offset='1' stop-color='#1e293b'/></linearGradient></defs><rect width='320' height='448' fill='url(#g)'/><rect x='150' y='250' width='20' height='150' rx='6' fill='#a16207'/><rect x='70' y='180' width='180' height='22' rx='10' fill='#ca8a04'/><circle cx='160' cy='130' r='56' fill='#fde68a' stroke='#a16207' stroke-width='6'/><circle cx='140' cy='122' r='7' fill='#1e293b'/><circle cx='180' cy='122' r='7' fill='#1e293b'/><path d='M138 152 q22 18 44 0' stroke='#1e293b' stroke-width='6' fill='none' stroke-linecap='round'/><circle cx='160' cy='380' r='44' fill='#92400e'/></svg>`
);

export function makeDummyCard(flagId: string): Card {
  return {
    id: DUMMY_ID, name: "ตุ๊กตาซ้อม", image: DUMMY_ART, flagId, type: "Monster", size: 1,
    power: 5000, defense: 5000, critical: 1, callCost: 0, callCostType: "Gauge",
    customText: "ตุ๊กตาสำหรับทดสอบการ์ด (ไม่มีความสามารถ)", autoSkills: [], attribute: "Dummy",
  };
}

const newDummyUnit = (position: number): FieldCard => ({
  uid: uid(), cardId: DUMMY_ID, position, state: "stand",
  tempPower: 0, tempCritical: 0, tempDefense: 0, attacks: 0, soul: [],
});

// การ์ดทั้งหมดที่เกมต้องรู้จักในฉากทดสอบ: คลังจริง แต่ใช้ "ฉบับร่างที่กำลังแก้" ของการ์ดที่ทดสอบแทนฉบับที่บันทึกไว้
export function mergeTestCards(card: Card, flagId: string): Card[] {
  const base = getCards().filter(c => c.id !== card.id && c.id !== DUMMY_ID);
  return [...base, card, makeDummyCard(flagId)];
}

export interface TestScene { state: GameState; deck: Deck; extraCards: Card[]; flagId: string }

export function buildTestScene(card: Card, flags: Flag[], rules: RuleSet = DEFAULT_RULES): TestScene {
  const flag = flags.find(f => f.id === card.flagId) ?? flags[0];
  const flagId = flag?.id ?? card.flagId;
  const all = mergeTestCards(card, flagId);
  setCardCache(all);
  setCardSizeCache(all);
  const dummy = makeDummyCard(flagId);

  const hostDeck: Deck = { id: "__test_host", name: "ทดสอบการ์ด", flagId, cardIds: Array(40).fill(card.id), buddyId: null };
  const guestDeck: Deck = { id: "__test_guest", name: "ตุ๊กตาซ้อม", flagId, cardIds: Array(40).fill(DUMMY_ID), buddyId: null };
  const g = createInitialState(hostDeck, guestDeck, flag, flag, all, { ...DEFAULT_RULES, ...rules, firstPlayer: "host" });

  g.mulligan = { host: true, guest: true };
  g.firstPlayer = "host";
  g.currentTurn = "host";
  g.turn = 3; // พ้นเทิร์นแรก จึงไม่ติดข้อจำกัดการโจมตีเทิร์นแรก
  g.attacksThisTurn = 0;
  g.phase = card.type === "Impact" || card.monsterImpact ? "final" : "main";
  g.battle = null; g.moveWindow = null; g.spellWindow = null;
  g.winner = null;
  g.fx = []; // ไม่เล่นอนิเมชันค้างจากการสร้างฉาก

  g.host.hand = [card.id];
  g.host.deck = Array(40).fill(card.id); // จั่วเพิ่มได้ใบเดิมเสมอ
  g.host.gaugePile = Array(10).fill(DUMMY_ID); g.host.gauge = 10;
  g.guest.hand = [];
  g.guest.deck = Array(40).fill(DUMMY_ID);
  g.guest.gaugePile = Array(10).fill(DUMMY_ID); g.guest.gauge = 10;
  g.guest.monsters = [newDummyUnit(1)];
  g.host.monsters = []; g.host.item = null; g.host.setZone = []; g.host.dropZone = [];
  g.guest.item = null; g.guest.setZone = []; g.guest.dropZone = [];
  g.log = [`โหมดทดสอบการ์ด "${card.name}" — การ์ดอยู่ในมือแล้ว เกจ 10 ศัตรูมีตุ๊กตา 1 ตัวที่ช่องกลาง (Sandbox เปิดอยู่ ปรับอะไรก็ได้)`];
  g.rev = 0;
  return { state: g, deck: hostDeck, extraCards: [card, dummy], flagId };
}

/* ---------- ปุ่มช่วยในโหมดทดสอบ (ฟังก์ชันบริสุทธิ์ คืนสถานะใหม่) ---------- */
export function testAddCopy(state: GameState, cardId: string): GameState {
  const g = structuredClone(state);
  g.host.hand.push(cardId);
  g.log = [...g.log, "[ทดสอบ] เพิ่มการ์ดเข้ามือ 1 ใบ"].slice(-80);
  return g;
}

export function testAddDummy(state: GameState): Result {
  const free = [1, 0, 2].find(pos => !state.guest.monsters.some(m => m.position === pos));
  if (free === undefined) return { state, ok: false, msg: "ช่องมอนสเตอร์ฝั่งศัตรูเต็มแล้ว (3 ช่อง)" };
  const g = structuredClone(state);
  g.guest.monsters.push(newDummyUnit(free));
  g.log = [...g.log, "[ทดสอบ] เพิ่มตุ๊กตาศัตรู 1 ตัว"].slice(-80);
  return { state: g, ok: true, msg: "เพิ่มตุ๊กตาแล้ว" };
}

export function testRefill(state: GameState): GameState {
  const g = structuredClone(state);
  (["host", "guest"] as const).forEach(side => {
    g[side].gaugePile = Array(10).fill(DUMMY_ID); g[side].gauge = 10;
    g[side].life = Math.max(g[side].life, 10);
  });
  g.log = [...g.log, "[ทดสอบ] เติมเกจ 10 และ Life 10 ให้ทั้งสองฝั่ง"].slice(-80);
  return g;
}

// ให้ตุ๊กตาโจมตีเรา: ใช้ทดสอบ Counter / Counter 【Act】 / การป้องกัน (ตี Flag เรา หรือมอนสเตอร์ช่องกลางถ้ามี)
export function testEnemyAttack(state: GameState): Result {
  const dummy = state.guest.monsters.find(m => m.cardId === DUMMY_ID) ?? state.guest.monsters[0];
  if (!dummy) return { state, ok: false, msg: "ฝั่งศัตรูไม่มีมอนสเตอร์ให้โจมตี กด \"+ ตุ๊กตา\" ก่อน" };
  const g = structuredClone(state);
  g.currentTurn = "guest";
  g.phase = g.rules.useAttackPhase ? "attack" : "main";
  g.attacksThisTurn = 0; g.moveWindow = null; g.battle = null; g.spellWindow = null;
  g.guest.monsters.forEach(m => { m.state = "stand"; m.attacks = 0; });
  const center = g.host.monsters.find(m => m.position === 1) ?? g.host.monsters[0];
  const target = center ? { kind: "monster" as const, position: center.position } : { kind: "fighter" as const };
  const r = declareAttack(g, "guest", dummy.uid, target);
  return r.ok ? r : { state, ok: false, msg: r.msg };
}

// ตาของศัตรูในโหมดทดสอบ: ข้ามเฟสทั้งหมดเงียบ ๆ แล้วคืนตาให้เรา (ตุ๊กตาไม่ทำอะไร)
export function idleEnemyStep(s: GameState): GameState {
  if (s.currentTurn !== "guest" || s.winner) return s;
  if (s.phase === "draw") { const r = drawPhase(s, "guest"); return r.ok ? r.state : endTurn(s); }
  if (s.phase === "charge") { const r = chargeAndDraw(s, "guest", null); return r.ok ? r.state : endTurn(s); }
  return endTurn(s);
}
