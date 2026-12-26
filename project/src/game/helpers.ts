import type { Flag, Card, AutoSkill, AutoEffect, SkillCond } from "@/types";
import { getCustomKeywords, lookupFlag } from "@/storage";
import { parseTypeFilter, isOptionalSkill, TRIGGER_LABELS, COND_KIND_LABELS, COUNTER_LABELS, callCostLabel, canTransform, transformCostLabel, condBuffAmounts, SOUL_GRANT_KEYWORDS, isMonsterImpact, impactCastCondText } from "@/types";
import { KEYWORD_DEFS } from "@/game/keywords";

export function getFlagColor(flag?: Flag | null): string {
  return flag?.color || "#0891b2";
}

export function clampColor(hex: string): string {
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  return "#0891b2";
}

const KEYWORDS: Record<string, string> = {
  penetrate: "Penetrate",
  doubleAttack: "Double Attack",
  tripleAttack: "Triple Attack",
  quadrupleAttack: "Quadruple Attack",
  hextupleAttack: "Hextuple Attack",
  soulguard: "Soulguard",
  lifelink: "Lifelink",
  set: "Set",
  move: "Move",
  lgndCrossnize: "LGND-Crossnize",
  counterattack: "Counterattack",
  ignoreCenter: "Ignore Center",
  indestructibleBattle: "Battle Proof",
  cannotLose: "ไม่แพ้ด้วยอะไรทั้งสิ้น",
  indestructible: "ไม่สามารถถูกทำลายจากความสามารถของการ์ดคู่แข่งได้",
  unnullifiable: "ไม่สามารถถูกยกเลิกความสามารถได้",
};

const FILTER_TH: Record<string, string> = { Monster: "มอนสเตอร์", Spell: "เวท", Item: "ไอเทม", Impact: "Impact" };
const filterText = (f?: string) => {
  const kinds = parseTypeFilter(f);
  return kinds.length === 0 ? "การ์ด" : `การ์ด${kinds.map(k => FILTER_TH[k] ?? k).join("/")}`; // เลือกหลายชนิด = "การ์ดมอนสเตอร์/เวท"
};

