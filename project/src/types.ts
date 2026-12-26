export type CardType = "Monster" | "Spell" | "Item" | "Impact";

// โซนที่ callFromZone คอลมอนสเตอร์ลงสนามได้: สุสาน / เด็ค / มือ
export type CallZone = "drop" | "deck" | "hand" | "gauge";

export type AutoTrigger =
  | "onCall"        // เมื่อลงสนาม / ติดตั้ง
  | "onTransform"   // เมื่อ Transform เสร็จ (กลายเป็นไอเทมแล้ว)
  | "onCast"        // เมื่อร่าย
  | "onAttack"      // เมื่อโจมตี
  | "onDestroyed"   // เมื่อถูกทำลาย
  | "onDestroyEnemy"// เมื่อทำลายมอนสเตอร์ศัตรูได้
  | "onDamage"      // เมื่อทำดาเมจใส่ผู้เล่นศัตรู
  | "onCounter"     // 【Counter】: ใช้จากมือ/ช่อง Set ตอนศัตรูโจมตีหรือร่ายเวท
  | "onCounterAct"  // Counter 【Act】: ความสามารถของการ์ดบนสนาม กดใช้ตอนศัตรูโจมตีหรือร่ายเวท
  | "onAct"         // 【Act】: ความสามารถของการ์ดบนสนาม กดใช้เองได้เฉพาะใน Main Phase ของเทิร์นเรา
  | "onSoulRemoved" // เมื่อโซลของการ์ดนี้ถูกถอดออก
  | "onLeaveSoul"   // เมื่อ "การ์ดนี้" ออกจาก Soul ของมอนสเตอร์/ไอเทม (ถูกถอด / เจ้าของ Soul ถูกทำลายหรือออกจากสนาม) — ใช้คู่กับเอฟเฟกต์ "คอลการ์ดใบนี้ลงช่องใดก็ได้"
  | "onBuddyCall"   // เมื่อลงสนามด้วย Buddy Call
  | "onTurnStart"   // ต้นเทิร์นของเรา
  | "onFinal"       // ใน Final Phase ของเรา
  | "onOwnCast"     // เมื่อ "เรา" ร่ายเวท/Impact (การ์ดนี้ต้องอยู่บนสนามหรือเป็นการ์ด Set) — กรองชนิด/ชื่อ/คุณสมบัติของการ์ดที่ร่ายได้
  | "onOppCast"     // เมื่อ "ศัตรู" ร่ายเวท/Impact (การ์ดนี้ต้องอยู่บนสนามของเรา)
  | "onAllyCall"    // เมื่อเราลงมอนสเตอร์ "ใบอื่น" ลงสนาม — กรองชื่อ/คุณสมบัติได้
  | "onAllyDestroyed" // เมื่อมอนสเตอร์ "ใบอื่น" ของเราถูกทำลาย — กรองชื่อ/คุณสมบัติได้
  | "onAllyAttack"  // เมื่อมอนสเตอร์ "ใบอื่น" ของเราโจมตี (หลังผ่านจังหวะ Counter) — กรองชื่อ/คุณสมบัติของผู้โจมตีได้
  | "onAttacked"    // เมื่อศัตรูโจมตีเรา (ผู้เล่นหรือมอนสเตอร์ของเรา) — กรองชื่อ/คุณสมบัติของผู้โจมตีได้
  | "onDamaged"     // เมื่อเราได้รับดาเมจ (Life ลด) — ใช้คู่กับเงื่อนไข Life ≤ N เพื่อทำ "เมื่อกำลังจะตาย"
  | "onEnemyDestroyed" // เมื่อมอนสเตอร์ของศัตรูถูกทำลาย (ด้วยเหตุใดก็ได้) — กรองชื่อ/คุณสมบัติได้
  | "continuous";   // สกิลถาวร (คีย์เวิร์ด เช่น Penetrate)

export type AutoEffectType =
  | "draw"
  | "addGauge"                // Charge: เอาการ์ดบนเด็คลงเกจ
  | "addLife"
  | "reduceLife"              // ดาเมจตรงใส่ศัตรู
  | "destroyOpponentMonster"  // ทำลายมอนสเตอร์ศัตรู N ตัว (เริ่มจากช่องกลาง)
  | "destroyDefenseLE"        // ทำลายมอนสเตอร์ศัตรูที่ Defense ≤ N (ค่า = N) เลือกเป้าหมายได้ · จำนวนตัวตั้งที่ destroyCount (ค่าเริ่มต้น 1)
  | "destroyWeaker"           // ทำลายการ์ด/มอนสเตอร์ทุกใบของศัตรูที่ Power/Critical/Defense น้อยกว่าการ์ดที่กำหนด (ใบนั้นต้องอยู่ในสนามเรา)
  | "restOpponent"            // Rest มอนสเตอร์ศัตรู N ตัว
  | "opponentDiscard"         // ศัตรูทิ้งการ์ดในมือ N ใบ
  | "recoverFromDrop"         // เอาการ์ดจากสุสานกลับมือ N ใบ
  | "dropToDeckBottom"       // นำการ์ดจากสุสานของเรา (ทั้งหมด หรือ N ใบ) ใส่ใต้กองเด็ค และสับเด็คได้
  | "shuffleDeck"             // สับเด็คของเรา
  | "standSelf"               // Stand การ์ดของเรา (ตัวที่เพิ่งออกแรง / ทั้งหมด N ตัว)
  | "buffPower"
  | "buffCritical"
  | "buffDefense"
  | "penetrate"               // ทำลายมอนสเตอร์กลางได้ -> ทำดาเมจใส่ผู้เล่น
  | "doubleAttack"            // โจมตีแล้ว Stand กลับ (ครั้งที่ 2)
  | "tripleAttack"            // โจมตีได้ 3 ครั้ง
  | "quadrupleAttack"         // โจมตีได้ 4 ครั้ง
  | "hextupleAttack"          // โจมตีได้ 6 ครั้ง
  | "kw"                      // ป้ายคีย์เวิร์ดอย่างเดียว (ชื่ออยู่ใน name) เกมไม่บังคับผลอัตโนมัติ
  | "multiAttack"             // (เก่า) value = จำนวนครั้งที่โจมตีได้
  | "soulguard"               // จะถูกนำออกจากสนาม (ทำลาย/ดึงกลับมือ) → ถอด Soul N ใบลงสุสานแทน แล้วอยู่ต่อ
  | "lifelink"                // เมื่อการ์ดนี้ตาย (ถูกทำลาย) เจ้าของโดนดาเมจเท่าค่านี้
  | "ignoreCenter"            // ตีผู้เล่นได้แม้ศัตรูมีมอนสเตอร์กลาง
  | "indestructibleBattle"    // ไม่ถูกทำลายจากการต่อสู้
  | "cannotLose"              // ตราบที่การ์ดนี้อยู่ในสนาม เราจะไม่แพ้ด้วยอะไรทั้งสิ้น (Life เหลือ 0 / เด็คหมด) — ถูก Nullify แล้วจะไม่มีผล
  | "indestructible"          // ไม่สามารถถูกทำลายจากความสามารถของการ์ดคู่แข่งได้ (เอฟเฟกต์ทำลาย / Counter / Counterattack — ไม่รวมการต่อสู้ ใช้ Battle Proof) — ถูก Nullify แล้วจะไม่มีผล
  | "unnullifiable"           // ไม่สามารถถูกยกเลิกความสามารถ (Nullify) ได้
  | "reduceDamage"            // Counter: ลดความเสียหายที่ได้รับลง N หน่วย (ตอนศัตรูโจมตีที่ตัวเรา / ร่ายเวทดาเมจตรง) — ใช้นอกจังหวะไม่มีผล
  | "negateAttack"            // (Counter) ยกเลิกการโจมตีนั้น
  | "destroyAttacker"         // (Counter) ทำลายผู้โจมตี
  | "restAttacker"            // (Counter) Rest ผู้โจมตี
  | "negateSpell"             // (Counter) ยกเลิกความสามารถของเวทที่ศัตรูกำลังร่าย
  | "set"                     // Set: เวทที่ร่ายแล้วอยู่ในช่อง Set (ไม่ลงสุสาน) คงผลต่อเนื่อง · ค่า = Set ชื่อเดียวกันได้กี่ใบ
  | "destroyOpponentSet"      // ทำลายการ์ด Set ของศัตรู N ใบ (ลงสุสาน ผลต่อเนื่องหยุด)
  | "chooseRemoveSoul"        // เลือกการ์ดของเรา 1 ใบ แล้วถอด Soul N ใบ (เลือกไม่ถอดได้) ถ้าถอดได้ค่อยทำเอฟเฟกต์ถัดไป
  | "lookTop"                 // ดูการ์ดบนสุดของกอง X ใบ แล้วเลือก: ขึ้นมือ / ลงดรอป / ใต้สุดของกอง
  | "lgndCrossnize"           // LGND-Crossnize: นำการ์ดนี้จากมือเข้าเป็น Soul ของมอนสเตอร์/ไอเทมบนสนาม (ถอดไม่ได้) → เจ้าของโซลได้ Power/Critical ของการ์ดนี้ และใช้ความสามารถทั้งหมดได้
  | "move"                    // Move: ย้ายมอนสเตอร์ไปช่องอื่นได้ (1 ครั้ง/เทิร์น ใน Main Phase)
  | "counterattack"           // ถูกโจมตีแล้วตอบโต้: ถ้า Power ≥ Defense ผู้โจมตี ผู้โจมตีจะถูกทำลาย
  | "addSoul"                 // นำการ์ดบนเด็ค N ใบเข้าโซลของการ์ดนี้
  | "removeSoul"              // ถอดโซลของการ์ดนี้ N ใบลงสุสาน (ถ้าโซลไม่พอ เอฟเฟกต์ถัดไปของสกิลนี้จะไม่ทำงาน)
  | "dropToSoul"              // นำการ์ดจากสุสานของเรา N ใบเข้าโซล (การ์ดนี้ / ถ้าเป็นเวทจะเข้ามอนสเตอร์ที่มี Soulguard ก่อน)
  | "soulToHand"              // ถอดโซลของการ์ดนี้ N ใบขึ้นมือ
  | "bounceOpponentMonster"   // ดึงมอนสเตอร์ศัตรู N ตัวกลับมือ (Soulguard กันได้)
  | "opponentMonsterToDrop"   // ส่งมอนสเตอร์ศัตรู N ตัวลงสุสานโดยไม่นับเป็นการทำลาย (Soulguard กันได้)
  | "opponentMonsterToDeck"   // ใส่มอนสเตอร์ศัตรู N ตัวกลับบนกองเด็ค (Soulguard กันได้)
  | "nullifyOpponentMonster"  // ยกเลิกความสามารถมอนสเตอร์ศัตรู N ตัวจนจบเทิร์น (Soulguard/Lifelink/Counterattack/Battle Proof ไม่ทำงาน)
  | "powerPerSoul"            // Power +N ต่อการ์ด 1 ใบในโซล (ถาวร)
  | "criticalPerSoul"         // Critical +N ต่อการ์ด 1 ใบในโซล (ถาวร)
  | "soulGrant"               // ถาวร: ถ้าการ์ดนี้อยู่ใน Soul ของการ์ด (ชื่อ ...) การ์ดนั้นจะได้รับความสามารถทั้งหมดของการ์ดนี้
  | "soulCond"                // ถาวร: ถ้าโซลของการ์ดนี้มีการ์ด (คุณสมบัติ/ชื่อที่กำหนด) อย่างน้อย X ใบ → การ์ดนี้ได้ Power/Critical/Defense เพิ่ม และ/หรือได้คีย์เวิร์ด (Penetrate / Double Attack ...)
  | "searchToHand"           // ค้นการ์ดตามชนิด (Monster / Item / Spell / Impact) จากเด็ค/สุสาน/เกจ ขึ้นมือ N ใบ — ผู้เล่นเลือกใบเอง (ใส่ชื่อเพิ่มเพื่อกรองได้)
  | "namedToHand"             // นำการ์ดที่ชื่อตรง (refName) จากสุสาน / บนกองเด็ค ขึ้นมือ N ใบ (เช่น หลังร่าย)
  | "callFromZone"            // คอลมอนสเตอร์ (กรองตามคุณสมบัติ/ชื่อได้) จากสุสาน เด็ค และ/หรือมือ ลงสนาม — ผู้เล่นเลือกใบและช่อง (ไม่จ่าย Call Cost เว้นแต่ติ๊ก)
  | "dropCallFree"            // อยู่ในสุสาน: ตอนเริ่มเทิร์นของทุกฝ่าย (หรือเลือกเฉพาะเทิร์นเรา/ศัตรู) เลือก Call การ์ดนี้ลงสนามโดยไม่จ่าย Call Cost ได้
  | "endOppPhase"             // จบเฟสปัจจุบันของคู่แข่ง (ใช้ได้เมื่อเป็นเทิร์นของคู่แข่ง เช่น ใช้เป็น Counter) Main → Attack · Attack → Final · Final → จบเทิร์น
  | "requireAttacks"          // เงื่อนไข: ถ้าคู่แข่ง (หรือเรา) โจมตีไปแล้ว X ครั้งขึ้นไปในเทิร์นนี้ จึงทำเอฟเฟกต์ถัดไป (นับรวมการโจมตีที่กำลังเกิดอยู่)
  | "requireOnField"          // เงื่อนไข: ต้องมีการ์ดที่กำหนด (refName) อยู่ในสนามของเรา จึงทำเอฟเฟกต์ถัดไปของสกิลนี้ ถ้าไม่มีก็ข้าม
  | "selfToSoul"              // Counter Act ฯลฯ: นำการ์ดใบนี้ (บนสนาม) เข้า Soul ของการ์ดอื่นของเราที่มีคุณสมบัติ/ชื่อที่กำหนด
  | "chooseAddSoul"           // เลือกการ์ดบนสนามของเรา แล้วนำการ์ดจากสุสาน/บนกองเด็คเข้า Soul ของการ์ดที่เลือก (เช่น ตอนร่ายเวท)
  | "noStandOpponentMonster"  // เลือกมอนสเตอร์ศัตรู N ตัว: ไม่สามารถ Stand ได้ในเทิร์นนี้ (Stand กลับจาก Double Attack / เอฟเฟกต์ Stand ไม่ได้)
  | "nullifyProofSelf"        // ตัวทำเครื่องหมาย: สกิลที่มีเอฟเฟกต์นี้ "ไม่สามารถถูกยกเลิกด้วยความสามารถ (Nullify) ได้" — การ์ดถูก Nullify แล้วสกิลนี้ยังทำงาน (ไม่ทำอะไรเพิ่ม)
  | "protectDestroy"          // ถาวร: ขณะการ์ดนี้อยู่ในสนามของเรา การ์ดของเราที่มีชื่อ/คุณสมบัติ/World ตามกำหนด "ไม่ถูกทำลาย" (เลือกได้ว่าจากความสามารถ / จากการต่อสู้ / ทุกแบบ)
  | "damageShield"            // ถาวร: ขณะการ์ดนี้อยู่ในสนามของเรา ความเสียหายที่ผู้เล่นเราได้รับ (โจมตี / Penetrate / ดาเมจตรงจากเวท-ความสามารถ) ลดลง value หน่วยต่อครั้ง (ไม่รวมการจ่าย Life เป็นค่าใช้จ่ายของเราเอง)
  | "damageCap"               // ถาวร: ขณะการ์ดนี้อยู่ในสนามของเรา ความเสียหายที่ผู้เล่นเราได้รับ "ต่อครั้ง" จะลดลงเหลือไม่เกิน value หน่วย (เช่น value 1 = โดนตี 4 ดาเมจ เหลือ 1) — ใช้กับการโจมตี / Penetrate / ดาเมจตรง / Lifelink ไม่รวมการจ่าย Life เป็นค่าใช้จ่ายของเราเอง
  | "sweepAttack"             // ถาวร: เมื่อการ์ดนี้โจมตี จะโจมตีมอนสเตอร์ทุกใบในสนามศัตรู (ทีละใบ) แล้วโจมตีผู้เล่นศัตรูด้วย — requireLink = ใช้ได้เฉพาะตอน Link Attack
  | "extraItemSlot"           // ถาวร: ขณะการ์ดนี้อยู่ในสนาม ช่องไอเทมเพิ่มขึ้น value ช่อง (ติดตั้งไอเทมจากมือได้หลายใบโดยไม่ทับของเดิม)
  | "equipItemFromZone"       // เลือกไอเทมจากมือ/สุสาน/เด็ค (ตามเงื่อนไขชื่อ/คุณสมบัติ) ติดตั้งเพิ่มโดยไม่ทับไอเทมเดิม (เกินจำนวนช่องก็ได้)
  | "sizeLimitUp"             // ถาวร: Size รวมสูงสุดของมอนสเตอร์ในสนามเรา +N (ใช้ในสกิล Flag หรือการ์ดบนสนามก็ได้)
  | "setLimitUp"              // ถาวร: ช่อง Set ของเราเก็บการ์ดได้เพิ่ม N ใบ
  | "buddyGiftUp"             // ถาวร: ตอน Buddy Call ได้ Life เพิ่มอีก N (บวกจาก Buddy Gift ปกติ)
  | "drawUp"                  // ถาวร: Draw Phase ของเราจั่วเพิ่ม N ใบ
  | "callCostAura"            // ถาวร: ขณะการ์ดนี้อยู่ในสนามของเรา Call Cost ของการ์ดอื่น (ในมือ) ที่มีชื่อ/คุณสมบัติตามกำหนด ลดลง value หน่วย (ไม่ต่ำกว่า 0)
  | "callCostReduce"          // ถาวร: ถ้ามีการ์ดชื่อ ... หรือการ์ดที่มีคุณสมบัติ ... อยู่ในสนาม → Call Cost ของการ์ดใบนี้ลดลง value หน่วย (ไม่ต่ำกว่า 0)
  | "callSelf"                // (Counter จากมือ) คอลมอนสเตอร์ใบนี้จากมือลงช่องที่เลือก (จ่าย / ไม่จ่าย Call Cost ตามที่ตั้ง)
  | "handBuff"                // ถาวร: ถ้าการ์ดนี้อยู่บนสนาม การ์ดบนมือของเราที่ตรงเงื่อนไขได้รับบัฟ Power/Critical/Defense/Size (ตอนคอลก็ได้ Size ที่ลดแล้ว และคงบัฟบนสนามตราบที่การ์ดนี้ยังอยู่)
  | "condBuff";                // ถาวร: ถ้าในสนามมีการ์ดที่มีคุณสมบัติ/ชื่อที่กำหนด → การ์ดนี้ (หรือการ์ดที่ชื่อ ...) ได้ Power/Critical/Defense เพิ่ม และ/หรือได้คีย์เวิร์ด (grantKw)