export function effectText(e: AutoEffect): string {
  const v = e.value;
  switch (e.type) {
    case "draw": return `จั่วการ์ด ${v} ใบ`;
    case "addGauge": return `Charge ${v} ใบ (เด็ค→เกจ)`;
    case "addLife": return `ฟื้น Life ${v}`;
    case "reduceLife": return `ทำดาเมจ ${v} ใส่ผู้เล่นศัตรู`;
    case "destroyOpponentMonster": return `ทำลายมอนสเตอร์ศัตรู ${v} ตัว`;
    case "destroyDefenseLE": return `ทำลายมอนสเตอร์ศัตรู ${Math.max(1, Math.floor(e.destroyCount ?? 1))} ตัวที่มี Defense ${v} หรือต่ำกว่า`;
    case "destroyWeaker": {
      const names: Record<string, string> = { power: "Power", critical: "Critical", defense: "Defense" };
      const stats = (e.cmpStats && e.cmpStats.length ? e.cmpStats : ["power"]).map(k => names[k]);
      const joiner = e.cmpMode === "any" ? " หรือ " : " และ ";
      const ref = (e.refName ?? "").trim();
      const pk = Math.max(0, Math.floor(e.lifePerKill ?? 0));
      const all = (e.destroyScope ?? (e.includeItem ? "all" : "monster")) === "all";
      return `ทำลาย${all ? "การ์ดทั้งหมด (มอนสเตอร์/ไอเทม/การ์ด Set)" : "มอนสเตอร์"}ของศัตรูทุกใบที่ ${stats.join(joiner)} น้อยกว่า${ref ? ` “${ref}” (ต้องอยู่ในสนามของเรา)` : "การ์ดใบนี้"}${pk > 0 ? ` แล้วทำดาเมจตรง ${pk} ต่อการ์ด 1 ใบที่ถูกทำลาย` : ""}`;
    }
    case "restOpponent": return `Rest มอนสเตอร์ศัตรู ${v} ตัว${e.noStand ? ` และการ์ดที่เลือกนั้นไม่สามารถ Stand ได้${e.noStandMode === "next" ? " (รวมช่วง Stand ของเทิร์นถัดไป)" : "ในเทิร์นนี้"}` : ""}`;
    case "opponentDiscard": return `ศัตรูทิ้งการ์ดในมือ ${v} ใบ`;
    case "recoverFromDrop": return `เก็บ${filterText(e.filter)}จากสุสานขึ้นมือ ${v} ใบ`;
    case "dropToDeckBottom": return `นำ${filterText(e.filter)}จากสุสาน${e.allCards ? "ทั้งหมด" : ` ${v} ใบ`}ใส่ใต้กองเด็ค${e.shuffleAfter ? " แล้วสับเด็ค" : ""}`;
    case "shuffleDeck": return "สับเด็ค";
    case "standSelf": return `Stand มอนสเตอร์ของเรา`;
    case "buffPower": return `Power +${v}`;
    case "buffCritical": return `Critical +${v}`;
    case "buffDefense": return `Defense +${v}`;
    case "multiAttack": return `โจมตีได้ ${v} ครั้งต่อเทิร์น`;
    case "negateAttack": return `ยกเลิกการโจมตีนั้น`;
    case "destroyAttacker": return `ทำลายผู้โจมตี`;
    case "restAttacker": return `Rest ผู้โจมตี`;
    case "addSoul": return `นำการ์ดบนเด็ค ${v} ใบเข้า Soul ของการ์ดนี้`;
    case "removeSoul": return `ถอด Soul ${v} ใบของการ์ดนี้ลงสุสาน`;
    case "callFromZone": {
      const zs = (e.callZones && e.callZones.length ? e.callZones : ["drop", "deck"]).map(z => (z === "drop" ? "สุสาน" : z === "hand" ? "มือ" : z === "gauge" ? "เกจ" : "เด็ค")).join("หรือ");
      const txt = (e.condText ?? "").trim();
      return `คอลมอนสเตอร์${txt ? `ที่มี${e.condMatch === "name" ? "ชื่อ" : "คุณสมบัติ"} “${txt}” ` : ""}จาก${zs}ลงสนาม ${v} ตัว${e.payCallCost ? " (จ่าย Call Cost)" : " (ไม่จ่าย Call Cost)"}${e.shuffleAfter && (!e.callZones || e.callZones.includes("deck")) ? " แล้วสับเด็ค" : ""}`;
    }
    case "equipItemFromZone": {
      const zs = (e.callZones && e.callZones.length ? e.callZones : ["hand", "drop", "deck"]).map(z => (z === "drop" ? "สุสาน" : z === "hand" ? "มือ" : z === "gauge" ? "เกจ" : "เด็ค")).join("หรือ");
      const txt = (e.condText ?? "").trim();
      return `ติดตั้งไอเทม${txt ? `ที่มี${e.condMatch === "name" ? "ชื่อ" : "คุณสมบัติ"} “${txt}” ` : ""}จาก${zs}เพิ่ม ${v} ใบ โดยไม่ทับไอเทมเดิม${e.payCallCost ? " (จ่าย Call Cost)" : " (ไม่จ่าย Call Cost)"}`;
    }
    case "protectDestroy": {
      const nm = (e.redName ?? "").split(",").map(x => x.trim()).filter(Boolean).map(x => `ชื่อ “${x}”`);
      const at = (e.redAttr ?? "").split(",").map(x => x.trim()).filter(Boolean).map(x => `คุณสมบัติ “${x}”`);
      const wd = (e.redWorlds ?? []).map(id => lookupFlag(id)?.name).filter(Boolean).map(x => `World “${x}”`);
      const w = [...nm, ...at, ...wd].join(" หรือ ") || "(ยังไม่ได้ใส่เงื่อนไข)";
      const sc = e.protectScope === "effect" ? "จากความสามารถ" : e.protectScope === "battle" ? "จากการต่อสู้" : "";
      return `ถ้าการ์ดนี้อยู่ในสนาม การ์ดของเราที่มี${w} จะไม่ถูกทำลาย${sc ? sc : ""}`;
    }
    case "damageShield": return `ขณะการ์ดนี้อยู่ในสนาม ความเสียหายที่เราได้รับลดลง ${v} หน่วย (ต่อครั้ง)`;
    case "damageCap": return `ขณะการ์ดนี้อยู่ในสนาม ความเสียหายที่เราได้รับลดลงเหลือไม่เกิน ${v} หน่วย (ต่อครั้ง)`;
    case "sweepAttack": return `ตอนโจมตี การ์ดนี้โจมตีมอนสเตอร์ทุกใบในสนามศัตรู (ทีละใบ) และโจมตีผู้เล่นศัตรูด้วย${e.requireLink ? " — ทำงานเฉพาะตอน Link Attack" : ""}`;
    case "extraItemSlot": return `ขณะการ์ดนี้อยู่ในสนาม ช่องไอเทมเพิ่มขึ้น ${v} ช่อง (ติดตั้งไอเทมได้ ${v + 1} ใบโดยไม่ทับของเดิม)`;
    case "sizeLimitUp": return `Size รวมสูงสุดของมอนสเตอร์ในสนามเราเพิ่มขึ้น ${v}`;
    case "setLimitUp": return `ช่อง Set เก็บการ์ดได้เพิ่มขึ้น ${v} ใบ`;
    case "buddyGiftUp": return `ตอน Buddy Call ได้ Life เพิ่มขึ้นอีก ${v}`;
    case "drawUp": return `Draw Phase จั่วเพิ่มขึ้น ${v} ใบ`;
    case "dropCallFree": {
      const w = e.dropCallTurns === "mine" ? "ตอนเริ่มเทิร์นของเรา" : e.dropCallTurns === "opp" ? "ตอนเริ่มเทิร์นของศัตรู" : "ตอนเริ่มเทิร์นของทุกฝ่าย";
      return `เมื่อการ์ดนี้อยู่ในสุสาน ${w} สามารถ Call การ์ดนี้ลงสนามโดยไม่จ่าย Call Cost ได้`;
    }
    case "reduceDamage": return `Counter: ลดความเสียหายที่ได้รับลง ${v} หน่วย (จากการโจมตีหรือเวทดาเมจที่ศัตรูใช้ตอนนี้)`;
    case "endOppPhase": return "จบเฟสปัจจุบันของคู่แข่ง (ถ้าเป็นเทิร์นของคู่แข่ง: Main → Attack · Attack → Final · Final → จบเทิร์น)";
    case "requireAttacks": return `ถ้า${e.attackBy === "self" ? "เรา" : "คู่แข่ง"}โจมตีไปแล้ว ${v} ครั้งขึ้นไปในเทิร์นนี้ จึงทำความสามารถถัดไปได้`;
    case "requireOnField": {
      const nm = (e.refName ?? "").split(",").map(x => x.trim()).filter(Boolean);
      const zt = (e.reqZones && e.reqZones.length ? e.reqZones : ["field"]).map(z => z === "field" ? "สนาม" : z === "hand" ? "มือ" : "สุสาน").join("หรือ");
      return nm.length ? `ถ้าเรามี ${nm.map(x => `“${x}”`).join(" และ ")} ใน${zt} จึงทำความสามารถถัดไปได้` : "เงื่อนไข: (ยังไม่ได้ใส่ชื่อการ์ด)";
    }
    case "searchToHand": {
      const nm = (e.refName ?? "").trim();
      const zs: string[] = e.fromZones && e.fromZones.length ? e.fromZones : e.fromZone === "dropDeck" ? ["drop", "deck"] : e.fromZone === "drop" ? ["drop"] : ["deck"];
      const z = (["drop", "deck", "gauge"] as const).filter(x => zs.includes(x)).map(x => (x === "drop" ? "สุสาน" : x === "deck" ? "กองเด็ค" : "เกจ")).join("หรือ");
      const ty = e.filter && e.filter !== "any" ? e.filter : "";
      return `ค้นการ์ด${ty ? ` ${ty}` : ""}${nm ? ` ชื่อ “${nm}”` : ""} ${v} ใบจาก${z} แล้วเลือกขึ้นมือ${zs.includes("deck") ? " (สับเด็คหลังค้น)" : ""}`;
    }
    case "namedToHand": {
      const nm = (e.refName ?? "").trim();
      const zs: string[] = e.fromZones && e.fromZones.length ? e.fromZones : e.fromZone === "deck" ? ["deck"] : e.fromZone === "dropDeck" ? ["drop", "deck"] : ["drop"];
      const z = (["drop", "deck", "gauge"] as const).filter(x => zs.includes(x)).map(x => (x === "drop" ? "สุสาน" : x === "deck" ? "กองเด็ค" : "เกจ")).join("หรือ");
      return `นำการ์ด${nm ? ` “${nm}”` : "ที่กำหนด"} ${v} ใบจาก${z}ขึ้นมือ${zs.includes("deck") ? " (ถ้าค้นจากเด็คจะสับเด็ค)" : ""}`;
    }
    case "chooseAddSoul": {
      const src = e.soulSrc === "deck" ? "บนกองเด็ค" : e.soulSrc === "hand" ? "มือ" : e.soulSrc === "handDrop" ? "มือหรือสุสาน" : "สุสาน";
      return `เลือกการ์ดบนสนามของเรา 1 ใบ แล้วนำ${e.soulSrc === "deck" ? "" : filterText(e.filter)} ${v} ใบจาก${src}เข้า Soul ของการ์ดที่เลือก`;
    }
    case "dropToSoul": return `นำ${filterText(e.filter)} ${v} ใบจากสุสานเข้า Soul`;
    case "soulToHand": return `ถอด Soul ${v} ใบของการ์ดนี้ขึ้นมือ`;
    case "bounceOpponentMonster": return `ดึงมอนสเตอร์ศัตรู ${v} ตัวกลับมือ`;
    case "opponentMonsterToDrop": return `ส่งมอนสเตอร์ศัตรู ${v} ตัวลงสุสาน (ไม่นับเป็นการทำลาย)`;
    case "opponentMonsterToDeck": return `ใส่มอนสเตอร์ศัตรู ${v} ตัวกลับบนกองเด็ค`;
    case "nullifyOpponentMonster": return `ยกเลิกความสามารถ (Nullify) ของมอนสเตอร์ศัตรู ${v} ตัว จนจบเทิร์น${e.noStand ? ` และการ์ดที่เลือกนั้นไม่สามารถ Stand ได้${e.noStandMode === "next" ? " (รวมช่วง Stand ของเทิร์นถัดไป)" : "ในเทิร์นนี้"}` : ""}`;
    case "noStandOpponentMonster": return `มอนสเตอร์ศัตรู ${v} ตัวที่เลือกไม่สามารถ Stand ได้${e.noStandMode === "next" ? " (รวมช่วง Stand ของเทิร์นถัดไป)" : "ในเทิร์นนี้"}`;
    case "powerPerSoul": return `Power +${v} ต่อการ์ด 1 ใบใน Soul`;
    case "criticalPerSoul": return `Critical +${v} ต่อการ์ด 1 ใบใน Soul`;
    case "selfToSoul": {
      const need = (e.condText ?? "").trim();
      return `นำการ์ดใบนี้เข้า Soul ของการ์ดอื่นบนสนามของเรา${need ? `ที่มี${e.condMatch === "name" ? "ชื่อ" : "คุณสมบัติ"} “${need}”` : ""}`;
    }
    case "handBuff": {
      const amt = condBuffAmounts(e);
      const gain = [amt.power ? `Power ${amt.power > 0 ? "+" : ""}${amt.power}` : "", amt.critical ? `Critical ${amt.critical > 0 ? "+" : ""}${amt.critical}` : "", amt.defense ? `Defense ${amt.defense > 0 ? "+" : ""}${amt.defense}` : "", amt.size ? `Size ${amt.size > 0 ? "+" : ""}${amt.size}` : ""].filter(Boolean).join(" ") || "บัฟ";
      const need = (e.condText ?? "").trim();
      const who = need ? `ที่มี${e.condMatch === "name" ? "ชื่อ" : "คุณสมบัติ"} “${need}”` : "ทุกใบ";
      return `การ์ดบนมือของเรา${who} ได้รับ ${gain}${e.handOnly ? " (เฉพาะตอนอยู่บนมือ)" : " (คงอยู่หลังลงสนามตราบที่การ์ดนี้ยังอยู่บนสนาม)"}`;
    }
    case "soulGrant": {
      const tn = (e.targetName ?? "").trim();
      return `ถ้าการ์ดใบนี้อยู่ใน Soul ของการ์ด${tn ? `ที่ชื่อหรือคุณสมบัติ “${tn}”` : "ใบใดก็ได้"} การ์ดนั้นจะได้รับความสามารถทั้งหมดของการ์ดใบนี้`;
    }
    case "soulCond": {
      const x = Math.max(1, Math.floor(e.value) || 1);
      const txt = (e.condText ?? "").trim();
      const kind = e.condMatch === "name" ? "ชื่อ" : "คุณสมบัติ";
      const kws = (e.grantKw ?? []).map(t => SOUL_GRANT_KEYWORDS.find(k => k.value === t)?.label ?? String(t));
      const gain = [e.bPower ? `Power +${e.bPower}` : "", e.bCritical ? `Critical +${e.bCritical}` : "", e.bDefense ? `Defense +${e.bDefense}` : ""].filter(Boolean).join(" และ ");
      const per = e.perSoul ? " ต่อการ์ด 1 ใบใน Soul" : "";
      const gainAll = [gain ? gain + per : "", ...kws].filter(Boolean).join(" และ ") || "บัฟ";
      const tt = (e.targetText ?? "").trim();
      const who = tt ? `การ์ดของเราที่มี${e.targetMatch === "name" ? "ชื่อ" : "คุณสมบัติ"} “${tt}”${e.includeSelf ? " (รวมใบนี้)" : ""}` : "การ์ดนี้";
      const cond = e.perSoul && x === 1 ? "" : `ถ้าใน Soul ของการ์ดนี้มีการ์ด ${txt ? `ที่มี${kind} “${txt}” ` : ""}${x} ใบขึ้นไป `;
      return `${cond}${who} ได้รับ ${gainAll}`;
    }
    case "condBuff": {
      const amt = condBuffAmounts(e);
      const sg = (n: number) => (n > 0 ? `+${n}` : `${n}`);
      const gain = [amt.power ? `Power ${sg(amt.power)}` : "", amt.critical ? `Critical ${sg(amt.critical)}` : "", amt.defense ? `Defense ${sg(amt.defense)}` : "", amt.size ? `Size ${amt.size > 0 ? "+" : ""}${amt.size}` : ""].filter(Boolean).join(" และ ") || "บัฟ";
      const where = e.condWhere === "opponent" ? "ฝั่งศัตรู" : e.condWhere === "any" ? "ทั้งสองฝั่ง" : "ของเรา";
      const kind = e.condMatch === "name" ? "ชื่อ" : "คุณสมบัติ";
      const need = (e.condText ?? "").trim();
      const tn = (e.targetName ?? "").trim();
      const cond = (e.calledDistinct ?? 0) > 0
        ? `เมื่อเราคอลการ์ดที่มี${kind} “${need}” ครบ ${e.calledDistinct} ใบ (ไม่ซ้ำกัน) ในเกมนี้ `
        : need ? `ถ้าในสนาม${where}มีการ์ดใบอื่นที่มี${kind} “${need}” ` : "";
      const attrTxt = (e.targetAttr ?? "").trim();
      const whoTxt = e.targetOpp ? "ของศัตรู" : "ของเรา";
      const target = e.targetOpp || attrTxt ? `มอนสเตอร์${attrTxt ? `ที่มีคุณสมบัติ “${attrTxt}” ` : ""}${whoTxt}${attrTxt ? "ทุกใบ" : "ทุกใบ"}` : e.targetAll ? "มอนสเตอร์ของเราทุกใบ" : tn ? (e.includeSelf ? `การ์ดใบนี้และการ์ดชื่อ “${tn}” ของเรา` : `การ์ดชื่อ “${tn}” ของเรา`) : "การ์ดใบนี้";
      const gainKws = (e.grantKw ?? []).map(t => SOUL_GRANT_KEYWORDS.find(k => k.value === t)?.label ?? String(t));
      const hasStat = !!(amt.power || amt.critical || amt.defense || amt.size);
      const gainAll = [...(hasStat || gainKws.length === 0 ? [gain] : []), ...gainKws].join(" และ ");
      return `${cond}${target}ได้รับ ${gainAll}`;
    }
    case "chooseRemoveSoul": return `เลือกการ์ดของเรา 1 ใบ ถอด Soul ${v} ใบ (ถ้าถอดได้ จึงทำต่อ)`;
    case "destroyOpponentSet": return `ทำลายการ์ด Set ของศัตรู ${v} ใบ`;
    case "negateSpell": return `ยกเลิกเวทที่ศัตรูกำลังร่าย`;
    case "callCostReduce": {
      const nm = (e.redName ?? "").split(",").map(x => x.trim()).filter(Boolean).map(x => `ชื่อ “${x}”`);
      const at = (e.redAttr ?? "").split(",").map(x => x.trim()).filter(Boolean).map(x => `คุณสมบัติ “${x}”`);
      const w = [...nm, ...at].join(" หรือ ") || "(ยังไม่ได้ใส่เงื่อนไข)";
      return `ถ้ามีการ์ด${w} อยู่ในสนาม Call Cost ของการ์ดนี้ลดลง ${v} หน่วย`;
    }
    case "nullifyProofSelf": return `ความสามารถนี้ไม่สามารถถูกยกเลิกด้วยความสามารถได้`;
    case "callCostAura": {
      const nm = (e.redName ?? "").split(",").map(x => x.trim()).filter(Boolean).map(x => `ชื่อ “${x}”`);
      const at = (e.redAttr ?? "").split(",").map(x => x.trim()).filter(Boolean).map(x => `คุณสมบัติ “${x}”`);
      const w = [...nm, ...at].join(" หรือ ") || "(ยังไม่ได้ใส่เงื่อนไข)";
      return `ถ้าการ์ดนี้อยู่ในสนาม Call Cost ของการ์ดที่มี${w} ลดลง ${v} หน่วย`;
    }
    case "callSelf": return `คอลการ์ดใบนี้ลงช่องใดก็ได้${e.callOver ? ` (ทับมอนสเตอร์บนสนามได้ — ใบเดิม${e.callOverTo === "soul" ? "เข้า Soul ของการ์ดนี้" : "ลงสุสาน"})` : ""} (${e.payCallCost ? "จ่าย Call Cost" : "ไม่ต้องจ่าย Call Cost"})`;
    case "lookTop": {
      const opts: string[] = [];
      if ((e.toHand ?? 0) > 0) opts.push(`ขึ้นมือ ${e.toHand} ใบ`);
      if ((e.toDrop ?? 0) > 0) opts.push(`ลงดรอป ${e.toDrop} ใบ`);
      if ((e.toBottom ?? 0) > 0) opts.push(`ใส่ใต้สุดของกอง ${e.toBottom} ใบ`);
      return `ดูการ์ด ${v} ใบจากบนสุดของกอง${opts.length ? ` แล้วเลือก: ${opts.join(" / ")}` : ""}`;
    }
    case "kw": return e.name ?? "คีย์เวิร์ด";
    default: return KEYWORDS[e.type] ?? e.type;
  }
}