export const TRIGGER_LABELS: { value: AutoTrigger; label: string }[] = [
  { value: "onCall", label: "เมื่อลงสนาม / ติดตั้ง" },
  { value: "onTransform", label: "เมื่อ Transform เสร็จ" },
  { value: "onCast", label: "เมื่อร่าย" },
  { value: "onAttack", label: "เมื่อโจมตี" },
  { value: "onDestroyEnemy", label: "เมื่อทำลายมอนสเตอร์ศัตรู" },
  { value: "onDamage", label: "เมื่อทำดาเมจใส่ผู้เล่น" },
  { value: "onDestroyed", label: "เมื่อถูกทำลาย" },
  { value: "onCounter", label: "Counter (ใช้จากมือ/ช่อง Set)" },
  { value: "onCounterAct", label: "Counter 【Act】 (ความสามารถบนสนาม)" },
  { value: "onAct", label: "Act (กดใช้ใน Main Phase ของเรา)" },
  { value: "onSoulRemoved", label: "เมื่อโซลถูกถอด" },
  { value: "onLeaveSoul", label: "เมื่อการ์ดนี้ออกจาก Soul (คอลลงสนามได้)" },
  { value: "onBuddyCall", label: "เมื่อลงสนามด้วย Buddy Call" },
  { value: "onTurnStart", label: "ต้นเทิร์นของเรา" },
  { value: "onFinal", label: "ใน Final Phase" },
  { value: "onOwnCast", label: "เมื่อเราร่ายเวท/Impact (กรองคุณสมบัติได้)" },
  { value: "onOppCast", label: "เมื่อศัตรูร่ายเวท/Impact" },
  { value: "onAllyCall", label: "เมื่อเราลงมอนสเตอร์ใบอื่น (กรองได้)" },
  { value: "onAllyDestroyed", label: "เมื่อมอนสเตอร์ใบอื่นของเราถูกทำลาย (กรองได้)" },
  { value: "onAllyAttack", label: "เมื่อมอนสเตอร์ใบอื่นของเราโจมตี (กรองได้)" },
  { value: "onAttacked", label: "เมื่อศัตรูโจมตีเรา / เราโดนตี (กรองได้)" },
  { value: "onDamaged", label: "เมื่อเราได้รับดาเมจ (ใช้คู่ Life ≤ N = กำลังจะตาย)" },
  { value: "onEnemyDestroyed", label: "เมื่อมอนสเตอร์ศัตรูถูกทำลาย (กรองได้)" },
  { value: "continuous", label: "ถาวร (คีย์เวิร์ด)" },
];

export const EFFECT_LABELS: { value: AutoEffectType; label: string; hint: string }[] = [
  { value: "draw", label: "จั่วการ์ด", hint: "จำนวนใบ" },
  { value: "addGauge", label: "Charge (เด็ค→เกจ)", hint: "จำนวนใบ" },
  { value: "addLife", label: "ฟื้น Life", hint: "จำนวน" },
  { value: "reduceLife", label: "ดาเมจตรงใส่ศัตรู", hint: "ดาเมจ" },
  { value: "destroyWeaker", label: "ทำลายการ์ดศัตรูทุกใบที่ค่าน้อยกว่าตัวที่กำหนด (ตัวนั้นต้องอยู่ในสนาม)", hint: "ไม่ต้องใส่ (ตั้งค่าด้านล่าง)" },
  { value: "destroyOpponentMonster", label: "ทำลายมอนสเตอร์ศัตรู", hint: "จำนวนตัว" },
  { value: "destroyDefenseLE", label: "ทำลายมอนสเตอร์ศัตรูที่ Defense N หรือต่ำกว่า", hint: "Defense สูงสุดที่ทำลายได้ (N)" },
  { value: "restOpponent", label: "Rest มอนสเตอร์ศัตรู", hint: "จำนวนตัว" },
  { value: "opponentDiscard", label: "ศัตรูทิ้งการ์ดในมือ", hint: "จำนวนใบ" },
  { value: "recoverFromDrop", label: "เก็บการ์ดจากสุสานขึ้นมือ", hint: "จำนวนใบ" },
  { value: "dropToDeckBottom", label: "สุสาน→ใต้เด็ค (นำการ์ดจากสุสานกลับใต้กองเด็ค · สับเด็คได้)", hint: "จำนวนใบ (หรือเลือก “ทั้งหมด”)" },
  { value: "shuffleDeck", label: "สับเด็ค", hint: "ไม่ใช้ค่า" },
  { value: "standSelf", label: "Stand มอนสเตอร์ของเรา", hint: "จำนวนตัว" },
  { value: "buffPower", label: "บวก Power (เทิร์นนี้)", hint: "เช่น 5000" },
  { value: "buffCritical", label: "บวก Critical (เทิร์นนี้)", hint: "จำนวน" },
  { value: "buffDefense", label: "บวก Defense (เทิร์นนี้)", hint: "เช่น 5000" },
  { value: "penetrate", label: "Penetrate (ทะลวง)", hint: "ใส่ 1" },
  { value: "doubleAttack", label: "Double Attack", hint: "ใส่ 1" },
  { value: "tripleAttack", label: "Triple Attack", hint: "ใส่ 1" },
  { value: "quadrupleAttack", label: "Quadruple Attack (โจมตี 4 ครั้ง)", hint: "ใส่ 1" },
  { value: "hextupleAttack", label: "Hextuple Attack (โจมตี 6 ครั้ง)", hint: "ใส่ 1" },
  { value: "kw", label: "ป้ายคีย์เวิร์ด (เลือกชื่อ)", hint: "ใส่ 1" },
  { value: "multiAttack", label: "โจมตีหลายครั้ง (กำหนดเอง)", hint: "จำนวนครั้ง" },
  { value: "soulguard", label: "Soulguard (ถอด Soul 1 ใบ กันออกจากสนาม)", hint: "ใส่ 1" },
  { value: "lifelink", label: "Lifelink (ตายแล้วเจ้าของโดนดาเมจ)", hint: "ดาเมจที่เจ้าของโดนตอนการ์ดนี้ตาย" },
  { value: "ignoreCenter", label: "ตีผู้เล่นได้แม้มีมอนกลาง", hint: "ใส่ 1" },
  { value: "indestructibleBattle", label: "ไม่ถูกทำลายจากการต่อสู้", hint: "ใส่ 1" },
  { value: "cannotLose", label: "ตราบที่การ์ดนี้อยู่ในสนาม เราจะไม่แพ้ด้วยอะไรทั้งสิ้น", hint: "ใส่ 1" },
  { value: "indestructible", label: "ไม่สามารถถูกทำลายจากความสามารถของการ์ดคู่แข่งได้", hint: "ใส่ 1" },
  { value: "unnullifiable", label: "ไม่สามารถถูกยกเลิกความสามารถได้", hint: "ใส่ 1" },
  { value: "reduceDamage", label: "Counter: ลดความเสียหายที่ได้รับลง N หน่วย", hint: "จำนวนที่ลด" },
  { value: "negateAttack", label: "[Counter] ยกเลิกการโจมตี", hint: "ใส่ 1" },
  { value: "destroyAttacker", label: "[Counter] ทำลายผู้โจมตี", hint: "ใส่ 1" },
  { value: "restAttacker", label: "[Counter] Rest ผู้โจมตี", hint: "ใส่ 1" },
  { value: "negateSpell", label: "[Counter] ยกเลิกเวทที่ศัตรูร่าย", hint: "ใส่ 1" },
  { value: "noStandOpponentMonster", label: "ห้ามมอนสเตอร์ศัตรู Stand ในเทิร์นนี้", hint: "จำนวนตัว" },
  { value: "nullifyProofSelf", label: "ความสามารถนี้ไม่สามารถถูกยกเลิกด้วยความสามารถได้", hint: "ใส่ 1" },
  { value: "protectDestroy", label: "ถาวร: ขณะการ์ดนี้อยู่ในสนาม การ์ดที่มีชื่อ/คุณสมบัติ/World ที่กำหนดจะไม่ถูกทำลาย", hint: "ใส่ 1" },
  { value: "damageShield", label: "ถาวร: ขณะการ์ดนี้อยู่ในสนาม ความเสียหายที่เราได้รับลดลง", hint: "ลดกี่หน่วย" },
  { value: "damageCap", label: "ถาวร: ขณะการ์ดนี้อยู่ในสนาม ความเสียหายที่เราได้รับลดลง “เหลือ” N หน่วย", hint: "เหลือสูงสุดกี่หน่วยต่อครั้ง (1 = โดน 4 ก็เหลือ 1)" },
  { value: "sweepAttack", label: "ถาวร: ตอนโจมตี โจมตีมอนสเตอร์ทุกใบในสนามและผู้เล่นศัตรูด้วย (เลือกได้ว่าต้อง Link Attack)", hint: "ใส่ 1" },
  { value: "extraItemSlot", label: "ถาวร: ขณะการ์ดนี้อยู่ในสนาม ช่องไอเทมเพิ่มขึ้น (ใส่ไอเทมได้หลายใบ)", hint: "เพิ่มกี่ช่อง" },
  { value: "equipItemFromZone", label: "ติดตั้งไอเทมเพิ่มจากมือ/สุสาน/เด็ค (ไม่ทับไอเทมเดิม)", hint: "ติดตั้งกี่ใบ" },
  { value: "sizeLimitUp", label: "ถาวร: Size รวมสูงสุดของมอนสเตอร์ในสนามเพิ่มขึ้น", hint: "เพิ่มกี่หน่วย" },
  { value: "setLimitUp", label: "ถาวร: ช่อง Set เก็บการ์ดได้เพิ่มขึ้น", hint: "เพิ่มกี่ใบ" },
  { value: "buddyGiftUp", label: "ถาวร: ตอน Buddy Call ได้ Life เพิ่มขึ้นอีก", hint: "เพิ่มกี่แต้ม" },
  { value: "drawUp", label: "ถาวร: Draw Phase จั่วเพิ่มขึ้น", hint: "เพิ่มกี่ใบ" },
  { value: "callCostAura", label: "ถาวร: ขณะการ์ดนี้อยู่ในสนาม ลด Call Cost ของการ์ดที่มีชื่อ/คุณสมบัติที่กำหนด", hint: "ลดกี่หน่วย" },
  { value: "callCostReduce", label: "ถาวร: ลด Call Cost ของการ์ดนี้ เมื่อมีการ์ด/คุณสมบัติที่กำหนดอยู่ในสนาม", hint: "ลดกี่หน่วย" },
  { value: "callSelf", label: "คอลการ์ดใบนี้ลงช่องใดก็ได้ (Counter จากมือ / เมื่อออกจาก Soul) เฉพาะมอนสเตอร์", hint: "ใส่ 1" },
  { value: "set", label: "Set (อยู่ในช่อง Set คงผลต่อเนื่อง)", hint: "Set ชื่อเดียวกันได้กี่ใบ" },
  { value: "destroyOpponentSet", label: "ทำลายการ์ด Set ของศัตรู", hint: "จำนวนใบ" },
  { value: "chooseRemoveSoul", label: "ถอด Soul ของการ์ดที่เลือก 1 ใบ (ถ้าถอดได้ ทำเอฟเฟกต์ถัดไป)", hint: "ถอดกี่ใบ" },
  { value: "lookTop", label: "ดูการ์ดบนสุดของกอง X ใบ (แล้วเลือกได้)", hint: "ดูกี่ใบ" },
  { value: "lgndCrossnize", label: "LGND-Crossnize (ผสานเข้าโซลของมอนสเตอร์บนสนาม)", hint: "ใส่ 1" },
  { value: "move", label: "Move (ย้ายช่องได้)", hint: "ใส่ 1" },
  { value: "counterattack", label: "Counterattack (ตอบโต้ผู้โจมตี)", hint: "ใส่ 1" },
  { value: "addSoul", label: "เพิ่ม Soul (เด็ค→โซลการ์ดนี้)", hint: "จำนวนใบ" },
  { value: "removeSoul", label: "ถอด Soul ลงสุสาน (เป็นค่าใช้จ่าย)", hint: "จำนวนใบ" },
  { value: "dropToSoul", label: "สุสาน→Soul (นำการ์ดจากสุสานเข้าโซล)", hint: "จำนวนใบ (เลือกชนิดการ์ดได้)" },
  { value: "soulToHand", label: "ถอด Soul ขึ้นมือ", hint: "จำนวนใบ" },
  { value: "bounceOpponentMonster", label: "ดึงมอนสเตอร์ศัตรูกลับมือ", hint: "จำนวนตัว" },
  { value: "opponentMonsterToDrop", label: "ส่งมอนสเตอร์ศัตรูลงสุสาน (ไม่ใช่การทำลาย)", hint: "จำนวนตัว" },
  { value: "opponentMonsterToDeck", label: "ใส่มอนสเตอร์ศัตรูกลับกองเด็ค", hint: "จำนวนตัว" },
  { value: "nullifyOpponentMonster", label: "Nullify ยกเลิกความสามารถมอนสเตอร์ศัตรู (จนจบเทิร์น)", hint: "จำนวนตัว" },
  { value: "powerPerSoul", label: "Power เพิ่มต่อ Soul 1 ใบ (ถาวร)", hint: "เช่น 1000" },
  { value: "criticalPerSoul", label: "Critical เพิ่มต่อ Soul 1 ใบ (ถาวร)", hint: "เช่น 1" },
  { value: "soulGrant", label: "อยู่ใน Soul → ให้ความสามารถทั้งหมดแก่เจ้าของโซล", hint: "ไม่ต้องใส่ค่า" },
  { value: "soulCond", label: "บัฟ/คีย์เวิร์ดตามโซล (ถ้าโซลมีการ์ด X ใบ…)", hint: "จำนวนการ์ดในโซลขั้นต่ำ (X)" },
  { value: "callFromZone", label: "คอลมอนสเตอร์จากสุสาน/เด็ค/มือลงสนาม (เลือกคุณสมบัติ/ชื่อได้)", hint: "จำนวนตัวที่คอลได้สูงสุด" },
  { value: "dropCallFree", label: "เมื่ออยู่ในสุสาน: ตอนเริ่มเทิร์น Call การ์ดนี้ได้โดยไม่จ่าย Call Cost", hint: "ใส่ 1 (เลือกเทิร์นด้านล่าง)" },
  { value: "endOppPhase", label: "จบเฟสปัจจุบันของคู่แข่ง (เมื่อเป็นเทิร์นของคู่แข่ง)", hint: "ใส่ 1" },
  { value: "requireAttacks", label: "เงื่อนไข: ถ้าคู่แข่ง/เราโจมตีไปแล้ว X ครั้งขึ้นไปในเทิร์นนี้ จึงทำเอฟเฟกต์ถัดไป", hint: "จำนวนครั้ง (X)" },
  { value: "requireOnField", label: "เงื่อนไข: ถ้ามีการ์ดที่กำหนด (ในสนาม/มือ/สุสาน) จึงทำเอฟเฟกต์ถัดไป", hint: "ไม่ต้องใส่ (ใส่ชื่อด้านล่าง)" },
  { value: "searchToHand", label: "ค้นการ์ด (Monster / Item / Spell ฯลฯ) จากเด็ค/สุสาน/เกจ ขึ้นมือ", hint: "จำนวนใบ" },
  { value: "namedToHand", label: "นำการ์ดที่กำหนด (ตามชื่อ) จากสุสาน/เด็คขึ้นมือ", hint: "จำนวนใบ" },
  { value: "selfToSoul", label: "นำการ์ดใบนี้เข้า Soul ของการ์ดอื่นที่มีคุณสมบัติ…", hint: "ไม่ต้องใส่ค่า" },
  { value: "chooseAddSoul", label: "เลือกการ์ดบนสนาม → นำการ์ดจากมือ/สุสาน/บนกองเข้า Soul", hint: "จำนวนใบที่นำเข้า" },
  { value: "handBuff", label: "บัฟการ์ดบนมือ (ถ้าการ์ดนี้อยู่บนสนาม)", hint: "ตั้งค่าที่เพิ่มในช่องด้านล่าง" },
  { value: "condBuff", label: "บัฟถาวรแบบมีเงื่อนไข (ถ้าบนสนามมีการ์ด… รวมการ์ด Set)", hint: "ค่าที่เพิ่ม เช่น 1 หรือ 5000" },
];