// สร้างข้อความสกิลอัตโนมัติสำหรับแสดงบนการ์ด (คนสร้างการ์ดไม่ต้องพิมพ์เอง)
// ข้อความอธิบายตัวกรองเหตุการณ์ + เงื่อนไขเพิ่มเติมของสกิล (แสดงบนการ์ด / หน้าต่าง Inspect)
const OP_SYMBOL: Record<string, string> = { gte: "≥", lte: "≤", eq: "=" };
export function condText(c: SkillCond): string {
  const label = COND_KIND_LABELS.find(k => k.value === c.kind)?.label ?? c.kind;
  const op = OP_SYMBOL[c.op ?? "gte"];
  if (c.kind === "myTurn") return c.value >= 1 ? "เป็นเทิร์นของเรา" : "เป็นเทิร์นของศัตรู";
  if (c.kind === "selfState") return c.value >= 1 ? "การ์ดนี้ Stand อยู่" : "การ์ดนี้ Rest อยู่";
  if (c.kind === "buddyCalled") return c.value >= 1 ? "คอล Buddy แล้ว" : "ยังไม่ได้คอล Buddy";
  if (c.kind === "counter") {
    const nm = COUNTER_LABELS.find(k => k.value === (c.counter ?? "atk"))?.label ?? "";
    return `${nm}${c.scope === "game" ? "ทั้งเกม" : "ในเทิร์นนี้"} ${op} ${c.value} ครั้ง`;
  }
  if (c.kind === "dropHas" || c.kind === "handHas") {
    const t = (c.text ?? "").trim();
    return `${c.kind === "dropHas" ? "สุสาน" : "มือ"}ของเรามีการ์ด${t ? `${c.match === "name" ? "ชื่อ" : "คุณสมบัติ"} “${t}”` : ""} ${op} ${c.value} ใบ`;
  }
  if (c.kind === "fieldHas") {
    const who = c.where === "opponent" ? "ของศัตรู" : c.where === "any" ? "ของทั้งสองฝ่าย" : "ของเรา";
    const t = (c.text ?? "").trim();
    return `สนาม${who}มีการ์ด${t ? `${c.match === "name" ? "ชื่อ" : "คุณสมบัติ"} “${t}”` : ""} ${op} ${c.value} ใบ`;
  }
  return `${label.replace(/ \(.*\)$/, "")} ${op} ${c.value}`;
}
export function gateText(sk: AutoSkill): string {
  const parts: string[] = [];
  const ev = sk.event;
  if (ev && (ev.cardType && ev.cardType !== "any" || (ev.text ?? "").trim())) {
    const tn: Record<string, string> = { Spell: "เวท", Impact: "Impact", Monster: "มอนสเตอร์", Item: "ไอเทม" };
    const t = (ev.text ?? "").trim();
    parts.push(`เฉพาะ${ev.cardType && ev.cardType !== "any" ? tn[ev.cardType] : "การ์ด"}${t ? `ที่มี${ev.match === "name" ? "ชื่อ" : "คุณสมบัติ"} “${t}”` : ""}`);
  }
  (sk.when ?? []).forEach(c => parts.push(condText(c)));
  return parts.length ? `[${parts.join(" และ ")}] ` : "";
}

export function skillLines(card: Card): string[] {
  const lines: string[] = [];
  if (card.limitPerTurn && card.limitPerTurn > 0) lines.push(`ใช้ได้ ${Math.floor(card.limitPerTurn)} ครั้งต่อเทิร์น (นับรวมการ์ดชื่อเดียวกัน)`);
  const req = (card.callRequires ?? []).map(n => n.trim()).filter(Boolean);
  if (req.length > 0) lines.push(`【เงื่อนไขการลง】ต้องมี ${req.map(n => `“${n}”`).join(" และ ")} บนสนามก่อน เมื่อลงแล้วนำการ์ดเหล่านั้นเข้า Soul`);
  const choiceSeen: Record<string, number> = {}; // กลุ่มตัวเลือก: นับลำดับในกลุ่ม (①②③...)
  const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"];
  card.autoSkills?.forEach(sk => {
    const allKeywords = sk.effects.every(e => e.type in KEYWORDS || e.type === "kw");
    // การ์ดเก่าที่ใส่คีย์เวิร์ดไว้ก่อนมีช่องคำอธิบาย: ดึงคำอธิบายล่าสุดจากคีย์เวิร์ดที่บันทึกไว้ตามชื่อ
    const help = (sk.help ?? (sk.name ? getCustomKeywords().find(k => k.name === sk.name)?.help : undefined))?.trim();
    if ((sk.trigger === "continuous" || sk.trigger === "onAttack") && allKeywords) {
      // แสดงเป็นป้ายแดงแทน — แต่ถ้ามีคำอธิบายเพิ่มเติม ให้แสดงเป็นบรรทัดข้อความด้วย
      if (help) lines.push(sk.name ? `【${sk.name}】${help}`  : help);
      if (sk.nullifyProof) lines.push(`${sk.effects.map(e => effectText(e)).join("、")}: ความสามารถนี้ไม่สามารถถูกยกเลิกได้`);
      return;
    }
    const trig = TRIGGER_LABELS.find(t => t.value === sk.trigger)?.label.replace(/ \(.*\)$/, "") ?? sk.trigger;
    const timing = (sk.trigger === "onCounter" || sk.trigger === "onCounterAct")
      ? ((sk.timing ?? "attack") === "any" ? " (ตอนศัตรูโจมตีหรือร่ายเวท)" : (sk.timing ?? "attack") === "cast" ? " (ตอนศัตรูร่ายเวท)" : " (ตอนศัตรูโจมตี)")
      : "";
    const costParts: string[] = [];
    if ((sk.trigger === "onCounter" || sk.trigger === "onCounterAct" || sk.trigger === "onAct") && sk.cost) {
      if ((sk.cost.gauge ?? 0) > 0) costParts.push(`เกจ ${sk.cost.gauge}`);
      if ((sk.cost.life ?? 0) > 0) costParts.push(`Life ${sk.cost.life}`);
      if ((sk.cost.deckToDrop ?? 0) > 0) costParts.push(`ทิ้งการ์ดบนเด็ค ${sk.cost.deckToDrop} ใบ`);
      if ((sk.cost.handToDrop ?? 0) > 0) costParts.push(`ทิ้งการ์ดบนมือ ${sk.cost.handToDrop} ใบ`);
      if (sk.cost.restSelf) costParts.push("Rest การ์ดนี้");
    }
    const costStr = costParts.length ? `[จ่าย ${costParts.join(" + ")}] ` : "";
    const usesStr = (sk.trigger === "onCounterAct" || sk.trigger === "onAct") && sk.maxPerTurn !== undefined && sk.maxPerTurn !== 1
      ? (sk.maxPerTurn <= 0 ? "[ใช้ได้ไม่จำกัดครั้งต่อเทิร์น] " : `[ใช้ได้ ${Math.floor(sk.maxPerTurn)} ครั้งต่อเทิร์น] `) : "";
    const proofStr = (sk.nullifyProof ? " (ความสามารถนี้ไม่สามารถถูกยกเลิกได้)" : "") + (isOptionalSkill(sk) ? " (ไม่บังคับ — เลือกใช้เองภายหลัง)" : "");
    const body = gateText(sk) + usesStr + costStr + sk.effects.map(e => effectText(e) + (e.type === "condBuff" && sk.trigger !== "continuous" ? " จนจบเทิร์น" : "")).join("、");
    const helpStr = (help ? ` — ${help}` : "") + proofStr;
    let line = sk.name
      ? `【${sk.name}】${sk.trigger === "continuous" ? "" : `${trig}${timing}: `}${body}${helpStr}`
      : `【${trig}】${timing ? timing.trim() + " " : ""}${body}${helpStr}`;
    if (sk.choiceGroup !== undefined) {
      // สกิลในกลุ่มตัวเลือก: ขึ้นหัวข้อ "เลือกใช้ 1 อย่าง" ก่อนตัวเลือกแรกของกลุ่ม
      const key = `${sk.trigger}:${sk.choiceGroup}`;
      const idx = choiceSeen[key] ?? 0;
      choiceSeen[key] = idx + 1;
      const members = card.autoSkills!.filter(x => x.trigger === sk.trigger && x.choiceGroup === sk.choiceGroup);
      if (members.length > 1) {
        if (idx === 0) lines.push(`【${trig}】เลือกใช้ความสามารถ 1 อย่างจากต่อไปนี้:`);
        const label = sk.choiceLabel?.trim();
        const bodyOnly = line.replace(/^【[^】]*】\s*/, "");
        line = `${CIRCLED[idx] ?? `(${idx + 1})`} ${label ? `${label}: ` : ""}${bodyOnly}`;
      }
    }
    lines.push(line);
  });
  return lines;
}