// ชนิดการ์ดที่เลือกได้เมื่อดึงจากสุสาน (dropToSoul / recoverFromDrop)
export const DROP_FILTERS: { value: CardFilter; label: string }[] = [
  { value: "any", label: "การ์ดใดก็ได้" },
  { value: "Monster", label: "เฉพาะมอนสเตอร์" },
  { value: "Spell", label: "เฉพาะเวท" },
  { value: "Item", label: "เฉพาะไอเทม" },
  { value: "Impact", label: "เฉพาะ Impact" },
];
export type CardFilter = "any" | "Monster" | "Spell" | "Item" | "Impact";

export interface AutoEffect {
  type: AutoEffectType;
  value: number;
  filter?: string;     // ชนิดการ์ดที่ดึง (เลือกได้หลายชนิด คั่นด้วย , เช่น "Monster,Spell"; ว่าง/any = ทุกชนิด) — ใช้กับเอฟเฟกต์ที่ดึงการ์ดจากสุสาน
  name?: string;       // ชื่อคีย์เวิร์ด (ใช้กับ type "kw")
  toHand?: number;     // lookTop: เลือกขึ้นมือได้สูงสุดกี่ใบ
  toDrop?: number;     // lookTop: เลือกลงดรอปได้สูงสุดกี่ใบ
  toBottom?: number;   // lookTop: เลือกใส่ใต้สุดของกองได้สูงสุดกี่ใบ
  // condBuff (ใช้กับสกิลแบบ "ถาวร"): เงื่อนไข + เป้าหมาย + ค่าสถานะที่เพิ่ม
  stat?: "power" | "critical" | "defense"; // (แบบเก่า) ค่าที่เพิ่มอย่างเดียว ใช้คู่กับ value
  bPower?: number;                         // ค่าที่เพิ่มพร้อมกันได้หลายอย่าง (power = ดาเมจ/พลังโจมตี) ถ้ากำหนดตัวใดตัวหนึ่ง จะใช้แทน stat/value
  bCritical?: number;
  bDefense?: number;
  bSize?: number;                         // Size ที่เพิ่ม/ลด (ติดลบ = ลด Size) ของผู้ได้รับบัฟ
  soulSrc?: "drop" | "deck" | "hand" | "handDrop";
  attackBy?: "opp" | "self";                       // requireAttacks: นับการโจมตีของใคร (ค่าเริ่มต้น opp = คู่แข่ง)
  reqZones?: ("field" | "hand" | "drop")[];        // requireOnField: ตรวจการ์ดที่กำหนดใน โซนไหนบ้าง (ไม่ใส่ = สนามอย่างเดียว) — เจอในโซนใดโซนหนึ่งก็ถือว่ามี
  fromZones?: ("drop" | "deck" | "gauge")[];         // namedToHand: ค้นหาจากหลายโซนได้ (สุสาน / กองเด็ค / เกจ) — ถ้าตั้งค่านี้จะใช้แทน fromZone · ลำดับหยิบอัตโนมัติ: สุสาน → เด็ค → เกจ
  fromZone?: "drop" | "deck" | "dropDeck";          // namedToHand: เอาการ์ดจากสุสาน / กองเด็ค / ทั้งสองที่ (สุสานก่อน)               // chooseAddSoul: นำการ์ดจากสุสาน (drop) หรือบนกองเด็ค (deck)
  handOnly?: boolean;                      // handBuff: บัฟเฉพาะตอนอยู่บนมือ (ไม่คงบัฟหลังลงสนาม)
  includeSelf?: boolean;                   // เมื่อระบุ targetName: ให้การ์ดใบนี้ได้รับบัฟด้วย
  condMatch?: "attr" | "name";             // ตรวจจาก "คุณสมบัติ" (attribute) หรือ "ชื่อ" ของการ์ดบนสนาม
  condText?: string;                       // ข้อความที่ต้องมี (ไม่สนตัวพิมพ์) ว่าง = ไม่มีเงื่อนไข ได้บัฟเสมอ
  condWhere?: "own" | "opponent" | "any";  // ตรวจสนามฝั่งไหน (ค่าเริ่มต้น own = ของเรา)
  targetName?: string;                     // ผู้ได้รับบัฟ: ชื่อการ์ดของเรา ว่าง = การ์ดใบนี้
  targetAttr?: string;                     // ผู้ได้รับบัฟ: มอนสเตอร์ที่มีคุณสมบัติ (attribute) ตรงนี้ (หลายค่าคั่น ,) — ใช้ร่วมกับ targetOpp ได้
  targetOpp?: boolean;                     // ผู้ได้รับบัฟ: เปลี่ยนเป็นมอนสเตอร์ของฝั่งศัตรู (ใช้ใส่ค่าลบเพื่อลดพลังศัตรู)
  targetAll?: boolean;                     // ผู้ได้รับบัฟ: มอนสเตอร์ของเราทุกใบบนสนาม (ใช้กับ Flag ได้)
  calledDistinct?: number;                 // เงื่อนไขแบบนับประวัติ: เราคอลการ์ดที่ตรง คุณสมบัติ/ชื่อ (condMatch/condText) ครบกี่ใบ (ไม่ซ้ำกัน) ในเกมนี้ — ใช้แทนเงื่อนไข “มีการ์ดบนสนาม”
  perSoul?: boolean;                       // soulCond: คูณค่าบัฟตามจำนวนการ์ดใน Soul ที่ตรงเงื่อนไข (แทนที่จะได้ครั้งเดียว)
  targetMatch?: "attr" | "name";           // soulCond: ผู้ได้รับ = การ์ดอื่นของเราที่มีคุณสมบัติ/ชื่อ targetText (ว่าง = การ์ดใบนี้เอง)
  targetText?: string;                     // soulCond: ข้อความผู้ได้รับ คั่นหลายค่าด้วย , (ตรงอย่างใดอย่างหนึ่ง)
  // destroyWeaker: เทียบค่าของการ์ดศัตรูกับ "ตัวที่กำหนด" (ต้องอยู่ในสนามเรา)
  dropCallTurns?: "both" | "mine" | "opp";          // dropCallFree: ตอนเริ่มเทิร์นของใคร (ค่าเริ่มต้น both = ทุกฝ่าย)
  destroyCount?: number;                            // destroyDefenseLE: ทำลายกี่ตัว (ค่าเริ่มต้น 1) — ถ้าตัวที่เข้าเงื่อนไขมีไม่เกินจำนวนนี้ ทำลายทั้งหมดทันที ถ้ามากกว่าให้ผู้เล่นเลือก
  cmpStats?: ("power" | "critical" | "defense")[]; // ค่าที่ใช้เทียบ (ไม่เลือก = Power)
  cmpMode?: "all" | "any";                          // all = น้อยกว่าทุกค่าที่เลือก (ค่าเริ่มต้น) · any = น้อยกว่าอย่างใดอย่างหนึ่ง
  refName?: string;                                 // ชื่อการ์ดที่กำหนดว่าต้องอยู่ในสนามเรา (ว่าง = การ์ดใบที่ถือสกิลนี้เอง)
  includeItem?: boolean;                            // (เก่า) รวมไอเทมของศัตรูด้วย — ถ้าไม่มี destroyScope: true ถือเป็น "all"
  destroyScope?: "monster" | "all";                 // destroyWeaker: ทำลายเฉพาะมอนสเตอร์ หรือ "การ์ดทั้งหมด" (มอนสเตอร์ + ไอเทม + การ์ด Set)
  lifePerKill?: number;                             // ยิงดาเมจตรงใส่ผู้เล่นศัตรู N ต่อการ์ดที่ถูกทำลายได้จริง 1 ใบ (0/ไม่ใส่ = ไม่ยิง)
  redName?: string;                        // callCostReduce: ชื่อการ์ดบนสนาม (พิมพ์บางส่วนได้ หลายชื่อคั่น ,) — เจอใบใดใบหนึ่งก็ลด
  redAttr?: string;                        // callCostReduce: คุณสมบัติของการ์ดบนสนาม (หลายค่าคั่น ,) — เจอใบใดใบหนึ่งก็ลด (ใช้ "หรือ" กับชื่อ)
  noStandMode?: "turn" | "next";           // ระยะเวลาห้าม Stand: turn = จนจบเทิร์นนี้ (ค่าเริ่มต้น) · next = รวมถึงช่วง Stand ต้นเทิร์นถัดไปของเจ้าของการ์ด (Stand ไม่ได้ 1 รอบ)
  noStand?: boolean;                       // ใช้กับ Rest / Nullify: การ์ดที่เลือกนั้นไม่สามารถ Stand ได้ในเทิร์นนี้ด้วย (ใช้ตัวที่เลือกเดียวกัน ไม่ต้องเลือกซ้ำ)
  redWorlds?: string[];                    // protectDestroy: World (Flag id) ที่ตรงเงื่อนไข — การ์ดที่มี World ใด World หนึ่ง (รวม Dual World) ตรง
  protectScope?: "all" | "effect" | "battle"; // protectDestroy: กันการทำลายจาก all = ทุกแบบ (ค่าเริ่มต้น) · effect = ความสามารถ/เอฟเฟกต์ · battle = การต่อสู้
  requireLink?: boolean;                   // sweepAttack: true = ความสามารถนี้ทำงานเฉพาะตอน Link Attack (การ์ดนี้ร่วมโจมตีกับการ์ดอื่น) · ไม่ใส่/false = โจมตีเดี่ยวก็ทำงาน
  callOver?: boolean;                    // callSelf: คอลลงทับมอนสเตอร์ที่อยู่บนสนามได้ (ใบเดิมถูกแทนที่ ไม่ถือว่าถูกทำลาย)
  callOverTo?: "drop" | "soul";          // callSelf + callOver: มอนสเตอร์ใบเดิมไปไหน (สุสาน = ค่าเริ่มต้น / เข้า Soul ของการ์ดที่คอลลงมาใหม่)
  payCallCost?: boolean;                   // callSelf: true = ต้องจ่าย Call Cost ของการ์ดตอนคอล · ไม่ใส่/false = คอลฟรีไม่ต้องจ่าย
  allCards?: boolean;                      // dropToDeckBottom: นำการ์ดในสุสานทั้งหมด (ตามตัวกรองชนิดการ์ด) ไม่สนจำนวน
  shuffleAfter?: boolean;                  // dropToDeckBottom: สับเด็คหลังใส่การ์ดกลับ
  callZones?: CallZone[];                  // callFromZone: คอลจากโซนไหนได้ (ไม่ระบุ = สุสานและเด็ค) — เลือก "มือ" เพิ่มได้
  grantKw?: AutoEffectType[];              // soulCond / condBuff: คีย์เวิร์ดที่ได้รับเมื่อเงื่อนไขครบ (เช่น penetrate, doubleAttack)
}

// คีย์เวิร์ดที่ soulCond ให้ได้ (ค่า 1 ทั้งหมด)
export const SOUL_GRANT_KEYWORDS: { value: AutoEffectType; label: string }[] = [
  { value: "penetrate", label: "Penetrate" },
  { value: "doubleAttack", label: "Double Attack" },
  { value: "tripleAttack", label: "Triple Attack" },
  { value: "quadrupleAttack", label: "Quadruple Attack" },
  { value: "hextupleAttack", label: "Hextuple Attack" },
  { value: "soulguard", label: "Soulguard" },
  { value: "ignoreCenter", label: "ตีผู้เล่นได้แม้มีมอนกลาง" },
  { value: "indestructibleBattle", label: "ไม่ถูกทำลายจากการต่อสู้" },
  { value: "cannotLose", label: "ไม่แพ้ด้วยอะไรทั้งสิ้น (ตราบที่การ์ดอยู่ในสนาม)" },
  { value: "indestructible", label: "ไม่สามารถถูกทำลายจากความสามารถของการ์ดคู่แข่งได้" },
  { value: "unnullifiable", label: "ไม่สามารถถูกยกเลิกความสามารถได้" },
  { value: "move", label: "Move" },
  { value: "counterattack", label: "Counterattack" },
];

// ค่าที่ condBuff เพิ่มให้ (รองรับข้อมูลแบบเก่าที่ใช้ stat + value)
export function condBuffAmounts(e: AutoEffect): { power: number; critical: number; defense: number; size: number } {
  if (e.bPower !== undefined || e.bCritical !== undefined || e.bDefense !== undefined || e.bSize !== undefined) {
    return { power: e.bPower ?? 0, critical: e.bCritical ?? 0, defense: e.bDefense ?? 0, size: e.bSize ?? 0 };
  }
  return {
    size: 0,
    power: !e.stat || e.stat === "power" ? e.value : 0,
    critical: e.stat === "critical" ? e.value : 0,
    defense: e.stat === "defense" ? e.value : 0,
  };
}

export type CounterTiming = "attack" | "cast" | "any"; // จังหวะที่ Counter ใช้ได้: ตอนศัตรูโจมตี / ตอนศัตรูร่ายเวท / ทั้งสอง

// ค่าใช้จ่ายเพิ่มเติมของ Counter / Counter 【Act】 (จ่ายตอนกดใช้ ถ้าจ่ายไม่ไหวก็ใช้ไม่ได้)
export interface CounterCost {
  gauge?: number; // จ่ายเกจ N (ย้ายจากกองเกจลงสุสาน)
  life?: number;  // เสียพลังชีวิต N (ต้องเหลือ Life อย่างน้อย 1)
  deckToDrop?: number; // ทิ้งการ์ดบนสุดของเด็ค N ใบลงสุสาน
  handToDrop?: number; // ทิ้งการ์ดในมือ N ใบลงสุสาน (ผู้เล่นเลือกใบที่ทิ้งตอนกดใช้)
  restSelf?: boolean;  // Rest การ์ดใบนี้เป็นค่าใช้จ่าย (ใช้กับ Act / Counter 【Act】 บนสนาม — ต้องเป็น Stand อยู่ถึงจะใช้ได้)
}

// เงื่อนไขเพิ่มเติมของสกิล (ใช้ได้กับทุกทริกเกอร์ ต้องครบทุกข้อสกิลจึงทำงาน)
export type SkillCondKind =
  | "life" | "oppLife"        // Life ของเรา / ศัตรู
  | "gauge" | "oppGauge"      // จำนวนการ์ดในเกจ
  | "hand" | "oppHand"        // จำนวนการ์ดบนมือ
  | "drop" | "oppDrop"        // จำนวนการ์ดในสุสาน
  | "deck"                    // จำนวนการ์ดในเด็คของเรา
  | "soul"                    // จำนวน Soul ของการ์ดใบนี้
  | "monsters" | "oppMonsters" // จำนวนมอนสเตอร์บนสนาม
  | "fieldHas"                // มีการ์ดที่ชื่อ/คุณสมบัติตรงอยู่บนสนาม (กี่ใบ ตาม op/value) — การ์ด Set ที่เปิดอยู่นับเป็นการ์ดบนสนามด้วย
  | "myTurn"                  // value 1 = เป็นเทิร์นของเรา · 0 = เป็นเทิร์นศัตรู
  | "counter"                 // จำนวนครั้งที่เหตุการณ์เกิดขึ้น (ดู counter/scope) เช่น เราโจมตีไปกี่ครั้งในเทิร์นนี้
  | "selfCritical" | "selfPower" | "selfDefense" // ค่าปัจจุบัน (รวมบัฟ) ของการ์ดใบนี้
  | "selfState"               // สถานะการ์ดใบนี้: 1 = Stand · 0 = Rest
  | "items"                   // จำนวนไอเทมของเรา
  | "buddyCalled"             // 1 = เราคอล Buddy แล้ว · 0 = ยังไม่คอล
  | "dropHas" | "handHas";    // มีการ์ดชื่อ/คุณสมบัติตรงอยู่ในสุสาน / บนมือของเรา (กี่ใบ ตาม op/value)
export type CounterKey = "atk" | "hit" | "spell" | "call" | "dmg" | "destroyed";
export const COUNTER_LABELS: { value: CounterKey; label: string }[] = [
  { value: "atk", label: "เราโจมตี (ตี)" },
  { value: "hit", label: "เราถูกโจมตี (โดนตี)" },
  { value: "spell", label: "เราร่ายเวท/Impact" },
  { value: "call", label: "เราลงมอนสเตอร์" },
  { value: "dmg", label: "เราได้รับดาเมจ" },
  { value: "destroyed", label: "มอนสเตอร์ของเราถูกทำลาย" },
];
export interface SkillCond {
  kind: SkillCondKind;
  op?: "gte" | "lte" | "eq";   // ค่าเริ่มต้น gte (มากกว่าหรือเท่ากับ)
  value: number;
  where?: "own" | "opponent" | "any";   // fieldHas: ตรวจสนามฝั่งไหน (ค่าเริ่มต้น own)
  match?: "attr" | "name";              // fieldHas
  text?: string;                        // fieldHas/dropHas/handHas: ชื่อ/คุณสมบัติ (หลายค่าคั่น , = ตรงอย่างใดอย่างหนึ่ง)
  counter?: CounterKey;                 // counter: เหตุการณ์ที่นับ
  scope?: "turn" | "game";              // counter: นับเฉพาะเทิร์นนี้ (ค่าเริ่มต้น) หรือทั้งเกม
}
export const COND_KIND_LABELS: { value: SkillCondKind; label: string }[] = [
  { value: "life", label: "Life ของเรา" }, { value: "oppLife", label: "Life ของศัตรู" },
  { value: "gauge", label: "เกจของเรา (ใบ)" }, { value: "oppGauge", label: "เกจของศัตรู (ใบ)" },
  { value: "hand", label: "การ์ดบนมือของเรา" }, { value: "oppHand", label: "การ์ดบนมือของศัตรู" },
  { value: "drop", label: "การ์ดในสุสานของเรา" }, { value: "oppDrop", label: "การ์ดในสุสานของศัตรู" },
  { value: "deck", label: "การ์ดในเด็คของเรา" },
  { value: "soul", label: "Soul ของการ์ดใบนี้" },
  { value: "monsters", label: "มอนสเตอร์บนสนามของเรา" }, { value: "oppMonsters", label: "มอนสเตอร์บนสนามของศัตรู" },
  { value: "fieldHas", label: "มีการ์ด (ชื่อ/คุณสมบัติ) บนสนาม (นับการ์ด Set ด้วย)" },
  { value: "myTurn", label: "เทิร์นของใคร (1 = เรา, 0 = ศัตรู)" },
  { value: "counter", label: "จำนวนครั้งที่เกิดเหตุการณ์ (ตี / โดนตี / ร่ายเวท ...)" },
  { value: "selfCritical", label: "Critical ของการ์ดใบนี้" },
  { value: "selfPower", label: "Power ของการ์ดใบนี้" },
  { value: "selfDefense", label: "Defense ของการ์ดใบนี้" },
  { value: "selfState", label: "สถานะการ์ดใบนี้ (1 = Stand, 0 = Rest)" },
  { value: "items", label: "จำนวนไอเทมของเรา" },
  { value: "buddyCalled", label: "คอล Buddy แล้ว (1 = แล้ว, 0 = ยัง)" },
  { value: "dropHas", label: "มีการ์ด (ชื่อ/คุณสมบัติ) ในสุสานของเรา" },
  { value: "handHas", label: "มีการ์ด (ชื่อ/คุณสมบัติ) บนมือของเรา" },
];

// ตัวกรอง "การ์ดที่เป็นเหตุการณ์" สำหรับทริกเกอร์ onOwnCast / onOppCast / onAllyCall / onAllyDestroyed
export interface EventFilter {
  cardType?: "any" | "Spell" | "Impact" | "Monster" | "Item"; // ชนิดการ์ดที่ร่าย/ลง (ค่าเริ่มต้น any)
  match?: "attr" | "name";
  text?: string;   // ชื่อ/คุณสมบัติที่ต้องมี (หลายค่าคั่น , = ตรงอย่างใดอย่างหนึ่ง) ว่าง = ไม่กรอง
}

// สกิลที่ "ไม่บังคับ": ตอนทริกเกอร์ไม่ทำงานทันที แต่ขึ้นเป็นตัวเลือกให้เจ้าของกดใช้เองได้ภายในเทิร์นนั้น (หรือไม่ใช้ก็ได้)
export const OPTIONAL_TRIGGERS: AutoTrigger[] = ["onOwnCast", "onOppCast", "onAllyCall", "onAllyDestroyed", "onAllyAttack", "onAttacked", "onDamaged", "onEnemyDestroyed", "onCall", "onBuddyCall", "onDamage", "onDestroyEnemy", "onTurnStart", "onFinal"];
// ทริกเกอร์แบบ "เกิดเหตุการณ์": ค่าเริ่มต้นเป็นไม่บังคับ (ติ๊กออกเพื่อให้ทำงานทันทีแบบบังคับได้)
const DEFAULT_OPTIONAL: AutoTrigger[] = ["onOwnCast", "onOppCast", "onAllyCall", "onAllyDestroyed", "onAllyAttack", "onAttacked", "onDamaged", "onEnemyDestroyed"];
export const isOptionalSkill = (sk: { trigger: AutoTrigger; optional?: boolean }) =>
  OPTIONAL_TRIGGERS.includes(sk.trigger) && (sk.optional ?? DEFAULT_OPTIONAL.includes(sk.trigger));
// ข้อเสนอให้ใช้ความสามารถ (ไม่บังคับ) ที่รอเจ้าของกดใช้
export interface AbilityOffer { id: string; cardId: string; fcUid?: string; skill: AutoSkill; turn: number; eventCardId?: string }

export interface AutoSkill {
  optional?: boolean;      // ไม่บังคับ (ดู isOptionalSkill) — ไม่ระบุ = ตามค่าเริ่มต้นของทริกเกอร์
  when?: SkillCond[];      // เงื่อนไขเพิ่มเติม: ต้องครบทุกข้อสกิลนี้จึงทำงาน (ไม่ใช้กับสกิลถาวร continuous)
  event?: EventFilter;     // ตัวกรองการ์ดที่ทำให้ทริกเกอร์ (เฉพาะ onOwnCast / onOppCast / onAllyCall / onAllyDestroyed)
  grantedBy?: string;   // ชื่อการ์ดที่ให้สกิลนี้มา (ผ่าน Soul / เงื่อนไข) — ใส่โดยเกมตอนคำนวณ ไม่ต้องตั้งเอง
  trigger: AutoTrigger;
  effects: AutoEffect[];
  name?: string;          // ชื่อคีย์เวิร์ดกำหนดเอง (แสดงเป็น 【ชื่อ】)
  help?: string;          // คำอธิบายเพิ่มเติมของคีย์เวิร์ดกำหนดเอง (แสดงบนการ์ด)
  timing?: CounterTiming; // ใช้กับ Counter / Counter Act (ค่าเริ่มต้น = ตอนศัตรูโจมตี)
  cost?: CounterCost;     // ใช้กับ Counter / Counter Act: ต้องจ่ายเกจ / Life เพิ่มเพื่อใช้
  maxPerTurn?: number;    // Counter 【Act】: ใช้ได้กี่ครั้งต่อเทิร์น (ไม่ระบุ = 1, 0 = ไม่จำกัด)
  nullifyProof?: boolean; // สกิลนี้ไม่สามารถถูกยกเลิก (Nullify) ได้ — แม้การ์ดถูก Nullify สกิลนี้ยังทำงาน
  choiceGroup?: number;   // กลุ่มตัวเลือก (1, 2, ...): สกิลที่ทริกเกอร์เดียวกันและอยู่กลุ่มเดียวกัน = "เลือกใช้ 1 อย่าง" ตอนทำงานผู้เล่นเลือกว่าจะใช้อันไหน ที่เหลือไม่ทำงาน
  choiceLabel?: string;   // ชื่อตัวเลือก (แสดงบนปุ่มเลือกและบนการ์ด)
}