// ป้ายคีย์เวิร์ดสีแดง (Penetrate, Move, Soulguard ฯลฯ)
export function keywordBadges(card: Card): string[] {
  const out: string[] = [];
  card.autoSkills?.forEach(sk => {
    if (sk.name && !out.includes(sk.name)) out.push(sk.name); // คีย์เวิร์ดกำหนดเอง
    if (sk.trigger !== "continuous" && sk.trigger !== "onAttack") return;
    sk.effects.forEach(e => {
      const k = e.type === "kw" ? (e.name ?? "") : KEYWORDS[e.type];
      if (!k) return;
      const v = Math.max(1, Math.floor(e.value));
      // Lifelink แสดงค่าดาเมจเสมอ (Soulguard ถอด Soul 1 ใบเสมอ จึงไม่มีตัวเลข)
      const label = e.type === "lifelink" ? `${k} ${v}` : k;
      if (!out.includes(label)) out.push(label);
    });
  });
  return out;
}

// ข้อความ Call Cost บนการ์ด
export function costText(card: Card): string {
  const parts: string[] = [];
  if (card.callCost > 0 || (card.callCostExtra ?? 0) > 0 || card.type === "Monster") parts.push(`จ่าย ${callCostLabel(card)}`);
  { const ic = impactCastCondText(card); if (ic) parts.push(`[เงื่อนไขการร่าย] ${ic}`); }
  if (isMonsterImpact(card)) parts.push(`[มอนสเตอร์ไม้ตาย] ลงสนามได้เฉพาะ Impact Call ใน Final Phase (เทิร์นละ 1 ใบ · นับเป็นการร่าย Impact) โจมตีได้ทั้งใน Attack Phase และ Final Phase`);
  if (canTransform(card)) parts.push(`[Transform] จ่าย ${transformCostLabel(card)} เพื่อแปลงเป็นไอเทม (ใช้ได้จากมือหรือบนสนาม)`);
  if (card.callSoulAny) parts.push(`Soul Charge กี่ใบก็ได้: ตอนลงสนาม นำการ์ดบนเด็คกี่ใบก็ได้${(card.callSoulMax ?? 0) > 0 ? ` (สูงสุด ${card.callSoulMax} ใบ)` : ""}เข้า Soul ของการ์ดนี้`);
  else if ((card.callSoulFromDeck ?? 0) > 0) parts.push(`นำการ์ดบนเด็ค ${card.callSoulFromDeck} ใบเข้า Soul ของการ์ดนี้`);
  return parts.join(" และ ");
}

export function hasCounter(card: Card): boolean {
  return !!card.autoSkills?.some(s => s.trigger === "onCounter" || s.trigger === "onCounterAct");
}