export interface Card {
  id: string;
  name: string;
  image: string; // base64 data URL
  flagId: string;
  type: CardType;
  size: number; // 0-3
  power: number;
  defense: number;
  critical: number;
  callCost: number;
  callCostType: "Gauge" | "Life";
  extraFlagIds?: string[];         // World เพิ่มเติมของการ์ด (Dual World = 1 ตัว, Triple World = 2 ตัว ...) นอกเหนือจาก flagId หลัก
  castTiming?: "own" | "opponent" | "both"; // เฉพาะ Impact: ร่ายได้ใน Final Phase ของใคร (own = ของเรา [ค่าเริ่มต้น] · opponent = ของคู่แข่ง · both = ทั้งสองฝั่ง)
  castOppLifeMax?: number;         // เฉพาะ Impact: ร่ายได้เมื่อ Life ของศัตรูเหลือเท่านี้หรือต่ำกว่า (ไม่ใส่ = ไม่มีเงื่อนไข)
  monsterImpact?: boolean;         // มอนสเตอร์ไม้ตาย (Impact Monster): ลงสนามด้วยการ "Impact Call" ใน Final Phase เท่านั้น (เทิร์นละ 1 ใบ, จ่าย Call Cost ปกติ, นับเป็นการร่าย Impact) หรือถูกเอฟเฟกต์เรียกลงสนามได้ทุกเฟส
  transformCost?: number;          // มีค่า = มอนสเตอร์ใบนี้ Transform ได้ (จ่ายแล้วกลายเป็นไอเทมของเรา) ไม่ใส่ = Transform ไม่ได้
  transformCostType?: "Gauge" | "Life";
  transformCostExtra?: number;     // จ่ายอีกอย่างเพิ่ม (เหมือน callCostExtra)
  callCostExtra?: number; // จ่ายอีกอย่างเพิ่ม: จำนวนของทรัพยากรอีกชนิดที่ไม่ใช่ callCostType (เช่น จ่ายเกจ 2 + Life 1) 0/ไม่ใส่ = จ่ายอย่างเดียว
  customText: string; // รวมทุกข้อความ (คั่นด้วยบรรทัดใหม่) เก็บไว้เพื่อความเข้ากันได้กับการ์ดเก่า
  customTexts?: string[]; // สกิลอิสระหลายข้อ
  textBg?: "solid" | "soft" | "clear"; // พื้นหลังกล่องข้อความความสามารถบนการ์ด: solid = มีพื้นหลัง (ค่าเริ่มต้น) · soft = กึ่งโปร่ง · clear = ใส ไม่มีพื้นหลัง (ตกแต่งอย่างเดียว)
  flavorText?: string; // Flavor Text: คำพูด/เรื่องราวของการ์ด (แสดงเป็นตัวเอียงท้ายกล่องข้อความ ไม่มีผลต่อเกม)
  autoSkills: AutoSkill[];
  attribute?: string; // เช่น "Dragon / Warrior" แสดงใต้ชื่อการ์ด
  limitPerTurn?: number; // ใช้การ์ดชื่อนี้ได้กี่ครั้งต่อเทิร์น (ร่ายเวท / ใช้ Counter; นับรวมทุกใบชื่อเดียวกัน; ไม่ระบุหรือ 0 = ไม่จำกัด)
  callRequires?: string[]; // ต้องมีการ์ดชื่อเหล่านี้บนสนามของเราก่อนจึงลงการ์ดนี้ได้ และเมื่อลงแล้วการ์ดเหล่านั้นทั้งหมดจะเข้า Soul ของการ์ดนี้
  buddyPartners?: string[]; // ชื่อการ์ดที่อยู่ในช่องบัดดี้ร่วมกับการ์ดนี้ได้ (เช่น บัดดี้ 2-4 ตัว) — ถ้าการ์ดนี้เป็น Buddy ของเด็ค ตัวเหล่านี้ใส่ช่องบัดดี้ร่วมกันได้
  callSoulAny?: boolean;  // Call Cost แบบ Soul Charge "กี่ใบก็ได้": ผู้เล่นเลือกจำนวนการ์ดบนเด็ค (0 ถึงสูงสุด) ที่จะนำเข้า Soul ตอนลงสนาม (ใช้แทนค่าคงที่ callSoulFromDeck)
  callSoulMax?: number;   // เพดานของ callSoulAny (0/ไม่ใส่ = ไม่จำกัด ตามจำนวนการ์ดในเด็ค)
  callSoulFromDeck?: number; // Call Cost: นำการ์ดบนเด็ค N ใบเข้าโซลตอนลงสนาม
}

export interface Flag {
  id: string;
  name: string;
  image: string; // base64 data URL
  color: string; // hex theme color
  life: number;
  startHand: number;
  startGauge: number;
  effect: string;
  autoSkills?: AutoSkill[]; // ความสามารถประจำ Flag ที่เกมทำตามจริง (รองรับสกิลถาวร: บัฟมีเงื่อนไข/ให้คีย์เวิร์ด) — ช่อง effect ด้านบนเป็นข้อความอธิบายอย่างเดียว
  buddyIds?: string[]; // Buddy ประจำโลกนี้ (เลือกได้หลายตัว)
}

// กติกาที่ปรับแต่งได้ (เจ้าของห้องเป็นคนกำหนดตอนเล่นออนไลน์)
export interface RuleSet {
  maxSize: number;            // Size รวมสูงสุดของมอนสเตอร์ในสนาม (ปกติ 3)
  buddyCallLife: number;      // Life ที่ได้ตอน Buddy Call (ปกติ 1)
  firstTurnAttacks: number;   // จำนวนครั้งที่โจมตีได้ในเทิร์นแรกของผู้เล่นคนแรก (0 = ไม่จำกัด)
  useAttackPhase: boolean;    // แยก Attack Phase ออกจาก Main Phase
  enableCounter: boolean;     // เปิดระบบ Counter Act
  deckOutLose: boolean;       // เด็คหมดแล้วแพ้
  firstPlayer: "random" | "host" | "guest"; // ใครเริ่มก่อน
  firstPlayerDraws: boolean;  // ผู้เล่นคนแรกจั่วการ์ดใน Draw Phase ของเทิร์นแรกด้วย (กฏจริงข้าม)
  maxSet: number;             // จำนวนการ์ดที่ Set ได้สูงสุด
}

export const DEFAULT_RULES: RuleSet = {
  maxSize: 3,
  buddyCallLife: 1,
  firstTurnAttacks: 1,
  useAttackPhase: true,
  enableCounter: true,
  deckOutLose: true,
  firstPlayer: "random",
  firstPlayerDraws: true,
  maxSet: 2,
};

export type AttackTarget = { kind: "monster"; position: number } | { kind: "fighter" };

// คีย์เวิร์ดกำหนดเอง: ตั้งชื่อ + จังหวะที่ทำงาน + ชุดเอฟเฟกต์ แล้วกดใส่ในการ์ดใบไหนก็ได้
export interface CustomKeyword {
  id: string;
  name: string;
  trigger: AutoTrigger;
  timing?: CounterTiming;
  cost?: CounterCost;
  effects: AutoEffect[];
  help?: string;
}

export interface SpellWindow { casterSide: "host" | "guest"; cardId: string; negated: boolean; reduceBy?: number; impactCall?: { position: number; ignoreSize?: boolean; soulN?: number } } // impactCall = กำลัง Impact Call มอนสเตอร์ไม้ตาย (การ์ดยังไม่ลงสนาม รอผ่านจังหวะ Counter)
export interface PendingLook {
  side: "host" | "guest";
  cardId: string;          // การ์ดที่ใช้ความสามารถนี้
  cards: string[];         // การ์ดบนสุดของกองที่ถูกดู (ตามลำดับ)
  toHand: number; toDrop: number; toBottom: number;
  cont: { skills: AutoSkill[]; fcUid?: string } | null; // เอฟเฟกต์ที่เหลือหลังเลือกเสร็จ
  resumeCounter?: boolean; // ถ้าเกิดระหว่าง Counter ให้ไปต่อ (ต่อสู้/ปิดเวท) หลังเลือกเสร็จ
}

export interface PendingSoul {
  side: "host" | "guest";
  cardId: string;          // การ์ดที่ใช้ความสามารถนี้
  n: number;               // ถอดกี่ใบ
  candidates: string[];    // uid ของการ์ดของเรา (มอนสเตอร์/ไอเทม) ที่มี Soul พอ
  cont: { skills: AutoSkill[]; fcUid?: string; firstIsRest: boolean } | null; // เอฟเฟกต์ที่เหลือ (firstIsRest = รายการแรกคือส่วนที่เหลือของสกิลเดียวกัน ซึ่งจะไม่ทำถ้าไม่ถอด)
  mode?: "add" | "self";    // add = เลือกการ์ดที่จะ "รับ" Soul (chooseAddSoul) · self = เลือกการ์ดที่จะรับ "การ์ดใบนี้" เข้า Soul (selfToSoul)
  selfUid?: string;         // mode self: uid ของการ์ดที่จะย้ายตัวเองเข้า Soul
  src?: "drop" | "deck" | "hand" | "handDrop";    // แหล่งที่นำการ์ดเข้า Soul (mode add) · hand / handDrop = ผู้เล่นเลือกใบเอง
  filter?: string;          // ชนิดการ์ดที่ดึงจากสุสาน (mode add, src drop)
  resumeCounter?: boolean;
}

// รอผู้เล่นเลือก "เป้าหมาย" มอนสเตอร์ศัตรู สำหรับเอฟเฟกต์ ทำลาย / Rest / ยกเลิกความสามารถ / ดึงกลับมือ ฯลฯ
export interface PendingTarget {
  side: "host" | "guest";  // ผู้เลือก (ฝั่งที่ใช้เอฟเฟกต์)
  cardId: string;          // การ์ดที่ใช้เอฟเฟกต์
  effType: AutoEffectType; // ชนิดเอฟเฟกต์
  n: number;               // เลือกกี่ตัว
  candidates: string[];    // uid ของมอนสเตอร์ศัตรูที่เลือกได้
  cont: { skills: AutoSkill[]; fcUid?: string } | null; // เอฟเฟกต์ที่เหลือหลังเลือกเสร็จ
  resumeCounter?: boolean;
  choice?: { options: { label: string; skill: AutoSkill }[]; fcUid?: string }; // ถ้ามี = รอผู้เล่น "เลือกความสามารถ 1 อย่าง" (ไม่ใช่เลือกเป้าหมาย; candidates ว่าง)
  noStand?: boolean;       // ตัวที่เลือกจะถูกห้าม Stand ด้วย
  noStandMode?: "turn" | "next";
}

export interface BattleState {
  attackerSide: "host" | "guest";
  attackerUid: string;     // ตัวนำ
  linkUids: string[];      // ผู้โจมตีทั้งหมด (รวมตัวนำ) ถ้ามากกว่า 1 = Link Attack
  target: AttackTarget;
  negated: boolean;
  sweep?: boolean;         // การโจมตีนี้เป็นแบบ "โจมตีทุกใบในสนามและผู้เล่น" (จากความสามารถ sweepAttack) — คิดผลทีละมอนสเตอร์แล้วค่อยโจมตีผู้เล่น
  reduceBy?: number;       // Counter ลดความเสียหายที่ผู้ป้องกันจะได้รับจากการโจมตีนี้ลงกี่หน่วย (รวมทุกใบ)
  triggered?: boolean;     // เอฟเฟกต์ "เมื่อโจมตี" ของผู้โจมตีทำงานแล้ว (ทำงานหลังจังหวะ Counter ไม่ใช่ตอนประกาศ)
}

export interface Deck {
  id: string;
  name: string;
  flagId: string;
  cardIds: string[];
  buddyId: string | null;   // Buddy ตัวหลัก (= buddyIds[0])
  buddyIds?: string[];      // Buddy ทั้งหมดในช่องบัดดี้ (1-4 ตัว) ตัวแรกคือตัวหลัก
}