// เทมเพลตสกิลกดเพิ่มทีเดียว ทำให้ออกแบบการ์ดง่ายขึ้น
export const SKILL_TEMPLATES: { label: string; skill: AutoSkill }[] = [
  { label: "Penetrate", skill: { trigger: "continuous", effects: [{ type: "penetrate", value: 1 }] } },
  { label: "Double Attack", skill: { trigger: "continuous", effects: [{ type: "doubleAttack", value: 1 }] } },
  { label: "Triple Attack", skill: { trigger: "continuous", effects: [{ type: "tripleAttack", value: 1 }] } },
  { label: "LGND-Crossnize", skill: { trigger: "continuous", effects: [{ type: "lgndCrossnize", value: 1 }] } },
  { label: "Move", skill: { trigger: "continuous", effects: [{ type: "move", value: 1 }] } },
  { label: "Counterattack", skill: { trigger: "continuous", effects: [{ type: "counterattack", value: 1 }] } },
  { label: "ไม่สามารถถูกทำลายจากความสามารถของการ์ดคู่แข่งได้", skill: { trigger: "continuous", effects: [{ type: "indestructible", value: 1 }] } },
  { label: "ไม่สามารถถูกยกเลิกความสามารถได้", skill: { trigger: "continuous", effects: [{ type: "unnullifiable", value: 1 }] } },
  { label: "ตราบที่การ์ดนี้อยู่ในสนาม เราไม่แพ้ด้วยอะไรทั้งสิ้น", skill: { trigger: "continuous", effects: [{ type: "cannotLose", value: 1 }] } },
  { label: "Counter: ลดความเสียหายที่ได้รับ 2", skill: { trigger: "onCounter", effects: [{ type: "reduceDamage", value: 2 }] } },
  { label: "Counter: ถ้าคู่แข่งโจมตีแล้ว 2 ครั้งขึ้นไป → ลดความเสียหาย 2", skill: { trigger: "onCounter", timing: "attack", effects: [{ type: "requireAttacks", value: 2, attackBy: "opp" }, { type: "reduceDamage", value: 2 }] } },
  { label: "Counter: จบเฟสปัจจุบันของคู่แข่ง", skill: { trigger: "onCounter", timing: "any", effects: [{ type: "endOppPhase", value: 1 }] } },
  { label: "Soulguard", skill: { trigger: "continuous", effects: [{ type: "soulguard", value: 1 }] } },
  { label: "Lifelink 1 (ตายแล้วโดนดาเมจ)", skill: { trigger: "continuous", effects: [{ type: "lifelink", value: 1 }] } },
  { label: "ร่าย: ถ้ามีการ์ด X ในสนาม → เลือกการ์ดจากมือ/สุสานเข้า Soul 1", skill: { trigger: "onCast", effects: [{ type: "requireOnField", value: 1, refName: "" }, { type: "chooseAddSoul", value: 1, soulSrc: "handDrop" }] } },
  { label: "ร่าย: ค้นมอนสเตอร์จากเด็คขึ้นมือ 1", skill: { trigger: "onCast", effects: [{ type: "searchToHand", value: 1, filter: "Monster", fromZones: ["deck"] }] } },
  { label: "ร่าย: ค้นไอเทมจากเด็คขึ้นมือ 1", skill: { trigger: "onCast", effects: [{ type: "searchToHand", value: 1, filter: "Item", fromZones: ["deck"] }] } },
  { label: "ร่าย: ค้นเวทจากเด็คขึ้นมือ 1", skill: { trigger: "onCast", effects: [{ type: "searchToHand", value: 1, filter: "Spell", fromZones: ["deck"] }] } },
  { label: "ร่าย: นำการ์ด X จากเกจขึ้นมือ", skill: { trigger: "onCast", effects: [{ type: "namedToHand", value: 1, refName: "", fromZones: ["gauge"] }] } },
  { label: "ร่าย: นำการ์ด X จากสุสาน/เด็คขึ้นมือ", skill: { trigger: "onCast", effects: [{ type: "namedToHand", value: 1, refName: "", fromZone: "dropDeck" }] } },
  { label: "ร่าย: ถ้ามีการ์ด X (สนาม/มือ/สุสาน) → นำการ์ด X ขึ้นมือ", skill: { trigger: "onCast", effects: [{ type: "requireOnField", value: 1, refName: "", reqZones: ["field", "hand", "drop"] }, { type: "namedToHand", value: 1, refName: "", fromZone: "dropDeck" }] } },
  { label: "ต้นเทิร์น: สุสาน→Soul 1", skill: { trigger: "onTurnStart", effects: [{ type: "dropToSoul", value: 1 }] } },
  { label: "ลงสนาม: สุสาน→Soul 2", skill: { trigger: "onCall", effects: [{ type: "dropToSoul", value: 2 }] } },
  { label: "ร่าย: สุสาน→Soul ของ Soulguard 2", skill: { trigger: "onCast", effects: [{ type: "dropToSoul", value: 2 }] } },
  { label: "ร่าย: ดึงมอนสเตอร์ศัตรูกลับมือ", skill: { trigger: "onCast", effects: [{ type: "bounceOpponentMonster", value: 1 }] } },
  { label: "Soul 2 ใบขึ้นไป → Critical +1 และ Penetrate", skill: { trigger: "continuous", effects: [{ type: "soulCond", value: 2, bCritical: 1, grantKw: ["penetrate"] }] } },
  { label: "Power +1000 ต่อ Soul", skill: { trigger: "continuous", effects: [{ type: "powerPerSoul", value: 1000 }] } },
  { label: "ลงสนาม: จั่ว 1", skill: { trigger: "onCall", effects: [{ type: "draw", value: 1 }] } },
  { label: "ลงสนาม: Charge 1", skill: { trigger: "onCall", effects: [{ type: "addGauge", value: 1 }] } },
  { label: "ลงสนาม: ดาเมจ 1", skill: { trigger: "onCall", effects: [{ type: "reduceLife", value: 1 }] } },
  { label: "Transform เสร็จ: จั่ว 1", skill: { trigger: "onTransform", effects: [{ type: "draw", value: 1 }] } },
  { label: "Transform เสร็จ: Charge 1", skill: { trigger: "onTransform", effects: [{ type: "addGauge", value: 1 }] } },
  { label: "ถูกทำลาย: จั่ว 1", skill: { trigger: "onDestroyed", effects: [{ type: "draw", value: 1 }] } },
  { label: "โจมตี: Power +5000", skill: { trigger: "onAttack", effects: [{ type: "buffPower", value: 5000 }] } },
  { label: "Act: จ่ายเกจ 1 → จั่วการ์ด 1 ใบ", skill: { trigger: "onAct", cost: { gauge: 1 }, effects: [{ type: "draw", value: 1 }] } },
  { label: "Act: ถอด Soul 1 → บวก Power +5000 (เทิร์นนี้)", skill: { trigger: "onAct", effects: [{ type: "removeSoul", value: 1 }, { type: "buffPower", value: 5000 }] } },
  { label: "Act: Rest ตัวเอง → จั่วการ์ด 1 ใบ", skill: { trigger: "onAct", cost: { restSelf: true }, effects: [{ type: "draw", value: 1 }] } },
  { label: "Counter Act: Rest ตัวเอง → ยกเลิกการโจมตี", skill: { trigger: "onCounterAct", timing: "attack", cost: { restSelf: true }, effects: [{ type: "negateAttack", value: 1 }] } },
  { label: "Act: ทิ้งการ์ดบนมือ 1 ใบ → ทำลายมอนสเตอร์ศัตรู 1 ตัว", skill: { trigger: "onAct", cost: { handToDrop: 1 }, effects: [{ type: "destroyOpponentMonster", value: 1 }] } },
  { label: "Counter 【Act】: ถอด Soul 1 → Stand ตัวเอง", skill: { trigger: "onCounterAct", effects: [{ type: "removeSoul", value: 1 }, { type: "standSelf", value: 1 }] } },
  { label: "ร่าย: ดูกอง 3 ใบ เลือก 1 ขึ้นมือ", skill: { trigger: "onCast", effects: [{ type: "lookTop", value: 3, toHand: 1, toDrop: 0, toBottom: 0 }] } },
  { label: "ร่าย: ดูกอง 5 ใบ → 1 ขึ้นมือ / 1 ลงดรอป / 1 ใต้กอง", skill: { trigger: "onCast", effects: [{ type: "lookTop", value: 5, toHand: 1, toDrop: 1, toBottom: 1 }] } },
  { label: "ร่าย: เลือกการ์ดถอด Soul 1 → Life +2", skill: { trigger: "onCast", effects: [{ type: "chooseRemoveSoul", value: 1 }, { type: "addLife", value: 2 }] } },
  { label: "ร่าย: เลือกการ์ดถอด Soul 1 → Attack +5000", skill: { trigger: "onCast", effects: [{ type: "chooseRemoveSoul", value: 1 }, { type: "buffPower", value: 5000 }] } },
  { label: "ร่าย: เลือกการ์ดถอด Soul 1 → Defense +5000 / จั่ว 1", skill: { trigger: "onCast", effects: [{ type: "chooseRemoveSoul", value: 1 }, { type: "buffDefense", value: 5000 }, { type: "draw", value: 1 }] } },
  { label: "Counter: เลือกการ์ดถอด Soul 1 → ยกเลิกโจมตี", skill: { trigger: "onCounter", effects: [{ type: "chooseRemoveSoul", value: 1 }, { type: "negateAttack", value: 1 }] } },
  { label: "ร่าย: ถอด Soul 1 → Life +2", skill: { trigger: "onCast", effects: [{ type: "removeSoul", value: 1 }, { type: "addLife", value: 2 }] } },
  { label: "ร่าย: ถอด Soul 1 → Attack +5000", skill: { trigger: "onCast", effects: [{ type: "removeSoul", value: 1 }, { type: "buffPower", value: 5000 }] } },
  { label: "ร่าย: ถอด Soul 1 → Defense +5000", skill: { trigger: "onCast", effects: [{ type: "removeSoul", value: 1 }, { type: "buffDefense", value: 5000 }] } },
  { label: "ร่าย: ถอด Soul 1 → จั่ว 1", skill: { trigger: "onCast", effects: [{ type: "removeSoul", value: 1 }, { type: "draw", value: 1 }] } },
  { label: "เมื่อร่าย: มอนสเตอร์ศัตรูที่เลือกไม่สามารถ Stand ได้ (รวมช่วง Stand เทิร์นถัดไป)", skill: { trigger: "onCast", effects: [{ type: "noStandOpponentMonster", value: 1, noStandMode: "next" }] } },
  { label: "Counter 【Act】: Nullify มอนสเตอร์ศัตรู 1 ตัว และตัวที่เลือกไม่สามารถ Stand ได้ในเทิร์นนี้", skill: { trigger: "onCounterAct", effects: [{ type: "nullifyOpponentMonster", value: 1, noStand: true }] } },
  { label: "ถาวร: ขณะการ์ดนี้อยู่ในสนาม Call Cost ของการ์ดชื่อ X หรือคุณสมบัติ Y ลด 1", skill: { trigger: "continuous", effects: [{ type: "callCostAura", value: 1, redName: "", redAttr: "" }] } },
  { label: "ความสามารถนี้ไม่สามารถถูกยกเลิกด้วยความสามารถได้ (ทำเป็นสกิลเดี่ยว ใส่เอฟเฟกต์นี้ร่วมในสกิลไหนก็ได้)", skill: { trigger: "continuous", effects: [{ type: "nullifyProofSelf", value: 1 }] } },
  { label: "ถาวร (กัน Nullify): ขณะการ์ดนี้อยู่ในสนาม Call Cost ของการ์ดชื่อ X หรือคุณสมบัติ Y ลด 1 — ความสามารถนี้ไม่สามารถถูกยกเลิกด้วยความสามารถได้", skill: { trigger: "continuous", nullifyProof: true, effects: [{ type: "callCostAura", value: 1, redName: "", redAttr: "" }] } },
  { label: "ถาวร (กัน Nullify): ถ้ามีการ์ดชื่อ X หรือคุณสมบัติ Y ในสนาม Call Cost ของการ์ดนี้ลด 1 — ความสามารถนี้ไม่สามารถถูกยกเลิกด้วยความสามารถได้", skill: { trigger: "continuous", nullifyProof: true, effects: [{ type: "callCostReduce", value: 1, redName: "", redAttr: "" }] } },
  { label: "ถาวร: ถ้ามีการ์ดชื่อ X หรือคุณสมบัติ Y ในสนาม → Call Cost ลด 1", skill: { trigger: "continuous", effects: [{ type: "callCostReduce", value: 1, redName: "", redAttr: "" }] } },
  { label: "เมื่อการ์ดนี้ออกจาก Soul: คอลลงช่องใดก็ได้ (ไม่จ่าย Call Cost)", skill: { trigger: "onLeaveSoul", effects: [{ type: "callSelf", value: 1, payCallCost: false }] } },
  { label: "เมื่อการ์ดนี้ออกจาก Soul: คอลลงช่องใดก็ได้ (จ่าย Call Cost)", skill: { trigger: "onLeaveSoul", effects: [{ type: "callSelf", value: 1, payCallCost: true }] } },
  { label: "Counter: คอลการ์ดใบนี้จากมือ ทับมอนสเตอร์บนสนามได้ (ไม่จ่าย Call Cost)", skill: { trigger: "onCounter", timing: "any", effects: [{ type: "callSelf", value: 1, payCallCost: false, callOver: true, callOverTo: "drop" }] } },
  { label: "Counter: คอลการ์ดใบนี้จากมือ ทับมอนสเตอร์บนสนามได้ (จ่าย Call Cost)", skill: { trigger: "onCounter", timing: "any", effects: [{ type: "callSelf", value: 1, payCallCost: true, callOver: true, callOverTo: "drop" }] } },
  { label: "Counter: คอลการ์ดใบนี้จากมือลงช่องใดก็ได้ (ไม่จ่าย Call Cost)", skill: { trigger: "onCounter", timing: "any", effects: [{ type: "callSelf", value: 1, payCallCost: false }] } },
  { label: "Counter: คอลการ์ดใบนี้จากมือลงช่องใดก็ได้ (จ่าย Call Cost)", skill: { trigger: "onCounter", timing: "any", effects: [{ type: "callSelf", value: 1, payCallCost: true }] } },
  { label: "Counter: ยกเลิกเวทที่ศัตรูร่าย", skill: { trigger: "onCounter", timing: "cast", effects: [{ type: "negateSpell", value: 1 }] } },
  { label: "ถอด Soul → ดาเมจ 1", skill: { trigger: "onSoulRemoved", effects: [{ type: "reduceLife", value: 1 }] } },
  { label: "Buddy Call: จั่ว 1", skill: { trigger: "onBuddyCall", effects: [{ type: "draw", value: 1 }] } },
  { label: "Counter: ยกเลิกโจมตี", skill: { trigger: "onCounter", effects: [{ type: "negateAttack", value: 1 }] } },
  { label: "Counter: ทำลายผู้โจมตี", skill: { trigger: "onCounter", effects: [{ type: "destroyAttacker", value: 1 }] } },
  { label: "Counter: Def +10000", skill: { trigger: "onCounter", effects: [{ type: "buffDefense", value: 10000 }] } },
  { label: "ร่าย: ทำลายมอนสเตอร์ที่ Defense 5000 หรือต่ำกว่า", skill: { trigger: "onCast", effects: [{ type: "destroyDefenseLE", value: 5000 }] } },
  { label: "เมื่อเราร่ายเวท (คุณสมบัติ X) → จั่ว 1", skill: { trigger: "onOwnCast", event: { cardType: "Spell", match: "attr", text: "X" }, effects: [{ type: "draw", value: 1 }] } },
  { label: "ถ้า Life เรา ≤ 3 → จั่ว 1 (ตอนลงสนาม)", skill: { trigger: "onCall", when: [{ kind: "life", op: "lte", value: 3 }], effects: [{ type: "draw", value: 1 }] } },
  { label: "เมื่อเราตีครบ 3 ครั้งในเทิร์นนี้ → จั่ว 1", skill: { trigger: "onAllyAttack", when: [{ kind: "counter", counter: "atk", scope: "turn", op: "eq", value: 3 }], effects: [{ type: "draw", value: 1 }] } },
  { label: "เมื่อเราโดนตีครบ 2 ครั้ง (ทั้งเกม) → เพิ่มเกจ 1", skill: { trigger: "onAttacked", when: [{ kind: "counter", counter: "hit", scope: "game", op: "eq", value: 2 }], effects: [{ type: "addGauge", value: 1 }] } },
  { label: "เมื่อกำลังจะตาย (Life ≤ 2 ตอนโดนดาเมจ) → จั่ว 2", skill: { trigger: "onDamaged", when: [{ kind: "life", op: "lte", value: 2 }], effects: [{ type: "draw", value: 2 }] } },
  { label: "เมื่อโจมตีและการ์ดนี้ Critical ≥ 3 → จั่ว 1", skill: { trigger: "onAttack", when: [{ kind: "selfCritical", op: "gte", value: 3 }], effects: [{ type: "draw", value: 1 }] } },
  { label: "ถาวร: ขณะการ์ดนี้อยู่ในสนาม ดาเมจที่เราได้รับลด 1", skill: { trigger: "continuous", effects: [{ type: "damageShield", value: 1 }] } },
  { label: "ถาวร: ขณะการ์ดนี้อยู่ในสนาม ดาเมจที่เราได้รับเหลือไม่เกิน 1 ต่อครั้ง", skill: { trigger: "continuous", effects: [{ type: "damageCap", value: 1 }] } },
  { label: "ร่าย: ทำลายมอนสเตอร์ 1", skill: { trigger: "onCast", effects: [{ type: "destroyOpponentMonster", value: 1 }] } },
  { label: "ร่าย: ฟื้น Life 2", skill: { trigger: "onCast", effects: [{ type: "addLife", value: 2 }] } },
];

// คำอธิบายคีย์เวิร์ด/ตัวกระตุ้น ใช้แสดงในหน้าต่างดูการ์ด
export const KEYWORD_HELP: Record<string, string> = {
  ...Object.fromEntries(KEYWORD_DEFS.map(k => [k.id, k.help])),
  "Ignore Center": "ตีผู้เล่นได้แม้ศัตรูมีมอนสเตอร์ช่องกลาง",
  "Battle Proof": "ไม่ถูกทำลายจากการต่อสู้",
  "ไม่สามารถถูกทำลายจากความสามารถของการ์ดคู่แข่งได้": "การ์ดใบนี้ไม่ถูกทำลายจากความสามารถของการ์ดคู่แข่ง (เอฟเฟกต์ทำลาย / Counter / Counterattack) — ยังถูกทำลายจากการต่อสู้ได้ ถ้าต้องการกันการต่อสู้ด้วยให้ใส่ Battle Proof (ถ้าถูก Nullify จะไม่มีผล · การนำออกจากสนามแบบอื่น เช่น ดึงกลับมือ ไม่ถูกกัน)",
  "ไม่สามารถถูกยกเลิกความสามารถได้": "ความสามารถของการ์ดใบนี้ไม่สามารถถูกยกเลิก (Nullify) ได้",
};