export type CardState = "stand" | "rest";

// ที่มาของตัวเลขสถานะก้อนหนึ่ง (ใช้แสดง "8000 = พื้นฐาน 5000 + …")
export type StatSrc = { stat: "power" | "defense" | "critical" | "size"; v: number; label: string };

export interface FieldCard {
  uid: string; // unique instance id
  cardId: string;
  position: number; // 0=left,1=center,2=right (monster) ; 0 item slot
  state: CardState;
  tempPower: number; // temporary power buff (reset ทุกจบเทิร์น)
  tempCritical: number;
  tempDefense: number;
  attacks: number; // จำนวนครั้งที่โจมตีแล้วในเทิร์นนี้
  soul: string[]; // การ์ดใต้การ์ดนี้ (Soul)
  noStandNext?: boolean; // ห้าม Stand ในช่วง Stand ต้นเทิร์นถัดไปของเจ้าของ (ใช้ครั้งเดียวแล้วหมด)
  noStandTurn?: number; // เทิร์นที่ถูกห้าม Stand (ไม่สามารถ Stand ได้จนจบเทิร์นนั้น)
  movedTurn?: number; // เทิร์นที่ใช้ Move ไปแล้ว
  counterUsedTurn?: number; // เทิร์นที่ใช้ Counter Act จากสนามไปแล้ว (ใช้ได้ 1 ครั้งต่อเทิร์น)
  counterUsedSkills?: number[]; // ดัชนีสกิล Counter Act (ใน autoSkills) ที่ใช้ไปแล้วในเทิร์น counterUsedTurn — การ์ดที่มี Act หลายอันใช้ได้อันละ 1 ครั้งต่อเทิร์น
  guardUsed?: boolean;
  auraPower?: number;   // บัฟต่อเนื่องจากการ์ด Set (คำนวณใหม่ทุกครั้ง)
  auraCritical?: number;
  auraDefense?: number;
  manualPower?: number;    // Sandbox: ค่าที่ปรับเองด้วยมือ (คงอยู่ตราบที่การ์ดอยู่บนสนาม)
  manualCritical?: number;
  manualDefense?: number;
  grantedSkills?: AutoSkill[]; // ความสามารถที่ได้รับจากการ์ดใน Soul (soulGrant) — คำนวณใหม่ทุก action
  tempGrantedSkills?: AutoSkill[]; // ความสามารถที่ได้รับชั่วคราวจนจบเทิร์น (เช่น condBuff ที่ตั้งทริกเกอร์ไม่ใช่ "ถาวร")
  auraSrc?: StatSrc[];     // ที่มาของค่า aura แต่ละก้อน (Set / เงื่อนไข / โซล) — ไว้แสดงตอนวางเมาส์ที่ตัวเลข
  tempSrc?: StatSrc[];     // ที่มาของบัฟชั่วคราวจนจบเทิร์น
  auraSize?: number;       // Size ที่เปลี่ยนจากสกิลถาวรแบบมีเงื่อนไข (คำนวณใหม่ทุก action)
  tempSize?: number;       // Size ที่เปลี่ยนชั่วคราวจนจบเทิร์น (จากสกิลแบบมีเงื่อนไขที่ทำงานตอนลงสนาม/โจมตี ฯลฯ)
  crossnized?: string[];   // LGND-Crossnize: cardId ของการ์ดที่ผสานอยู่ใน soul (ถอดออกไม่ได้ · ได้ Power/Critical และความสามารถของมัน)
  manualSize?: number;     // Sandbox: ปรับ Size ด้วยมือ (บวก/ลบจาก Size ของการ์ด) คงอยู่ตราบที่การ์ดอยู่บนสนาม
  nullified?: boolean; // ถูก Nullify: ความสามารถหลัก (Soulguard ฯลฯ) ไม่ทำงานจนจบเทิร์น
}

// Sandbox: ค่าที่ปรับเองของการ์ดบนมือ (บวก/ลบจากค่าพื้นฐานของการ์ด) — จะติดไปกับการ์ดตอนลงสนาม
export interface HandMod {
  id: string;        // cardId ที่ปรับ (ใช้ตรวจว่ายังเป็นการ์ดใบเดิม)
  power?: number;
  defense?: number;
  critical?: number;
  size?: number;
}

export interface PlayerState {
  life: number;
  gauge: number; // = gaugePile.length เสมอ (เก็บไว้ให้ UI ใช้)
  gaugePile: string[]; // การ์ดในเกจ (คว่ำ) เวลาจ่ายเกจจะย้ายไปสุสาน
  deck: string[]; // remaining card ids
  hand: string[];
  cnt?: { game: Record<string, number>; turnNo: number; turn: Record<string, number> }; // ตัวนับเหตุการณ์ (ตี/โดนตี/ร่ายเวท/ ...) สำหรับเงื่อนไข "จำนวนครั้ง" — ดู bumpCounter
  handMods?: (HandMod | null)[]; // Sandbox: ค่าที่ปรับเองของการ์ดในมือ (index ตรงกับ hand) — ดูแลให้ตรงกันโดย reconcileHandMods
  dropZone: string[];
  setZone: string[];
  setSoul?: string[][]; // Soul ใต้การ์ด Set แต่ละใบ (index ตรงกับ setZone) — ลงสุสานเมื่อการ์ด Set ออกจากช่อง
  cardUses?: Record<string, number>; // จำนวนครั้งที่ใช้การ์ดแต่ละชื่อ (ตาม limitPerTurn) ในเทิร์น cardUsesTurn
  cardUsesTurn?: number;
  setActUses?: Record<string, number>; // จำนวนครั้งที่ใช้ Counter 【Act】 ของการ์ด Set ในเทิร์นที่ระบุใน setActUsed
  setActUsed?: Record<string, number>; // ใช้ Counter 【Act】 ของการ์ด Set ไปแล้วในเทิร์นไหน (key = ชื่อไอดี#ลำดับ) // การ์ดที่ Set ไว้ (คว่ำ) ใช้เป็น Counter Act ได้
  monsters: FieldCard[];
  item: FieldCard | null;
  extraItems?: FieldCard[]; // ไอเทมเพิ่มเติม (ใส่ได้หลายใบจากความสามารถ) — ช่อง item คือใบหลัก; ถ้า item ว่างจะไม่มีใบเพิ่มเติม
  flagId: string;
  buddyId: string | null;
  buddyIds?: string[];        // Buddy ทั้งหมดของผู้เล่น (1-4 ตัว)
  buddiesCalled?: string[];   // Buddy ที่ Buddy Call ไปแล้ว (ตัวละครั้งเดียวต่อเกม)
  abilityOffers?: AbilityOffer[]; // ความสามารถแบบไม่บังคับที่รอกดใช้ (ภายในเทิร์นที่เกิดเหตุ)
  soulCallOffers?: { cardId: string; from: "hand" | "drop"; turn: number }[]; // การ์ดที่เพิ่งออกจาก Soul และมีความสามารถ "คอลลงช่องใดก็ได้" — กดใช้ได้ภายในเทิร์นนั้น
  buddyCalledThisGame: boolean; // true เมื่อ Buddy ทุกตัว Buddy Call ครบแล้ว
  flagName?: string;            // ชื่อ Flag (ไว้แสดงที่มาของบัฟจากความสามารถประจำ Flag)
  flagSkills?: AutoSkill[];     // ความสามารถประจำ Flag (คัดลอกจาก Flag ตอนเริ่มเกม — ซิงก์ไปกับสถานะเกมให้อีกฝั่งด้วย)
  calledIds?: string[];         // การ์ด (ไม่ซ้ำ) ที่เราเคยคอลลงสนามในเกมนี้ — ใช้กับเงื่อนไขนับประวัติ calledDistinct
  impactCalledTurn?: number; // เทิร์นที่ Impact Call มอนสเตอร์ไม้ตายไปแล้ว (ทำได้เทิร์นละ 1 ใบ; การลงด้วยเอฟเฟกต์ไม่นับ)
  soulguardOff?: boolean; // ปิดการใช้ Soulguard อัตโนมัติ (ผู้เล่นเลือกไม่ใช้ได้)
}

export interface GameState {
  turn: number;
  currentTurn: "host" | "guest";
  phase: "draw" | "charge" | "main" | "attack" | "final";
  rules: RuleSet;
  mulligan: { host: boolean; guest: boolean }; // เลือกเปลี่ยนมือเริ่มต้นเสร็จแล้วหรือยัง
  battle: BattleState | null;
  spellReduce?: { side: "host" | "guest"; by: number } | null; // ระหว่างเวทกำลังทำงาน: ดาเมจตรงที่ฝั่งนี้ได้รับถูกลดลงตามจำนวนนี้ (จาก Counter reduceDamage)
  spellWindow?: SpellWindow | null; // รอฝั่งตรงข้ามตัดสินใจ Counter ต่อเวทที่เพิ่งร่าย
  pendingLook?: PendingLook | null; // รอผู้เล่นเลือกการ์ดหลังดูกอง
  pendingZoneCall?: {                   // รอผู้เล่นเลือกมอนสเตอร์จากสุสาน/เด็คเพื่อคอลลงสนาม (callFromZone)
    side: "host" | "guest"; cardId: string; n: number; zones: CallZone[];
    kind?: "Monster" | "Item" | "Hand"; // Item = เลือกไอเทมมาติดตั้งเพิ่ม (equipItemFromZone) · Hand = เลือกการ์ดจากสุสาน/เด็คขึ้นมือ (namedToHand / recoverFromDrop) · ไม่ระบุ = มอนสเตอร์ (callFromZone)
    typeFilter?: string; holdSelf?: boolean; // Hand: กรองชนิดการ์ด (Monster/Spell/Item/Impact) · holdSelf = เวทที่กำลังใช้อยู่ในสุสานแล้ว ไม่นับเป็นใบที่เลือกได้
    condMatch?: "attr" | "name"; condText?: string; pay?: boolean; shuffle?: boolean; usedDeck?: boolean;
    cont: { skills: AutoSkill[]; fcUid?: string } | null; resumeCounter?: boolean;
  } | null;
  pendingFreeCall?: { queue: { side: "host" | "guest"; cardId: string }[] } | null; // รอผู้เล่นตัดสินใจ Call การ์ดจากสุสานโดยไม่จ่าย Call Cost (dropCallFree) — คนแรกในคิวคือผู้ตัดสินใจ
  pendingSoul?: PendingSoul | null; // รอผู้เล่นเลือกการ์ดที่จะถอด Soul
  pendingTarget?: PendingTarget | null; // รอผู้เล่นเลือกเป้าหมายมอนสเตอร์ศัตรู
  endPhaseRequest?: "host" | "guest" | null; // มีเอฟเฟกต์ endOppPhase รอให้จังหวะ Counter/ต่อสู้จบก่อนแล้วค่อยจบเฟสของคู่แข่ง (ค่า = เจ้าของเอฟเฟกต์)
  moveWindow?: "host" | "guest" | null; // ฝั่งป้องกันกำลังเลือก Move ตอนเริ่ม Attack Phase // การโจมตีที่กำลังรอ Counter
  firstPlayer: "host" | "guest";
  attacksThisTurn: number; // ใช้จำกัดเทิร์นแรกของผู้เล่นคนแรก
  rev: number; // เลขเวอร์ชัน state ใช้กันข้อมูลทับกันตอนออนไลน์
  host: PlayerState;
  guest: PlayerState;
  log: string[];
  winner: "host" | "guest" | null;
  fx?: FxEvent[];   // เหตุการณ์ล่าสุด (ใช้เล่นอนิเมชัน)
  fxSeq?: number;   // เลข id ล่าสุดของ fx
}