export const TRIGGER_HELP: Record<string, string> = {
  onCall: "ทำงานเมื่อการ์ดนี้ลงสนาม/ติดตั้ง",
  onTransform: "ทำงานเมื่อการ์ดนี้ Transform เสร็จและกลายเป็นไอเทมแล้ว (ใช้กับมอนสเตอร์ที่เปิด Transform)",
  onCast: "ทำงานเมื่อร่ายการ์ดนี้",
  onAttack: "ทำงานตอนการ์ดนี้ประกาศโจมตี",
  onDestroyed: "ทำงานเมื่อการ์ดนี้ถูกทำลาย",
  onDestroyEnemy: "ทำงานเมื่อทำลายมอนสเตอร์ศัตรูได้",
  onDamage: "ทำงานเมื่อทำดาเมจใส่ผู้เล่นศัตรู",
  onCounter: "【Counter】: ใช้จากมือ (จ่ายค่าใช้จ่ายตามปกติ) หรือจากช่อง Set ในเทิร์นของศัตรู ตอนศัตรูโจมตีหรือร่ายเวท (ตามที่เลือกจังหวะ)",
  onCounterAct: "Counter 【Act】: ความสามารถของการ์ดบนสนาม กดใช้ได้ตามจำนวนครั้งต่อเทิร์นที่ตั้งไว้ (ค่าเริ่มต้น 1 ครั้ง) จ่ายตามที่เขียนในสกิล เช่น ถอด Soul",
  onAct: "Act: ความสามารถของการ์ดบนสนาม กดใช้เองได้เฉพาะใน Main Phase ของเทิร์นเรา (ไม่ใช่ตอนศัตรูโจมตี) จ่ายค่าใช้จ่ายตามที่ตั้ง ใช้ได้ตามจำนวนครั้งต่อเทิร์น (ค่าเริ่มต้น 1 ครั้ง) การ์ดยังอยู่บนสนาม",
  onSoulRemoved: "ทำงานเมื่อ Soul ของการ์ดนี้ถูกถอด",
  onBuddyCall: "ทำงานเมื่อลงสนามด้วย Buddy Call",
  onTurnStart: "ทำงานต้นเทิร์นของเรา",
  onFinal: "ทำงานใน Final Phase ของเรา",
  onOwnCast: "ทำงานเมื่อเราร่ายเวท/Impact ขณะการ์ดนี้อยู่บนสนามของเรา (หรืออยู่ในช่อง Set) — ตั้งตัวกรองชนิด/ชื่อ/คุณสมบัติของการ์ดที่ร่ายได้",
  onOppCast: "ทำงานเมื่อศัตรูร่ายเวท/Impact ขณะการ์ดนี้อยู่บนสนามของเรา (หลังเวทนั้นไม่ถูกยกเลิก)",
  onAllyCall: "ทำงานเมื่อเราลงมอนสเตอร์ใบอื่นลงสนาม ขณะการ์ดนี้อยู่บนสนาม",
  onAllyDestroyed: "ทำงานเมื่อมอนสเตอร์ใบอื่นของเราถูกทำลาย ขณะการ์ดนี้ยังอยู่บนสนาม",
  onAllyAttack: "ทำงานเมื่อมอนสเตอร์ใบอื่นของเราโจมตี (หลังผ่านจังหวะ Counter และการโจมตีไม่ถูกยกเลิก) ขณะการ์ดนี้อยู่บนสนาม — ใช้คู่เงื่อนไข “จำนวนครั้ง: เราโจมตี” เพื่อทำ “เมื่อเราตีไป X ครั้ง”",
  onAttacked: "ทำงานเมื่อศัตรูโจมตีเรา (ผู้เล่นหรือมอนสเตอร์ของเรา) ขณะการ์ดนี้อยู่บนสนาม — ใช้คู่เงื่อนไข “จำนวนครั้ง: เราถูกโจมตี” เพื่อทำ “เมื่อเราโดนตี X ครั้ง”",
  onDamaged: "ทำงานเมื่อเราได้รับดาเมจ (Life ลดจากการโจมตี/เวท/เอฟเฟกต์) และยังไม่แพ้ — ใช้คู่เงื่อนไข “Life ของเรา ≤ N” เพื่อทำ “เมื่อกำลังจะตาย”",
  onEnemyDestroyed: "ทำงานเมื่อมอนสเตอร์ของศัตรูถูกทำลาย (ด้วยเหตุใดก็ได้) ขณะการ์ดนี้อยู่บนสนามของเรา",
  continuous: "สกิลถาวร ทำงานตลอดที่การ์ดอยู่บนสนาม",
};