// เหตุการณ์สำหรับเล่นอนิเมชันฝั่ง UI (engine เป็นคนส่ง ซิงค์ไปกับ state จึงเห็นเหมือนกันทั้งสองฝั่ง)
// pos: ช่องมอนสเตอร์ 0-2, ไอเทม = -1
export type FxEvent = { id: number } & (
  | { k: "attack"; side: "host" | "guest"; uids: string[]; units: { uid: string; cardId: string; pos: number }[]; target: AttackTarget }
  | { k: "life"; side: "host" | "guest"; delta: number }
  | { k: "destroy"; side: "host" | "guest"; uid: string; cardId: string; pos: number }
  | { k: "guard"; side: "host" | "guest"; uid: string; pos: number; left: number }
  | { k: "soulIn"; side: "host" | "guest"; uid: string; pos: number; n: number; from?: "deck" | "drop" }
  | { k: "soulOut"; side: "host" | "guest"; uid: string; pos: number; n: number }
  | { k: "call"; side: "host" | "guest"; uid: string; pos: number; buddy: boolean }
  | { k: "cast"; side: "host" | "guest"; cardId: string; label: string }
  | { k: "charge"; side: "host" | "guest"; n: number }
  | { k: "draw"; side: "host" | "guest"; n: number }
  | { k: "negate"; side: "host" | "guest" }
  | { k: "shuffle"; side: "host" | "guest" }
);
export type FxInput = FxEvent extends infer E ? (E extends FxEvent ? Omit<E, "id"> : never) : never;

export interface SyncMessage {
  type: "state" | "action" | "chat" | "hello" | "requestSync" | "image" | "needImages" | "playmat" | "cardback";
  cardback?: { preset: string; image?: string }; // ลายหลังการ์ดของผู้ส่ง (ตกแต่ง) ให้อีกฝั่งเห็น
  playmat?: { preset: string; image?: string; dim: number }; // ธีมสนามของผู้ส่ง (ตกแต่ง) ให้อีกฝั่งเห็น
  name?: string;                  // ชื่อผู้เล่นของผู้ส่ง (แนบไปกับ hello / state ตอนจับคู่)
  imageFor?: { id: string; image: string };
  names?: { host: string; guest: string }; // state (ส่งให้ผู้ชม): ชื่อผู้เล่นสองฝั่ง
  ids?: string[];
  state?: GameState;
  action?: string;
  text?: string;
  deck?: Deck;
  cards?: { [id: string]: Card };
  flags?: { [id: string]: Flag };
  auto?: boolean;                 // state: เปลี่ยนจากระบบอัตโนมัติ (บอท / Draw อัตโนมัติ) — ไม่นับเป็นขั้นที่ย้อนได้
  undo?: "last" | "turn";         // state: ผลจากการกดย้อนกลับ (ให้อีกฝั่งดึงประวัติของตัวเองถอยตาม)
  undoNote?: string;              // ข้อความบอกอีกฝั่งว่าย้อนอะไร
}

// รายการสกิลอิสระของการ์ด (รองรับการ์ดเก่าที่มีแต่ customText)
export function customTextList(card: { customText?: string; customTexts?: string[] }): string[] {
  if (card.customTexts) return card.customTexts.map(t => t.trim()).filter(Boolean);
  return card.customText?.trim() ? [card.customText.trim()] : [];
}

// Call Cost แยกเป็นเกจ / Life (การ์ดจ่ายได้ทั้งสองอย่างพร้อมกัน)
export function callCostAmounts(card: Pick<Card, "callCost" | "callCostType" | "callCostExtra">): { gauge: number; life: number } {
  const main = Math.max(0, card.callCost || 0);
  const extra = Math.max(0, Math.floor(card.callCostExtra ?? 0));
  return card.callCostType === "Life" ? { gauge: extra, life: main } : { gauge: main, life: extra };
}
// ข้อความสั้น เช่น "เกจ 2 + Life 1" (ถ้าเป็น 0 ทั้งคู่ = "เกจ 0")
export function callCostLabel(card: Pick<Card, "callCost" | "callCostType" | "callCostExtra">): string {
  const a = callCostAmounts(card);
  const parts: string[] = [];
  if (a.gauge > 0) parts.push(`เกจ ${a.gauge}`);
  if (a.life > 0) parts.push(`Life ${a.life}`);
  return parts.length ? parts.join(" + ") : `${card.callCostType === "Life" ? "Life" : "เกจ"} 0`;
}

// Transform: มอนสเตอร์ที่กำหนดค่า Transform ไว้ ใช้จากมือหรือจากสนามเพื่อจ่ายแล้วกลายเป็นไอเทม
export function canTransform(card: Pick<Card, "type" | "transformCost">): boolean {
  return card.type === "Monster" && typeof card.transformCost === "number";
}
export function transformCostAmounts(card: Pick<Card, "transformCost" | "transformCostType" | "transformCostExtra">): { gauge: number; life: number } {
  return callCostAmounts({ callCost: card.transformCost ?? 0, callCostType: card.transformCostType ?? "Gauge", callCostExtra: card.transformCostExtra });
}
export function transformCostLabel(card: Pick<Card, "transformCost" | "transformCostType" | "transformCostExtra">): string {
  return callCostLabel({ callCost: card.transformCost ?? 0, callCostType: card.transformCostType ?? "Gauge", callCostExtra: card.transformCostExtra });
}


// ---------------- Buddy หลายตัว (ช่องบัดดี้ 1-4 ตัว) ----------------
export const MAX_BUDDIES = 4;

// รายชื่อ Buddy ของเด็ค/ผู้เล่น (รองรับข้อมูลเก่าที่มีแค่ buddyId)
export function deckBuddies(d: { buddyId?: string | null; buddyIds?: string[] }): string[] {
  const ids = d.buddyIds && d.buddyIds.length > 0 ? d.buddyIds : d.buddyId ? [d.buddyId] : [];
  return ids.filter((id, i) => ids.indexOf(id) === i).slice(0, MAX_BUDDIES);
}

const normName = (s: string) => s.trim().toLowerCase();

// สองใบอยู่ช่องบัดดี้ร่วมกันได้ไหม: ใบใดใบหนึ่งระบุชื่ออีกใบไว้ใน buddyPartners
export function canShareBuddy(a: Card, b: Card): boolean {
  if (a.id === b.id) return false;
  const lists = (x: Card, y: Card) => (x.buddyPartners ?? []).some(n => normName(n) === normName(y.name));
  return lists(a, b) || lists(b, a);
}

// ตัด Buddy ที่ไม่เชื่อมกับตัวแรกออก (เช่น เอา A ออกแล้ว B/C ที่ A เป็นผู้อนุญาตต้องหายตาม)
export function pruneBuddies(ids: string[], cards: Card[]): string[] {
  if (ids.length <= 1) return ids;
  const byId = (id: string) => cards.find(c => c.id === id);
  const keep = [ids[0]];
  let grew = true;
  while (grew) {
    grew = false;
    ids.forEach(id => {
      if (keep.includes(id)) return;
      const c = byId(id);
      if (c && keep.some(k => { const kc = byId(k); return !!kc && canShareBuddy(kc, c); })) { keep.push(id); grew = true; }
    });
  }
  return ids.filter(id => keep.includes(id));
}

// มอนสเตอร์ไม้ตาย: นับเป็นทั้ง Monster และ Impact
export function isMonsterImpact(card: Pick<Card, "type" | "monsterImpact"> | undefined | null): boolean {
  return !!card && card.type === "Monster" && !!card.monsterImpact;
}
// ใบนี้ตรงกับชนิดที่กรอง (any = ทุกชนิด) — มอนสเตอร์ไม้ตายตรงทั้ง Monster และ Impact
export function matchesType(card: Pick<Card, "type" | "monsterImpact"> | undefined | null, filter?: string): boolean {
  const list = (filter ?? "").split(",").map(x => x.trim()).filter(Boolean);
  if (list.length === 0 || list.includes("any") || list.includes("all")) return true; // ว่าง / any / all = ทุกชนิด
  if (!card) return false;
  // เลือกหลายชนิด = ตรงชนิดใดชนิดหนึ่งก็พอ (มอนสเตอร์ไม้ตายนับเป็นทั้ง Monster และ Impact) — ค่าที่ไม่รู้จักไม่ตรงอะไร เหมือนเดิม
  return list.some(k => card.type === k || (k === "Impact" && isMonsterImpact(card)));
}
// "Monster,Spell" -> ["Monster","Spell"]; "any"/ว่าง -> [] (= ทุกชนิด) — ใช้กับหน้าแก้ไขและข้อความบนการ์ด
export function parseTypeFilter(filter?: string): CardFilter[] {
  if (!filter) return [];
  const list = filter.split(",").map(x => x.trim()).filter(Boolean);
  if (list.length === 0 || list.includes("any") || list.includes("all")) return [];
  return list.filter((x): x is CardFilter => x === "Monster" || x === "Spell" || x === "Item" || x === "Impact");
}
// เลือกครบทั้ง 4 ชนิด หรือไม่เลือกเลย = ทุกชนิด (เก็บเป็น undefined)
export function joinTypeFilter(kinds: CardFilter[]): string | undefined {
  const order: CardFilter[] = ["Monster", "Spell", "Item", "Impact"];
  const u = order.filter(k => kinds.includes(k));
  return u.length === 0 || u.length === order.length ? undefined : u.join(",");
}

// Counter "คอลการ์ดใบนี้จากมือ": คืนเอฟเฟกต์ callSelf ของสกิล Counter (ถ้าการ์ดเป็นมอนสเตอร์และมีเอฟเฟกต์นี้)
export function callSelfEffect(card: Pick<Card, "type" | "autoSkills"> | undefined | null, trig: AutoTrigger = "onCounter"): AutoEffect | undefined {
  if (!card || card.type !== "Monster") return undefined;
  for (const sk of card.autoSkills ?? []) {
    if (sk.trigger !== trig) continue;
    const e = sk.effects.find(x => x.type === "callSelf");
    if (e) return e;
  }
  return undefined;
}

// Call Cost หลังหักตัวลด (ลดจากค่าหลัก: เกจหรือ Life ตามชนิด Call Cost ของการ์ด ต่ำสุด 0)
export function withCallCostReduced<T extends { callCost: number }>(card: T, n: number): T {
  return n > 0 ? { ...card, callCost: Math.max(0, (card.callCost || 0) - n) } : card;
}

// เงื่อนไขการร่าย Impact: คืนข้อความอธิบายเป็นภาษาไทย (ใช้แสดงบนการ์ด/ตัวแก้ไข) หรือ "" ถ้าไม่มีเงื่อนไขพิเศษ
export function impactCastCondText(card: Pick<Card, "type" | "castTiming" | "castOppLifeMax"> | undefined | null): string {
  if (!card || card.type !== "Impact") return "";
  const t = card.castTiming ?? "own";
  const when = t === "both" ? "Final Phase ของเราหรือของคู่แข่ง" : t === "opponent" ? "Final Phase ของคู่แข่ง" : "";
  const life = card.castOppLifeMax !== undefined && card.castOppLifeMax !== null ? `เมื่อ Life ของศัตรูเหลือ ${card.castOppLifeMax} หรือต่ำกว่า` : "";
  if (!when && !life) return "";
  return `ร่ายได้ใน ${when || "Final Phase ของเรา"}${life ? ` ${life}` : ""}`;
}

// World ทั้งหมดของการ์ด (หลัก + เพิ่มเติม ไม่ซ้ำ ตัดค่าว่าง) — การ์ด Dual World / Triple World ฯลฯ
export function cardWorldIds(card: { flagId: string; extraFlagIds?: string[] } | undefined | null): string[] {
  if (!card) return [];
  return [...new Set([card.flagId, ...(card.extraFlagIds ?? [])].filter(Boolean))];
}
export function worldCountLabel(n: number): string {
  return n === 2 ? "Dual World" : n === 3 ? "Triple World" : n === 4 ? "Quad World" : n > 4 ? `${n}-World` : "";
}
