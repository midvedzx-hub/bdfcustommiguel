import type { CallZone } from "@/types";
import { Trash2 } from "lucide-react";
import { getFlagsCached } from "@/storage";
import type { AutoEffect, AutoEffectType, AutoSkill, CounterCost, CounterTiming, CounterKey, EventFilter, SkillCond, SkillCondKind } from "@/types";
import { OPTIONAL_TRIGGERS, isOptionalSkill, COND_KIND_LABELS, COUNTER_LABELS, EFFECT_LABELS, SOUL_GRANT_KEYWORDS, condBuffAmounts, parseTypeFilter, joinTypeFilter } from "@/types";
import { KEYWORD_DEFS } from "@/game/keywords";
import { EffectSelect } from "@/components/EffectPicker";

const sel = "bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-sm";
const num = "bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-sm";

// แถวเอฟเฟกต์ 1 รายการ (ใช้ร่วมกันใน Card Studio และตัวสร้างคีย์เวิร์ดกำหนดเอง)
export function EffectRow({ eff, onChange, onRemove }: { eff: AutoEffect; onChange: (e: AutoEffect) => void; onRemove: () => void }) {
  return (
    <div className="flex items-center gap-2 mb-2 flex-wrap">
      <EffectSelect value={eff.type} onChange={t => onChange({ ...eff, type: t })} className="flex-1 min-w-[10rem]" />
      {eff.type === "kw" && (
        <select value={eff.name ?? ""} onChange={e => onChange({ ...eff, name: e.target.value })} className={sel}>
          <option value="">เลือกคีย์เวิร์ด…</option>
          {KEYWORD_DEFS.filter(k => !k.engine).map(k => <option key={k.id} value={k.id}>{k.id}</option>)}
        </select>
      )}
      {eff.type === "handBuff" && (() => {
        const amt = condBuffAmounts(eff);
        const setAmt = (k: "bPower" | "bCritical" | "bDefense" | "bSize", v: number) => onChange({ ...eff, bPower: amt.power, bCritical: amt.critical, bDefense: amt.defense, bSize: amt.size, [k]: v });
        const numIn = (label: string, k: "bPower" | "bCritical" | "bDefense" | "bSize", val: number, w: string) => (
          <label className="flex items-center gap-1">{label}
            <input type="number" value={val} onChange={e => setAmt(k, parseInt(e.target.value) || 0)} className={`${num} !py-0.5 text-xs ${w}`} />
          </label>
        );
        return (
          <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-1">
            <span>การ์ดบนมือของเราได้รับ:</span>
            {numIn("Power", "bPower", amt.power, "w-20")}
            {numIn("Critical", "bCritical", amt.critical, "w-14")}
            {numIn("Defense", "bDefense", amt.defense, "w-20")}
            {numIn("Size (ลบ = ลด)", "bSize", amt.size, "w-14")}
            <span className="basis-full" />
            <span>เฉพาะการ์ดที่</span>
            <select value={eff.condMatch ?? "attr"} onChange={e => onChange({ ...eff, condMatch: e.target.value as "attr" | "name" })} className={`${sel} !py-0.5 text-xs`}>
              <option value="attr">มีคุณสมบัติ</option>
              <option value="name">ชื่อ</option>
            </select>
            <input value={eff.condText ?? ""} onChange={e => onChange({ ...eff, condText: e.target.value })} placeholder="เช่น Magia (ว่าง = ทุกใบในมือ)" className={`${num} !py-0.5 text-xs w-56`} />
            <label className="flex items-center gap-1"><input type="checkbox" checked={!!eff.handOnly} onChange={e => onChange({ ...eff, handOnly: e.target.checked })} /> เฉพาะตอนอยู่บนมือ (ไม่คงบัฟหลังลงสนาม)</label>
            <p className="basis-full text-slate-500">ใช้กับสกิลแบบ “ถาวร” · มีผลตราบที่การ์ดนี้อยู่บนสนาม (หรือเป็น Set ที่เปิดอยู่) · การ์ดบนมือจะแสดงค่าที่บัฟแล้ว และ Size ที่ลดนับตอนเช็กลงสนาม · ถ้าไม่ติ๊ก “เฉพาะตอนอยู่บนมือ” การ์ดที่ตรงเงื่อนไขบนสนามก็ได้บัฟต่อ (ไม่นับการ์ดใบนี้เอง) · บัฟหายทันทีเมื่อการ์ดนี้ออกจากสนาม</p>
          </div>
        );
      })()}
      {eff.type === "selfToSoul" && (
        <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-1">
          <span>นำการ์ดใบนี้เข้า Soul ของการ์ดอื่นบนสนามของเราที่</span>
          <select value={eff.condMatch ?? "attr"} onChange={e => onChange({ ...eff, condMatch: e.target.value as "attr" | "name" })} className={`${sel} !py-0.5 text-xs`}>
            <option value="attr">มีคุณสมบัติ</option>
            <option value="name">ชื่อ</option>
          </select>
          <input value={eff.condText ?? ""} onChange={e => onChange({ ...eff, condText: e.target.value })} placeholder="เช่น Aerufaria Magika (ว่าง = การ์ดอื่นใดก็ได้)" className={`${num} !py-0.5 text-xs w-60`} />
          <p className="basis-full text-slate-500">ใช้กับสกิล “Counter 【Act】” (หรือตัวกระตุ้นอื่นของการ์ดบนสนาม) · มีการ์ดเป้าหมายใบเดียว = นำเข้าทันที หลายใบ = ให้เลือก · ไม่มีการ์ดที่ตรงเงื่อนไข = ใช้ Counter นี้ไม่ได้ · Soul เดิมของการ์ดนี้ลงสุสาน</p>
        </div>
      )}
      {eff.type === "chooseAddSoul" && (
        <select value={eff.soulSrc ?? "drop"} onChange={e => onChange({ ...eff, soulSrc: e.target.value as "drop" | "deck" | "hand" | "handDrop" })} className={sel} title="แหล่งที่นำการ์ดเข้า Soul">
          <option value="drop">จากสุสาน (ใบล่าสุดก่อน)</option>
          <option value="hand">จากมือ (เลือกใบเอง)</option>
          <option value="handDrop">จากมือหรือสุสาน (เลือกใบเอง)</option>
          <option value="deck">จากบนกองเด็ค</option>
        </select>
      )}
      {(eff.type === "dropToSoul" || eff.type === "recoverFromDrop" || eff.type === "dropToDeckBottom" || (eff.type === "chooseAddSoul" && (eff.soulSrc ?? "drop") !== "deck")) && (
        <TypeChips value={eff.filter} onChange={f => onChange({ ...eff, filter: f })} />
      )}
      {eff.type === "dropToDeckBottom" && (
        <>
          <label className="flex items-center gap-1 text-xs text-slate-300"><input type="checkbox" checked={!!eff.allCards} onChange={e => onChange({ ...eff, allCards: e.target.checked || undefined })} /> ทั้งหมด</label>
          <label className="flex items-center gap-1 text-xs text-slate-300"><input type="checkbox" checked={!!eff.shuffleAfter} onChange={e => onChange({ ...eff, shuffleAfter: e.target.checked || undefined })} /> สับเด็คหลังใส่</label>
        </>
      )}
      {eff.type !== "condBuff" && eff.type !== "handBuff" && eff.type !== "selfToSoul" && eff.type !== "soulGrant" && eff.type !== "soulCond" && eff.type !== "destroyWeaker" && eff.type !== "callSelf" && eff.type !== "protectDestroy" && eff.type !== "sweepAttack" && eff.type !== "nullifyProofSelf" && eff.type !== "shuffleDeck" && !(eff.type === "dropToDeckBottom" && eff.allCards) && <input type="number" min={1} title={EFFECT_LABELS.find(x => x.value === eff.type)?.hint} value={eff.value} onChange={e => onChange({ ...eff, value: parseInt(e.target.value) || 1 })} className={`${num} w-16`} />}
      <button onClick={onRemove} className="p-1 bg-red-900 hover:bg-red-800 rounded-lg"><Trash2 size={12} /></button>
      {(eff.type === "nullifyOpponentMonster" || eff.type === "restOpponent") && (
        <label className="basis-full flex items-center gap-1.5 text-xs text-slate-300 pl-1 cursor-pointer">
          <input type="checkbox" checked={!!eff.noStand} onChange={e => onChange({ ...eff, noStand: e.target.checked })} />
          และการ์ดที่เลือกนั้นไม่สามารถ Stand ได้ (ใช้ตัวเดียวกับที่เลือก ไม่ต้องเลือกซ้ำ)
          {eff.noStand && (
            <select value={eff.noStandMode ?? "turn"} onClick={e => e.stopPropagation()} onChange={e => onChange({ ...eff, noStandMode: e.target.value as "turn" | "next" })} className={`${sel} !py-0.5 text-xs`}>
              <option value="turn">ในเทิร์นนี้</option>
              <option value="next">รวมช่วง Stand ของเทิร์นถัดไป</option>
            </select>
          )}
        </label>
      )}
      {eff.type === "noStandOpponentMonster" && (
        <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-1">
          <span>ห้าม Stand</span>
          <select value={eff.noStandMode ?? "turn"} onChange={e => onChange({ ...eff, noStandMode: e.target.value as "turn" | "next" })} className={`${sel} !py-0.5 text-xs`}>
            <option value="turn">ในเทิร์นนี้ (Stand กลับจาก Double Attack / เอฟเฟกต์ Stand ไม่ได้)</option>
            <option value="next">รวมช่วง Stand ต้นเทิร์นถัดไปของเจ้าของ (ค้าง Rest 1 รอบ)</option>
          </select>
        </div>
      )}
      {eff.type === "noStandOpponentMonster" && (
        <p className="basis-full text-xs text-slate-500 pl-1">เลือกมอนสเตอร์ศัตรู (ถ้ามีมากกว่าจำนวนที่ระบุ จะให้ผู้เล่นเลือกเอง) · ตัวที่ถูกห้ามจะ Stand กลับไม่ได้จนจบเทิร์นนี้ เช่น Stand กลับจาก Double Attack หรือจากเอฟเฟกต์ Stand · ถ้าอยากให้พ่วงกับ Nullify / Rest ตัวเดียวกัน ให้ติ๊กช่อง “ไม่สามารถ Stand ได้” ในเอฟเฟกต์นั้นแทน</p>
      )}
      {eff.type === "nullifyProofSelf" && (
        <p className="basis-full text-xs text-slate-500 pl-1">ใส่ในสกิลเดียวกับเอฟเฟกต์ที่ต้องการป้องกัน — สกิลนี้ทั้งสกิลจะไม่ถูก Nullify (ต่างจาก “ไม่สามารถถูกยกเลิกความสามารถได้” ของหมวดป้องกันที่คุ้มครองทั้งการ์ด) · ทำงานเหมือนช่องติ๊ก “ความสามารถนี้ไม่สามารถถูกยกเลิกด้วยความสามารถได้” ที่หัวสกิล</p>
      )}
      {eff.type === "callCostAura" && (
        <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-1">
          <span>ลด Call Cost ของการ์ดที่มีชื่อ</span>
          <input value={eff.redName ?? ""} onChange={e => onChange({ ...eff, redName: e.target.value })} placeholder="เช่น Albis Wis (หลายชื่อคั่นด้วย , พิมพ์บางส่วนได้)" className={`${num} !py-0.5 text-xs w-64`} />
          <span>หรือคุณสมบัติ</span>
          <input value={eff.redAttr ?? ""} onChange={e => onChange({ ...eff, redAttr: e.target.value })} placeholder="เช่น Dragon (หลายค่าคั่นด้วย ,)" className={`${num} !py-0.5 text-xs w-56`} />
          <p className="basis-full text-slate-500">ใช้กับสกิลแบบ “ถาวร” · ช่องตัวเลขด้านบน = ลดกี่หน่วย · มีผลตราบที่การ์ดใบนี้อยู่ในสนามของเรา (ถ้าถูก Nullify จะไม่มีผล) กับการ์ดของเราที่ตรงชื่อ <b>หรือ</b> คุณสมบัติ — ตอนลงสนาม / ร่ายเวท / Impact Call / Counter ที่ต้องจ่าย Call Cost · ลดจากค่าหลักของ Call Cost ต่ำสุด 0 · หลายใบลดซ้อนกันได้ · เงื่อนไขตรวจจากชื่อ/คุณสมบัติบนการ์ดที่จะจ่าย Cost (ใบนี้เองก็ได้ถ้าตรง)</p>
        </div>
      )}
      {eff.type === "callCostReduce" && (
        <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-1">
          <span>เมื่อมีการ์ดชื่อ</span>
          <input value={eff.redName ?? ""} onChange={e => onChange({ ...eff, redName: e.target.value })} placeholder="เช่น Albis Wis (หลายชื่อคั่นด้วย , พิมพ์บางส่วนได้)" className={`${num} !py-0.5 text-xs w-64`} />
          <span>หรือการ์ดที่มีคุณสมบัติ</span>
          <input value={eff.redAttr ?? ""} onChange={e => onChange({ ...eff, redAttr: e.target.value })} placeholder="เช่น Dragon (หลายค่าคั่นด้วย ,)" className={`${num} !py-0.5 text-xs w-56`} />
          <span>อยู่ใน</span>
          <select value={eff.condWhere ?? "own"} onChange={e => onChange({ ...eff, condWhere: e.target.value as "own" | "opponent" | "any" })} className={`${sel} !py-0.5 text-xs`}>
            <option value="own">สนามของเรา</option>
            <option value="opponent">สนามศัตรู</option>
            <option value="any">สนามฝั่งใดก็ได้</option>
          </select>
          <p className="basis-full text-slate-500">ใช้กับสกิลแบบ “ถาวร” · ช่องตัวเลขด้านบน = ลด Call Cost กี่หน่วย (ลดจากค่าหลักของ Call Cost ต่ำสุด 0) · เจอการ์ดที่ตรงชื่อ <b>หรือ</b> ตรงคุณสมบัติใบใดใบหนึ่ง = ลด · ใช้ตอนลงสนาม / Impact Call / Counter ที่ต้องจ่าย Call Cost · หลายสกิลที่เงื่อนไขครบจะลดรวมกัน</p>
        </div>
      )}
      {eff.type === "callSelf" && (
        <div className="basis-full flex flex-wrap items-center gap-3 text-xs text-slate-300 pl-1">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={!!eff.payCallCost} onChange={e => onChange({ ...eff, payCallCost: e.target.checked })} />
            จ่าย Call Cost ของการ์ดตอนคอล {eff.payCallCost ? "(จ่ายตาม Call Cost ของการ์ด)" : "(ไม่ต้องจ่าย — คอลฟรี)"}
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={!!eff.callOver} onChange={e => onChange({ ...eff, callOver: e.target.checked, callOverTo: e.target.checked ? (eff.callOverTo ?? "drop") : undefined })} />
            คอลทับมอนสเตอร์ที่อยู่บนสนามได้
          </label>
          {eff.callOver && (
            <label className="flex items-center gap-1.5">ใบเดิมที่ถูกทับ
              <select value={eff.callOverTo ?? "drop"} onChange={e => onChange({ ...eff, callOverTo: e.target.value as "drop" | "soul" })} className={`${sel} !py-0.5 text-xs`}>
                <option value="drop">ลงสุสาน (พร้อม Soul)</option>
                <option value="soul">เข้า Soul ของการ์ดนี้</option>
              </select>
            </label>
          )}
          <p className="basis-full text-slate-500">ใช้กับการ์ดมอนสเตอร์ที่มีสกิล “Counter (ใช้จากมือ/ช่อง Set)” หรือ “เมื่อการ์ดนี้ออกจาก Soul” · ตอนใช้ผู้เล่นเลือกช่องที่จะลงได้เอง (ช่องไหนก็ได้ที่ว่างและ Size ไม่เกิน · ถ้าติ๊ก “คอลทับ” ช่องที่มีมอนสเตอร์อยู่ก็เลือกได้ มอนสเตอร์ใบเดิมถูกแทนที่ ไม่นับเป็นถูกทำลาย และ Size ของใบเดิมไม่นับ) การ์ดลงสนามเป็นมอนสเตอร์แทนที่จะลงสุสาน และเอฟเฟกต์ “เมื่อลงสนาม” / Buddy Call ทำงานตามปกติ · แบบ Counter ใช้ได้เฉพาะจากมือ (Set คว่ำไม่ได้) · แบบ “ออกจาก Soul” ใช้ได้ภายในเทิร์นนั้น จากมือหรือสุสานที่การ์ดไปอยู่ (ถูกถอด Soul / เจ้าของ Soul ถูกทำลายหรือออกจากสนาม) · ถ้าเป็นมอนสเตอร์ไม้ตายจะไม่นับเป็น Impact Call</p>
        </div>
      )}
      {(eff.type === "callFromZone" || eff.type === "equipItemFromZone") && (() => {
        const isItemEff = eff.type === "equipItemFromZone";
        const zones = eff.callZones && eff.callZones.length ? eff.callZones : (isItemEff ? (["hand", "drop", "deck"] as CallZone[]) : (["drop", "deck"] as CallZone[]));
        const toggle = (z: CallZone) => {
          const next = zones.includes(z) ? zones.filter(x => x !== z) : [...zones, z];
          onChange({ ...eff, callZones: next.length ? next : zones });
        };
        return (
          <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-1">
            <span>{isItemEff ? "ติดตั้งจาก:" : "คอลจาก:"}</span>
            {([["drop", "สุสาน"], ["deck", "เด็ค"], ["hand", "มือ"], ["gauge", "เกจ"]] as const).map(([z, label]) => (
              <button key={z} type="button" onClick={() => toggle(z)} className={`px-2 py-0.5 rounded-full border ${zones.includes(z) ? "bg-emerald-700 border-emerald-400 text-white" : "bg-slate-800 border-slate-600 text-slate-300"}`}>{zones.includes(z) ? "✔ " : ""}{label}</button>
            ))}
            <span className="basis-full" />
            <span>{isItemEff ? "ไอเทมที่มี" : "มอนสเตอร์ที่มี"}</span>
            <select value={eff.condMatch ?? "attr"} onChange={e => onChange({ ...eff, condMatch: e.target.value as "attr" | "name" })} className={`${sel} !py-0.5 text-xs`}>
              <option value="attr">คุณสมบัติ</option>
              <option value="name">ชื่อ</option>
            </select>
            <input value={eff.condText ?? ""} onChange={e => onChange({ ...eff, condText: e.target.value })} placeholder={isItemEff ? "เช่น ชื่อไอเทม หรือคุณสมบัติ (ว่าง = ไอเทมใดก็ได้)" : "เช่น Magia Vendar, Lyzance (ว่าง = มอนสเตอร์ใดก็ได้)"} className={`${num} !py-0.5 text-xs w-72`} />
            <span className="basis-full" />
            <label className="flex items-center gap-1"><input type="checkbox" checked={!!eff.payCallCost} onChange={e => onChange({ ...eff, payCallCost: e.target.checked || undefined })} /> ต้องจ่าย Call Cost (ปกติ{isItemEff ? "ติดตั้ง" : "คอล"}ฟรี)</label>
            {zones.includes("deck") && (
              <label className="flex items-center gap-1"><input type="checkbox" checked={!!eff.shuffleAfter} onChange={e => onChange({ ...eff, shuffleAfter: e.target.checked || undefined })} /> สับเด็คหลังค้นจากเด็ค</label>
            )}
            <p className="basis-full text-slate-500">ผู้เล่นเลือกมอนสเตอร์และช่องเองตอนความสามารถทำงาน (เลือกไม่คอลได้) · ต้องมีช่องว่างและ Size ไม่เกินจึงจะคอลได้ · ใส่ในสกิล “เมื่อโจมตี” เพื่อให้คอลตอนโจมตี · ตัวเลขด้านบน = คอลได้สูงสุดกี่ตัว · คุณสมบัติหลายค่าคั่นด้วย ,</p>
          </div>
        );
      })()}
      {eff.type === "equipItemFromZone" && (
        <p className="basis-full text-xs text-slate-500 pl-1">ผู้เล่นเลือกไอเทมจากโซนที่ระบุ ติดตั้งเพิ่ม <b>โดยไม่ทับไอเทมเดิม</b> (ใส่เกินจำนวนช่องไอเทมก็ได้) · เลือกไม่ติดตั้งได้ · ตัวเลขด้านบน = ติดตั้งได้สูงสุดกี่ใบ · ไอเทมที่มีการ์ดเงื่อนไข (callRequires) ต้องมีการ์ดนั้นบนสนามครบ</p>
      )}
      {eff.type === "protectDestroy" && (() => {
        const flags = getFlagsCached();
        const worlds = eff.redWorlds ?? [];
        return (
          <div className="basis-full flex flex-col gap-2 text-xs text-slate-300 pl-1">
            <div className="flex flex-wrap items-center gap-2">
              <span>การ์ดของเราที่มีชื่อ</span>
              <input value={eff.redName ?? ""} onChange={e => onChange({ ...eff, redName: e.target.value })} placeholder="เช่น Albis Wis (หลายชื่อคั่นด้วย , พิมพ์บางส่วนได้)" className={`${num} !py-0.5 text-xs w-60`} />
              <span>หรือคุณสมบัติ</span>
              <input value={eff.redAttr ?? ""} onChange={e => onChange({ ...eff, redAttr: e.target.value })} placeholder="เช่น Dragon (หลายค่าคั่นด้วย ,)" className={`${num} !py-0.5 text-xs w-52`} />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span>หรือ World:</span>
              {flags.length === 0 && <span className="text-slate-500">(ยังไม่มี Flag — สร้างใน Flag Maker ก่อน)</span>}
              {flags.map(f => {
                const on = worlds.includes(f.id);
                return (
                  <button key={f.id} type="button" onClick={() => { const next = on ? worlds.filter(x => x !== f.id) : [...worlds, f.id]; onChange({ ...eff, redWorlds: next.length > 0 ? next : undefined }); }}
                    className={`px-2.5 py-0.5 rounded-full border transition ${on ? "text-white" : "text-slate-300 border-slate-600 hover:border-slate-400"}`}
                    style={on ? { background: `${f.color || "#22d3ee"}55`, borderColor: f.color || "#22d3ee" } : undefined}>
                    {on ? "✔ " : "+ "}{f.name}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span>ไม่ถูกทำลายจาก</span>
              <select value={eff.protectScope ?? "all"} onChange={e => onChange({ ...eff, protectScope: e.target.value === "all" ? undefined : e.target.value as "effect" | "battle" })} className={`${sel} !py-0.5 text-xs`}>
                <option value="all">ทุกแบบ (ความสามารถ + การต่อสู้)</option>
                <option value="effect">ความสามารถ/เอฟเฟกต์เท่านั้น</option>
                <option value="battle">การต่อสู้เท่านั้น</option>
              </select>
            </div>
            <p className="text-slate-500 leading-relaxed">ใช้กับสกิลแบบ “ถาวร” · ตราบที่การ์ดใบนี้อยู่ในสนามของเรา (และไม่ถูก Nullify) การ์ด <b>ของเรา</b> (มอนสเตอร์/ไอเทมบนสนาม) ที่ตรงชื่อ <b>หรือ</b> คุณสมบัติ <b>หรือ</b> World ใดอย่างหนึ่ง จะไม่ถูกทำลาย · รวมตัวการ์ดนี้เองถ้าตรงเงื่อนไข · การ์ด Dual World ตรงถ้ามี World ใดตรง · เป็นการ “ไม่ถูกทำลาย” ไม่ใช่การกันไม่ให้ออกจากสนาม (ถูกดึงกลับมือ/ส่งลงสุสานได้ตามปกติ) · ค้นหาในตัวเลือกเอฟเฟกต์ว่า “ไม่ถูกทำลาย”</p>
          </div>
        );
      })()}
      {eff.type === "damageCap" && (
        <p className="basis-full text-xs text-slate-500 pl-1 leading-relaxed">ใช้กับสกิลแบบ “ถาวร” · ตัวเลขด้านบน = <b>ดาเมจสูงสุดต่อครั้ง</b> ที่ผู้เล่นเราจะได้รับ เช่น ใส่ 1 แล้วโดนตี 4 ดาเมจ จะเหลือแค่ 1 (ดาเมจที่น้อยกว่าอยู่แล้วไม่ถูกเพิ่ม) · ใช้กับการโจมตีที่โดนตัวผู้เล่น, Penetrate, ดาเมจตรงจากเวท/ความสามารถ และ Lifelink · คำนวณหลังหักค่าลดดาเมจอื่น (Counter / ความสามารถ “ลดดาเมจ”) · ถ้ามีหลายใบ ใช้ค่าที่ต่ำที่สุด · ไม่รวมการจ่าย Life เป็นค่าใช้จ่ายของเราเอง</p>
      )}
      {eff.type === "damageShield" && (
        <p className="basis-full text-xs text-slate-500 pl-1 leading-relaxed">ใช้กับสกิลแบบ “ถาวร” · ตัวเลขด้านบน = ลดกี่หน่วย <b>ต่อดาเมจ 1 ครั้ง</b> ที่ผู้เล่นเราได้รับ (การโจมตีที่โดนตัวผู้เล่น, Penetrate, ดาเมจตรงจากเวท/ความสามารถของศัตรู) · มีผลตราบที่การ์ดนี้อยู่ในสนามของเราและไม่ถูก Nullify · หลายใบลดซ้อนกันได้ และรวมกับ Counter “ลดความเสียหาย” ได้ · ไม่ลดค่าที่เราจ่าย Life เองเป็นค่าใช้จ่าย · ลดต่ำสุดถึง 0</p>
      )}
      {eff.type === "sweepAttack" && (
        <div className="basis-full flex flex-wrap items-center gap-3 text-xs text-slate-300 pl-1">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={!!eff.requireLink} onChange={e => onChange({ ...eff, requireLink: e.target.checked || undefined })} />
            ต้อง Link Attack เท่านั้น (การ์ดนี้ต้องร่วมโจมตีกับการ์ดอื่นจึงจะโจมตีทั้งสนาม)
          </label>
          <p className="basis-full text-slate-500 leading-relaxed">ใช้กับสกิลแบบ “ถาวร” · ตอนการ์ดนี้โจมตี จะต่อสู้กับ <b>มอนสเตอร์ทุกใบในสนามศัตรู</b> ทีละใบ (ช่องกลาง → ซ้าย → ขวา: Power ≥ Defense = ทำลาย) แล้ว <b>โจมตีผู้เล่นศัตรูด้วย</b> (ไอเทมของศัตรูป้องกันได้ตามปกติ) · ไม่ต้องทำลายช่องกลางก่อน · ถ้าผู้โจมตีถูกทำลายกลางทางจะไม่ถึงตัวผู้เล่น · ถ้าไม่ติ๊ก “ต้อง Link Attack” โจมตีเดี่ยวก็ทำงาน · ถ้ามีผู้ร่วม Link Attack ใบใดใบหนึ่งมีความสามารถนี้ ทั้งกลุ่มจะโจมตีทั้งสนาม (ใช้ Power/Critical รวม)</p>
        </div>
      )}
      {eff.type === "extraItemSlot" && (
        <p className="basis-full text-xs text-slate-500 pl-1">ใช้กับสกิลแบบ “ถาวร” · ตัวเลขด้านบน = เพิ่มกี่ช่อง (ปกติมี 1 ช่อง) ตราบที่การ์ดใบนี้อยู่ในสนามและไม่ถูก Nullify · ติดตั้งไอเทมจากมือจะ <b>เพิ่มเข้าไปโดยไม่ทับของเดิม</b> จนเต็มช่อง แล้วจึงแทนที่ไอเทมหลักตามปกติ · ไอเทมเกินช่อง (เช่น เพราะการ์ดตัวให้ช่องออกจากสนาม) ยังอยู่ต่อได้ แต่ติดตั้งเพิ่มจากมือไม่ได้จนกว่าจะมีช่องว่าง</p>
      )}
      {eff.type === "dropCallFree" && (
        <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-1">
          <span>เมื่ออยู่ในสุสาน เลือก Call ได้</span>
          <select value={eff.dropCallTurns ?? "both"} onChange={e => onChange({ ...eff, dropCallTurns: e.target.value as "both" | "mine" | "opp" })} className={`${sel} !py-0.5 text-xs`}>
            <option value="both">ตอนเริ่มเทิร์นของทุกฝ่าย (เรา + ศัตรู)</option>
            <option value="mine">เฉพาะตอนเริ่มเทิร์นของเรา</option>
            <option value="opp">เฉพาะตอนเริ่มเทิร์นของศัตรู</option>
          </select>
          <p className="basis-full text-slate-500">ใช้กับการ์ดมอนสเตอร์ · ใส่ในสกิลทริกเกอร์ “ถาวร (คีย์เวิร์ด)” · ตอนเริ่มเทิร์นเกมจะถามผู้เล่นว่าจะ Call หรือไม่ และเลือกช่องที่จะลง (ไม่จ่าย Call Cost แต่ยังต้องผ่านเงื่อนไขช่องว่าง / Size / การ์ดที่ต้องมีบนสนาม) · เฉพาะใบที่ลงได้จริงเท่านั้นที่จะถูกถาม · ถ้าอยู่ในสุสานหลายใบจะถามทีละใบ · ถ้า Call ตอนเทิร์นศัตรู ฝั่งเรากดเลือกเองในช่วงนั้น</p>
        </div>
      )}
      {(eff.type === "namedToHand" || eff.type === "searchToHand") && (
        <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-1">
          {eff.type === "searchToHand" && (
            <>
              <span>ค้นการ์ดชนิด</span>
              <TypeChips value={eff.filter} onChange={f => onChange({ ...eff, filter: f })} />
            </>
          )}
          <span>{eff.type === "searchToHand" ? "ชื่อมีคำว่า" : "นำการ์ดชื่อ"}</span>
          <input value={eff.refName ?? ""} onChange={e => onChange({ ...eff, refName: e.target.value })} placeholder={eff.type === "searchToHand" ? "ไม่บังคับ — เว้นว่าง = ทุกชื่อ (พิมพ์บางส่วนได้)" : "ชื่อการ์ดที่จะนำขึ้นมือ (พิมพ์บางส่วนได้)"} className={`${num} !py-0.5 text-xs w-64`} />
          <span>จาก</span>
          {(() => {
            // เลือกได้หลายโซน (สุสาน / กองเด็ค / เกจ) — ค่าเดิม fromZone จะถูกแปลงเป็นรายการนี้ให้อัตโนมัติ
            const cur: ("drop" | "deck" | "gauge")[] = eff.fromZones && eff.fromZones.length ? eff.fromZones : eff.fromZone === "deck" ? ["deck"] : eff.fromZone === "dropDeck" ? ["drop", "deck"] : eff.fromZone === "drop" || eff.type !== "searchToHand" ? ["drop"] : ["deck"];
            const tog = (z: "drop" | "deck" | "gauge") => {
              const next = cur.includes(z) ? cur.filter(x => x !== z) : [...cur, z];
              onChange({ ...eff, fromZone: undefined, fromZones: next.length ? next : cur });
            };
            return (["drop", "deck", "gauge"] as const).map(z => (
              <button key={z} type="button" onClick={() => tog(z)} className={`px-2 py-0.5 rounded-full border ${cur.includes(z) ? "bg-emerald-700 border-emerald-400 text-white" : "bg-slate-800 border-slate-600 text-slate-300"}`}>{z === "drop" ? "สุสาน" : z === "deck" ? "กองเด็ค (ค้นแล้วสับเด็ค)" : "เกจ"}</button>
            ));
          })()}
          <span>ขึ้นมือ (จำนวนใบตามช่องค่า)</span>
          <p className="basis-full text-slate-500">ถ้ามีให้เลือกมากกว่าจำนวนที่นำขึ้นมือได้ ผู้เล่นเลือกใบเอง (ไม่สุ่ม) ถ้าเลือกไม่ครบหรือมีพอดี เกมหยิบให้เลย · ค้นจากเด็คแล้วสับเด็คให้ · อยากให้ทำเฉพาะตอนมีการ์ดบางใบ ให้วาง “เงื่อนไข: ถ้ามีการ์ดที่กำหนด…” ไว้ก่อนเอฟเฟกต์นี้ · เวทที่กำลังร่ายไม่ถูกนับเป็นการ์ดในสุสานที่เก็บขึ้นมือได้</p>
        </div>
      )}
      {eff.type === "requireAttacks" && (
        <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-1">
          <span>ถ้า</span>
          <select value={eff.attackBy ?? "opp"} onChange={e => onChange({ ...eff, attackBy: e.target.value as "opp" | "self" })} className={`${sel} !py-0.5 text-xs`}>
            <option value="opp">คู่แข่ง</option>
            <option value="self">เรา</option>
          </select>
          <span>โจมตีไปแล้ว (ช่องค่าด้านบน) ครั้งขึ้นไปในเทิร์นนี้</span>
          <p className="basis-full text-slate-500">เป็นเงื่อนไขกั้น: วางไว้ก่อนเอฟเฟกต์ที่อยากให้ทำเมื่อครบจำนวนครั้ง ถ้ายังไม่ครบ เอฟเฟกต์ที่เหลือของสกิลนี้ไม่ทำงาน · นับรวมการโจมตีที่กำลังเกิดอยู่ (เช่น ใช้เป็น Counter ตอนศัตรูโจมตีครั้งที่ 2 = นับได้ 2) · นับเฉพาะเทิร์นที่ฝั่งนั้นเป็นเจ้าของเทิร์น (ถ้าเลือก “คู่แข่ง” แต่ตอนนี้เป็นเทิร์นเรา จะนับเป็น 0) · ใช้ร่วมกับเงื่อนไขอื่นได้ เช่น วาง “ถ้ามีการ์ด X ในสนาม” ต่อกันหลายตัว</p>
        </div>
      )}
      {eff.type === "requireOnField" && (
        <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-1">
          <span>ต้องมีการ์ดชื่อ</span>
          <input value={eff.refName ?? ""} onChange={e => onChange({ ...eff, refName: e.target.value })} placeholder="เช่น Albis Wis (หลายใบคั่นด้วย , ต้องมีครบทุกใบ)" className={`${num} !py-0.5 text-xs w-72`} />
          <span>อยู่ใน</span>
          {([["field", "สนาม"], ["hand", "มือ"], ["drop", "สุสาน"]] as const).map(([z, label]) => {
            const cur: ("field" | "hand" | "drop")[] = eff.reqZones && eff.reqZones.length ? [...eff.reqZones] : ["field"];
            const on = cur.includes(z);
            return (
              <button key={z} type="button" onClick={() => {
                const next = on ? cur.filter(x => x !== z) : [...cur, z];
                onChange({ ...eff, reqZones: next.length ? [...next] : ["field"] });
              }} className={`px-2 py-0.5 rounded-full border text-xs ${on ? "bg-cyan-700 border-cyan-400 text-white" : "bg-slate-800 border-slate-600 text-slate-300 hover:border-cyan-500"}`}>{label}</button>
            );
          })}
          <span>(เจอในโซนใดโซนหนึ่งที่เลือก = มี)</span>
          <p className="basis-full text-slate-500">เอฟเฟกต์นี้ทำหน้าที่เป็นเงื่อนไขกั้น: วางไว้ก่อนเอฟเฟกต์ที่อยากให้ทำได้เฉพาะตอนมีการ์ดนั้น (เช่น ตามด้วย “เลือกการ์ดบนสนาม → นำการ์ดจากมือ/สุสานเข้า Soul”) ถ้าไม่มีการ์ดนั้นในโซนที่เลือก เอฟเฟกต์ที่เหลือของสกิลนี้จะไม่ทำงาน (เวทที่กำลังร่ายไม่นับเป็นการ์ดในสุสาน) · ชื่อพิมพ์บางส่วนได้ ไม่สนตัวพิมพ์เล็กใหญ่ · เอฟเฟกต์ที่อยู่ก่อนหน้าเงื่อนไขทำงานตามปกติ</p>
        </div>
      )}
      {eff.type === "destroyDefenseLE" && (
        <div className="basis-full text-xs text-slate-300 pl-1 space-y-1">
          <label className="flex items-center gap-1.5">ทำลายกี่ตัว
            <input type="number" min={1} max={3} value={eff.destroyCount ?? 1} onChange={e => onChange({ ...eff, destroyCount: Math.max(1, Math.min(3, parseInt(e.target.value) || 1)) })} className={`${num} w-14 !py-0.5 text-xs`} />
          </label>
          <p className="text-slate-500">ช่อง “ค่า” ด้านบน = Defense สูงสุดที่ทำลายได้ (เช่น 5000 = ทำลายมอนสเตอร์ที่ Defense 5000 หรือต่ำกว่า) · ใช้ Defense ปัจจุบัน (รวมบัฟ) · ถ้ามีเป้าหมายมากกว่าจำนวนที่ทำลาย ผู้เล่นเลือกเอง</p>
        </div>
      )}
      {eff.type === "destroyWeaker" && (() => {
        const stats: ("power" | "critical" | "defense")[] = eff.cmpStats && eff.cmpStats.length ? [...eff.cmpStats] : ["power"];
        const toggle = (k: "power" | "critical" | "defense") => {
          const cur: ("power" | "critical" | "defense")[] = [...stats];
          const next = cur.includes(k) ? cur.filter(x => x !== k) : [...cur, k];
          onChange({ ...eff, cmpStats: next.length ? next : ["power"] });
        };
        return (
          <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-1">
            <span>ทำลายการ์ดศัตรูที่</span>
            {([["power", "Power (Attack)"], ["critical", "Critical"], ["defense", "Defense"]] as const).map(([k, label]) => (
              <button key={k} type="button" onClick={() => toggle(k)} className={`px-2 py-0.5 rounded-full border text-xs ${stats.includes(k) ? "bg-cyan-700 border-cyan-400 text-white" : "bg-slate-800 border-slate-600 text-slate-300 hover:border-cyan-500"}`}>{label}</button>
            ))}
            <span>น้อยกว่า</span>
            <select value={eff.cmpMode ?? "all"} onChange={e => onChange({ ...eff, cmpMode: e.target.value as "all" | "any" })} className={`${sel} !py-0.5 text-xs`}>
              <option value="all">ทุกค่าที่เลือก</option>
              <option value="any">ค่าใดค่าหนึ่งที่เลือก</option>
            </select>
            <span className="basis-full" />
            <span>ของการ์ดชื่อ</span>
            <input value={eff.refName ?? ""} onChange={e => onChange({ ...eff, refName: e.target.value })} placeholder="ว่าง = การ์ดใบนี้ / พิมพ์ชื่อการ์ดที่กำหนด" className={`${num} !py-0.5 text-xs w-64`} />
            <span className="basis-full" />
            <span>ทำลาย:</span>
            {(() => {
              const scope = eff.destroyScope ?? (eff.includeItem ? "all" : "monster");
              const pill = (v: "monster" | "all", label: string, tip: string) => (
                <button key={v} type="button" title={tip} onClick={() => onChange({ ...eff, destroyScope: v, includeItem: v === "all" })}
                  className={`px-3 py-0.5 rounded-full border text-xs ${scope === v ? "bg-rose-700 border-rose-300 text-white" : "bg-slate-800 border-slate-600 text-slate-300 hover:border-rose-400"}`}>{label}</button>
              );
              return <>
                {pill("monster", "มอนสเตอร์เท่านั้น", "ทำลายเฉพาะมอนสเตอร์ของศัตรู")}
                {pill("all", "การ์ดทั้งหมด", "มอนสเตอร์ + ไอเทม + การ์ด Set ของศัตรู (การ์ด Set เทียบกับค่าที่พิมพ์บนการ์ด ซึ่งเวทมักเป็น 0)")}
              </>;
            })()}
            <span className="basis-full" />
            <label className="flex items-center gap-1">ยิงดาเมจตรงใส่ Life ศัตรู
              <input type="number" min={0} max={9} value={eff.lifePerKill ?? 0} onChange={e => onChange({ ...eff, lifePerKill: Math.max(0, Math.min(9, parseInt(e.target.value) || 0)) })} className={`${num} w-14 !py-0.5 text-xs`} />
              ต่อการ์ด 1 ใบที่ถูกทำลาย <span className="text-slate-500">(0 = ไม่ยิง)</span>
            </label>
            <p className="basis-full text-slate-500">ตัวที่กำหนดต้องอยู่ในสนามของเราตอนใช้ ถ้าไม่อยู่ ความสามารถนี้ไม่ทำงาน · ชื่อพิมพ์บางส่วนได้ ไม่สนตัวพิมพ์เล็กใหญ่ · ถ้ามีหลายใบที่ชื่อตรง ใช้ค่าสูงสุดของแต่ละสถานะ · ใช้ค่าปัจจุบัน (รวมบัฟ) ของทั้งสองฝ่าย · ถ้าเลือกหลายค่า “ทุกค่า” = ต้องน้อยกว่าทุกค่าที่เลือก · การ์ดที่ไม่สามารถถูกทำลายจากความสามารถ / Soulguard จะรอดตามปกติ และไม่นับเป็นใบที่ถูกทำลาย (ไม่ถูกคิดดาเมจ)</p>
          </div>
        );
      })()}
      {eff.type === "soulGrant" && (
        <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-1">
          <span>เมื่อการ์ดใบนี้อยู่ใน Soul ของการ์ดที่ชื่อหรือคุณสมบัติตรงกับ</span>
          <input value={eff.targetName ?? ""} onChange={e => onChange({ ...eff, targetName: e.target.value })} placeholder="เช่น Magia Vendar, Aelfa (ว่าง = ใบใดก็ได้)" className={`${num} !py-0.5 text-xs w-64`} />
          <span>→ การ์ดนั้นได้รับความสามารถทั้งหมดของการ์ดใบนี้</span>
          <p className="basis-full text-slate-500">ใช้ได้กับสกิลทุกทริกเกอร์ (ถาวร / เมื่อลงสนาม ฯลฯ) · ได้รับสกิลอัตโนมัติทุกอย่างของการ์ดใบนี้ (รวมคีย์เวิร์ด Counter Act ต้นเทิร์น ฯลฯ) (ยกเว้นสกิลให้ความสามารถนี้เอง) ตราบที่การ์ดใบนี้ยังอยู่ใน Soul · ใส่หลายค่าคั่นด้วย , ได้ (ตรงอย่างใดอย่างหนึ่ง · เทียบทั้งชื่อและคุณสมบัติของการ์ดเจ้าของโซล) พิมพ์บางส่วนได้ ไม่สนตัวพิมพ์เล็กใหญ่ · ค่าสถานะพื้นฐาน (Power/Defense/Critical/Size) ของการ์ดไม่ถูกส่งต่อ</p>
        </div>
      )}
      {eff.type === "soulCond" && (() => {
        const kws = eff.grantKw ?? [];
        const toggleKw = (t: AutoEffectType) => onChange({ ...eff, grantKw: kws.includes(t) ? kws.filter(x => x !== t) : [...kws, t] });
        const amtIn = (label: string, k: "bPower" | "bCritical" | "bDefense", w: string) => (
          <label className="flex items-center gap-1">{label} +
            <input type="number" min={0} value={eff[k] ?? 0} onChange={e => onChange({ ...eff, [k]: Math.max(0, parseInt(e.target.value) || 0) })} className={`${num} !py-0.5 text-xs ${w}`} />
          </label>
        );
        return (
          <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-1">
            <span>ถ้าใน Soul ของการ์ดนี้มีการ์ด</span>
            <select value={eff.condMatch ?? "attr"} onChange={e => onChange({ ...eff, condMatch: e.target.value as "attr" | "name" })} className={`${sel} !py-0.5 text-xs`}>
              <option value="attr">ที่มีคุณสมบัติ</option>
              <option value="name">ที่ชื่อ</option>
            </select>
            <input value={eff.condText ?? ""} onChange={e => onChange({ ...eff, condText: e.target.value })} placeholder="เช่น เจ้าสาว, Aelfa (ว่าง = ใบใดก็ได้)" className={`${num} !py-0.5 text-xs w-56`} />
            <label className="flex items-center gap-1">อย่างน้อย
              <input type="number" min={1} max={20} value={eff.value} onChange={e => onChange({ ...eff, value: Math.max(1, parseInt(e.target.value) || 1) })} className={`${num} !py-0.5 text-xs w-14`} /> ใบ
            </label>
            <span className="basis-full" />
            <span>ผู้ได้รับ ได้รับ:</span>
            {amtIn("Power", "bPower", "w-20")}
            {amtIn("Critical", "bCritical", "w-14")}
            {amtIn("Defense", "bDefense", "w-20")}
            <label className="flex items-center gap-1" title="เช่น Power +5000 × จำนวนการ์ดใน Soul ที่ตรงเงื่อนไข"><input type="checkbox" checked={!!eff.perSoul} onChange={e => onChange({ ...eff, perSoul: e.target.checked })} /> คูณตามจำนวนการ์ดใน Soul (ต่อใบ)</label>
            <span className="basis-full" />
            <span>ผู้ได้รับ:</span>
            <select value={eff.targetMatch ?? "attr"} onChange={e => onChange({ ...eff, targetMatch: e.target.value as "attr" | "name" })} className={`${sel} !py-0.5 text-xs`}>
              <option value="attr">การ์ดของเราที่มีคุณสมบัติ</option>
              <option value="name">การ์ดของเราที่ชื่อ</option>
            </select>
            <input value={eff.targetText ?? ""} onChange={e => onChange({ ...eff, targetText: e.target.value })} placeholder="เช่น Magia Vendar, Lyzance (ว่าง = การ์ดใบนี้)" className={`${num} !py-0.5 text-xs w-64`} />
            {(eff.targetText ?? "").trim() !== "" && (
              <label className="flex items-center gap-1"><input type="checkbox" checked={!!eff.includeSelf} onChange={e => onChange({ ...eff, includeSelf: e.target.checked })} /> รวมการ์ดใบนี้ด้วย</label>
            )}
            <span className="basis-full" />
            <span>และคีย์เวิร์ด:</span>
            {SOUL_GRANT_KEYWORDS.map(k => (
              <button key={k.value} type="button" onClick={() => toggleKw(k.value)} className={`px-2 py-0.5 rounded-full border text-xs ${kws.includes(k.value) ? "bg-cyan-700 border-cyan-400 text-white" : "bg-slate-800 border-slate-600 text-slate-300 hover:border-cyan-500"}`}>{kws.includes(k.value) ? "✔ " : ""}{k.label}</button>
            ))}
            <p className="basis-full text-slate-500">ใช้กับสกิลแบบ “ถาวร” · ผู้ได้รับว่าง = การ์ดใบนี้เอง · ถ้ามีหลายระดับ (เช่น โซล 3 ใบ / 5 ใบ) ให้เพิ่มเอฟเฟกต์นี้หลายอัน · มีผลตราบที่จำนวนการ์ดใน Soul ยังครบ (หายเมื่อ Soul ลดลง) · คุณสมบัติ = ช่อง attribute ของการ์ด · ใส่หลายค่าคั่นด้วย , ได้ (ตรงอย่างใดอย่างหนึ่ง) · พิมพ์บางส่วนได้ ไม่สนตัวพิมพ์เล็กใหญ่</p>
          </div>
        );
      })()}
      {eff.type === "condBuff" && (() => {
        const amt = condBuffAmounts(eff);
        const setAmt = (k: "bPower" | "bCritical" | "bDefense" | "bSize", v: number) => onChange({ ...eff, bPower: amt.power, bCritical: amt.critical, bDefense: amt.defense, bSize: amt.size, [k]: v });
        const amtIn = (label: string, k: "bPower" | "bCritical" | "bDefense", val: number, w: string) => (
          <label className="flex items-center gap-1">{label}
            <input type="number" value={val} onChange={e => setAmt(k, parseInt(e.target.value) || 0)} className={`${num} !py-0.5 text-xs ${w}`} />
          </label>
        );
        return (
          <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-1">
            <span>ได้รับ:</span>
            {amtIn("Power (ดาเมจ)", "bPower", amt.power, "w-20")}
            {amtIn("Critical", "bCritical", amt.critical, "w-14")}
            {amtIn("Defense", "bDefense", amt.defense, "w-20")}
            <label className="flex items-center gap-1" title="ติดลบ = ลด Size เช่น -1">Size (ลบ = ลด)
              <input type="number" min={-9} max={9} value={amt.size} onChange={e => setAmt("bSize", Math.max(-9, Math.min(9, parseInt(e.target.value) || 0)))} className={`${num} !py-0.5 text-xs w-16`} />
            </label>
            <span className="basis-full" />
            <span>เมื่อในสนาม</span>
            <select value={eff.condWhere ?? "own"} onChange={e => onChange({ ...eff, condWhere: e.target.value as "own" | "opponent" | "any" })} className={`${sel} !py-0.5 text-xs`}>
              <option value="own">ของเรา</option>
              <option value="opponent">ฝั่งศัตรู</option>
              <option value="any">ทั้งสองฝั่ง</option>
            </select>
            <label className="flex items-center gap-1" title="ใช้เงื่อนไขนับประวัติแทน “มีการ์ดบนสนาม”: เราเคยคอลการ์ดที่ตรงเงื่อนไขด้านล่างครบกี่ใบ (ไม่ซ้ำกัน) ในเกมนี้">นับประวัติ: เคยคอลครบ
              <input type="number" min={0} max={20} value={eff.calledDistinct ?? 0} onChange={e => onChange({ ...eff, calledDistinct: Math.max(0, parseInt(e.target.value) || 0) || undefined })} className={`${num} !py-0.5 text-xs w-14`} />
              ใบในเกมนี้ <span className="text-slate-500">(0 = ใช้เงื่อนไข “มีการ์ดบนสนาม” แบบปกติ)</span>
            </label>
            <span className="basis-full" />
            <span>มีการ์ดใบอื่นที่</span>
            <select value={eff.condMatch ?? "attr"} onChange={e => onChange({ ...eff, condMatch: e.target.value as "attr" | "name" })} className={`${sel} !py-0.5 text-xs`}>
              <option value="attr">มีคุณสมบัติ</option>
              <option value="name">ชื่อ</option>
            </select>
            <input value={eff.condText ?? ""} onChange={e => onChange({ ...eff, condText: e.target.value })} placeholder='เช่น Magia Vendar, Aelfa' className={`${num} !py-0.5 text-xs w-52`} />
            <span className="basis-full" />
            <span>ผู้ได้รับบัฟ:</span>
            <label className="flex items-center gap-1"><input type="checkbox" checked={!!eff.targetAll} onChange={e => onChange({ ...eff, targetAll: e.target.checked || undefined })} /> มอนสเตอร์ทุกใบ</label>
            <label className="flex items-center gap-1" title="เปลี่ยนผู้รับเป็นมอนสเตอร์ฝั่งศัตรู (ใส่ค่าติดลบเพื่อลดพลังศัตรูได้)"><input type="checkbox" checked={!!eff.targetOpp} onChange={e => onChange({ ...eff, targetOpp: e.target.checked || undefined })} /> ของศัตรู</label>
            <label className="flex items-center gap-1" title="เลือกเฉพาะมอนสเตอร์ที่มีคุณสมบัติ (attribute) ตามนี้ หลายค่าคั่นด้วย ,">เฉพาะคุณสมบัติ
              <input value={eff.targetAttr ?? ""} onChange={e => onChange({ ...eff, targetAttr: e.target.value || undefined })} placeholder="เช่น Dragon" className={`${num} !py-0.5 text-xs w-32`} />
            </label>
            {!eff.targetAll && !eff.targetOpp && !(eff.targetAttr ?? "").trim() && <input value={eff.targetName ?? ""} onChange={e => onChange({ ...eff, targetName: e.target.value })} placeholder="ว่าง = การ์ดใบนี้ / พิมพ์ชื่อการ์ด" className={`${num} !py-0.5 text-xs w-56`} />}
            {!eff.targetAll && !eff.targetOpp && !(eff.targetAttr ?? "").trim() && (eff.targetName ?? "").trim() !== "" && (
              <label className="flex items-center gap-1"><input type="checkbox" checked={!!eff.includeSelf} onChange={e => onChange({ ...eff, includeSelf: e.target.checked })} /> รวมการ์ดใบนี้ด้วย</label>
            )}
            <span className="basis-full" />
            <span>และความสามารถ/คีย์เวิร์ดเพิ่มเติม:</span>
            {SOUL_GRANT_KEYWORDS.map(k => {
              const on = (eff.grantKw ?? []).includes(k.value);
              return (
                <button key={k.value} type="button"
                  onClick={() => onChange({ ...eff, grantKw: on ? (eff.grantKw ?? []).filter(x => x !== k.value) : [...(eff.grantKw ?? []), k.value] })}
                  className={`px-2 py-0.5 rounded-full border text-xs ${on ? "bg-cyan-700 border-cyan-400 text-white" : "bg-slate-800 border-slate-600 text-slate-300 hover:border-cyan-500"}`}>{k.label}</button>
              );
            })}
            <p className="basis-full text-slate-500">
              เลือกตัวกระตุ้นของสกิลเป็น “ถาวร” = มีผลตลอดตราบที่เงื่อนไขครบ (หายเมื่อเงื่อนไขไม่ครบ) · เลือกตัวกระตุ้นอื่น เช่น “เมื่อลงสนาม” “เมื่อโจมตี” = ตรวจเงื่อนไขตอนสกิลทำงาน แล้วบัฟจนจบเทิร์น ·
              คุณสมบัติ = ข้อความช่อง attribute ของการ์ด · พิมพ์บางส่วนได้ ไม่สนตัวพิมพ์เล็กใหญ่ · ไม่นับการ์ดใบที่ถือสกิลนี้เอง · เว้นเงื่อนไขว่าง = ได้บัฟเสมอ · ความสามารถ/คีย์เวิร์ดเพิ่มเติมใช้ได้โดยไม่ต้องใส่ค่าบัฟ (ปล่อยเป็น 0) และผู้ได้รับคีย์เวิร์ดคือผู้ได้รับบัฟเดียวกัน · ถ้าผู้ได้รับถูก Nullify คีย์เวิร์ดที่ได้รับจะใช้ไม่ได้ในเทิร์นนั้น
            </p>
          </div>
        );
      })()}
      {eff.type === "lookTop" && (
        <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-slate-400 pl-1">
          <span>หลังดูแล้วเลือกได้สูงสุด:</span>
          {([["toHand", "ขึ้นมือ"], ["toDrop", "ลงดรอป"], ["toBottom", "ใต้สุดของกอง"]] as const).map(([k, label]) => (
            <label key={k} className="flex items-center gap-1">{label}
              <input type="number" min={0} max={9} value={eff[k] ?? 0} onChange={e => onChange({ ...eff, [k]: Math.max(0, parseInt(e.target.value) || 0) })} className={`${num} w-14 !py-0.5`} />
              ใบ
            </label>
          ))}
          <span className="text-slate-500">(ใบที่ไม่ได้เลือกวางกลับบนกองตามเดิม)</span>
        </div>
      )}
    </div>
  );
}

const TIMING_LABEL: Record<CounterTiming, string> = { attack: "ตอนศัตรูโจมตี", cast: "ตอนศัตรูร่ายเวท", any: "ทั้งตอนโจมตีและร่ายเวท" };

// ตัวเลือกจังหวะ + คำอธิบาย สำหรับสกิล Counter / Counter 【Act】
export function CounterOptions({ skill, onChange }: { skill: AutoSkill; onChange: (s: AutoSkill) => void }) {
  if (skill.trigger !== "onCounter" && skill.trigger !== "onCounterAct" && skill.trigger !== "onAct") return null;
  const mainAct = skill.trigger === "onAct";                       // Act: ใช้ใน Main Phase ของเรา (ไม่ผูกกับจังหวะของศัตรู)
  const act = skill.trigger === "onCounterAct" || mainAct;         // สกิลบนสนามที่ตั้ง "ใช้ได้กี่ครั้งต่อเทิร์น" ได้
  return (
    <div className="mb-2 text-[11px] text-sky-300 space-y-1">
      {!mainAct && (
        <div className="flex items-center gap-2">
          <span>จังหวะที่ใช้ได้:</span>
          <select value={skill.timing ?? "attack"} onChange={e => onChange({ ...skill, timing: e.target.value as CounterTiming })} className={`${sel} !py-0.5 text-xs`}>
            {(Object.keys(TIMING_LABEL) as CounterTiming[]).map(t => <option key={t} value={t}>{TIMING_LABEL[t]}</option>)}
          </select>
        </div>
      )}
      {act && (
        <div className="flex items-center gap-2 flex-wrap">
          <span>ใช้ได้กี่ครั้งต่อเทิร์น:</span>
          <input type="number" min={0} max={9} value={skill.maxPerTurn ?? 1}
            onChange={e => { const v = Math.max(0, Math.min(9, parseInt(e.target.value) || 0)); onChange({ ...skill, maxPerTurn: v === 1 ? undefined : v }); }}
            className={`${num} w-14 !py-0.5 text-xs`} />
          <span className="text-slate-500">(1 = ค่าเริ่มต้น · 0 = ไม่จำกัด · จ่ายค่าใช้จ่ายใหม่ทุกครั้งที่ใช้)</span>
        </div>
      )}
      <div className="flex items-center gap-2 flex-wrap">
        <span>ค่าใช้จ่ายเพื่อใช้:</span>
        {([["gauge", "จ่ายเกจ"], ["life", "เสียพลังชีวิต"], ["deckToDrop", "ทิ้งการ์ดบนเด็คลงสุสาน"], ["handToDrop", "ทิ้งการ์ดบนมือ"]] as const).map(([k, label]) => (
          <label key={k} className="flex items-center gap-1">{label}
            <input type="number" min={0} max={9} value={skill.cost?.[k] ?? 0}
              onChange={e => {
                const v = Math.max(0, Math.min(9, parseInt(e.target.value) || 0));
                const cost: CounterCost = { ...skill.cost, [k]: v };
                if (!cost.gauge && !cost.life && !cost.deckToDrop && !cost.handToDrop && !cost.restSelf) onChange({ ...skill, cost: undefined });
                else onChange({ ...skill, cost });
              }}
              className={`${num} w-14 !py-0.5 text-xs`} />
          </label>
        ))}
        {(act || mainAct) && (
          <label className="flex items-center gap-1 cursor-pointer" title="ต้องเป็น Stand อยู่ถึงจะใช้ได้ — ใช้แล้ว Rest ตัวเอง (ตั้งค่า/ปรับเป็นอัตโนมัติ ไม่ต้องใส่เอฟเฟกต์ Rest แยก)">
            <input type="checkbox" checked={!!skill.cost?.restSelf}
              onChange={e => {
                const cost: CounterCost = { ...skill.cost, restSelf: e.target.checked || undefined };
                if (!cost.gauge && !cost.life && !cost.deckToDrop && !cost.handToDrop && !cost.restSelf) onChange({ ...skill, cost: undefined });
                else onChange({ ...skill, cost });
              }} />
            <span className={skill.cost?.restSelf ? "text-amber-300 font-bold" : ""}>Rest การ์ดนี้</span>
          </label>
        )}
        <span className="text-slate-500">(0 = ไม่มี · ถ้าจ่ายไม่ไหวจะใช้ไม่ได้ · Life ต้องเหลืออย่างน้อย 1 · ทิ้งการ์ดบนมือ: ผู้เล่นเลือกใบที่ทิ้งตอนกดใช้ · Rest การ์ดนี้: การ์ดต้องเป็น Stand)</span>
      </div>
      {mainAct ? (
        <p>Act: ความสามารถของการ์ด "บนสนาม" กดใช้เองได้เฉพาะ <b>Main Phase ของเทิร์นเรา</b> (กดปุ่ม ACT บนการ์ด) ใช้ได้ตามจำนวนครั้งต่อเทิร์นที่ตั้งไว้ (ค่าเริ่มต้น 1 ครั้ง) จ่ายค่าใช้จ่ายตามที่ตั้ง หรือใส่เอฟเฟกต์ "ถอด Soul" เป็นอันแรกเพื่อใช้ Soul เป็นค่าใช้จ่าย การ์ดยังอยู่บนสนามหลังใช้</p>
      ) : (
        <p>{act
        ? "Counter 【Act】: ความสามารถของการ์ด \"บนสนาม\" กดใช้ได้ตามจำนวนครั้งต่อเทิร์นที่ตั้งไว้ (ค่าเริ่มต้น 1 ครั้ง, การ์ดยังอยู่บนสนาม) จ่ายตามที่เขียน เช่น เอฟเฟกต์แรกเป็น \"ถอด Soul\" ถ้าจ่ายไม่ได้ก็ใช้ไม่ได้"
        : "【Counter】: ใช้จาก \"มือ\" หรือช่อง Set (ใช้แล้วการ์ดลงสุสาน) จ่าย Cost ตามปกติ ใช้ได้ในเทิร์นของศัตรูตอนเขาโจมตีหรือร่ายเวท ตามจังหวะที่เลือก ใช้ได้กับทุกประเภทการ์ด"}
        {" "}ตอนศัตรูโจมตีใช้เอฟเฟกต์อย่าง "ยกเลิกการโจมตี" ได้ ตอนร่ายเวทใช้ "ยกเลิกเวท" ได้</p>
      )}
    </div>
  );
}

// สกิลนี้ไม่สามารถถูกยกเลิกด้วยความสามารถ (Nullify) ได้
const EVENT_TRIGGERS = ["onOwnCast", "onOppCast", "onAllyCall", "onAllyDestroyed", "onAllyAttack", "onAttacked", "onEnemyDestroyed"];
const EVENT_TYPE_OPTIONS: Record<string, { value: NonNullable<EventFilter["cardType"]>; label: string }[]> = {
  onOwnCast: [{ value: "any", label: "เวทหรือ Impact ก็ได้" }, { value: "Spell", label: "เฉพาะเวท" }, { value: "Impact", label: "เฉพาะ Impact" }],
  onOppCast: [{ value: "any", label: "เวทหรือ Impact ก็ได้" }, { value: "Spell", label: "เฉพาะเวท" }, { value: "Impact", label: "เฉพาะ Impact" }],
  onAllyCall: [{ value: "any", label: "การ์ดที่ลงก็ได้" }, { value: "Monster", label: "เฉพาะมอนสเตอร์" }],
  onAllyDestroyed: [{ value: "any", label: "การ์ดที่ถูกทำลายก็ได้" }, { value: "Monster", label: "เฉพาะมอนสเตอร์" }],
  onAllyAttack: [{ value: "any", label: "ผู้โจมตีใบไหนก็ได้" }, { value: "Monster", label: "เฉพาะมอนสเตอร์" }, { value: "Item", label: "เฉพาะไอเทม" }],
  onAttacked: [{ value: "any", label: "ผู้โจมตีใบไหนก็ได้" }, { value: "Monster", label: "เฉพาะมอนสเตอร์" }, { value: "Item", label: "เฉพาะไอเทม" }],
  onEnemyDestroyed: [{ value: "any", label: "การ์ดที่ถูกทำลายก็ได้" }, { value: "Monster", label: "เฉพาะมอนสเตอร์" }],
};
const EVENT_WHO: Record<string, string> = { onOwnCast: "ที่เราร่าย", onOppCast: "ที่ศัตรูร่าย", onAllyCall: "ที่เราลง", onAllyDestroyed: "ของเราที่ถูกทำลาย", onAllyAttack: "ของเราที่โจมตี", onAttacked: "ของศัตรูที่โจมตีเรา", onEnemyDestroyed: "ของศัตรูที่ถูกทำลาย" };

// เงื่อนไขของสกิล: ตัวกรองการ์ดที่เป็นเหตุการณ์ (ร่ายเวท/ลงมอนสเตอร์...) + เงื่อนไขเพิ่มเติม (Life / เกจ / มือ / มีการ์ดบนสนาม ฯลฯ) ใช้ได้ทุกทริกเกอร์ ยกเว้นสกิลถาวร
export function ConditionControl({ skill, onChange }: { skill: AutoSkill; onChange: (s: AutoSkill) => void }) {
  const isEvent = EVENT_TRIGGERS.includes(skill.trigger);
  const conds = skill.when ?? [];
  const ev = skill.event ?? {};
  const setEv = (patch: Partial<EventFilter>) => {
    const next = { ...ev, ...patch };
    const empty = (!next.cardType || next.cardType === "any") && !(next.text ?? "").trim();
    onChange({ ...skill, event: empty ? undefined : next });
  };
  const setConds = (arr: SkillCond[]) => onChange({ ...skill, when: arr.length ? arr : undefined });
  const upd = (i: number, patch: Partial<SkillCond>) => setConds(conds.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const small = `${sel} !py-0.5 text-xs`;
  if (skill.trigger === "continuous" && !isEvent) return null;
  return (
    <div className="mb-2 rounded-lg border border-amber-700/40 bg-amber-950/20 px-2 py-1.5 text-xs text-slate-300 space-y-1.5">
      {isEvent && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-amber-300">ทำงานเมื่อการ์ด{EVENT_WHO[skill.trigger]}เป็น</span>
          <select value={ev.cardType ?? "any"} onChange={e => setEv({ cardType: e.target.value as EventFilter["cardType"] })} className={small}>
            {EVENT_TYPE_OPTIONS[skill.trigger].map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <span>ที่มี</span>
          <select value={ev.match ?? "attr"} onChange={e => setEv({ match: e.target.value as "attr" | "name" })} className={small}>
            <option value="attr">คุณสมบัติ</option><option value="name">ชื่อ</option>
          </select>
          <input value={ev.text ?? ""} onChange={e => setEv({ text: e.target.value })} placeholder="เช่น Dragon (ว่าง = ทุกใบ, หลายค่าคั่น ,)" className={`${sel} !py-0.5 text-xs w-56`} />
        </div>
      )}
      <div className="flex items-center gap-2">
        <span className="font-bold text-amber-300">เงื่อนไขเพิ่มเติม</span>
        <span className="text-slate-500">(ต้องครบทุกข้อสกิลนี้จึงทำงาน)</span>
        <button type="button" onClick={() => setConds([...conds, { kind: "life", op: "gte", value: 1 }])} className="ml-auto px-2 py-0.5 bg-slate-800 hover:bg-slate-700 rounded">+ เพิ่มเงื่อนไข</button>
      </div>
      {conds.map((c, i) => (
        <div key={i} className="flex flex-wrap items-center gap-1.5 bg-slate-900/60 rounded px-1.5 py-1">
          <select value={c.kind} onChange={e => upd(i, { kind: e.target.value as SkillCondKind, value: ["myTurn", "selfState", "buddyCalled"].includes(e.target.value) ? 1 : c.value })} className={small}>
            {COND_KIND_LABELS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
          {c.kind === "counter" && (<>
            <select value={c.counter ?? "atk"} onChange={e => upd(i, { counter: e.target.value as CounterKey })} className={small}>
              {COUNTER_LABELS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
            <select value={c.scope ?? "turn"} onChange={e => upd(i, { scope: e.target.value as "turn" | "game" })} className={small}>
              <option value="turn">ในเทิร์นนี้</option><option value="game">ทั้งเกม</option>
            </select>
          </>)}
          {(c.kind === "dropHas" || c.kind === "handHas") && (<>
            <select value={c.match ?? "attr"} onChange={e => upd(i, { match: e.target.value as "attr" | "name" })} className={small}>
              <option value="attr">คุณสมบัติ</option><option value="name">ชื่อ</option>
            </select>
            <input value={c.text ?? ""} onChange={e => upd(i, { text: e.target.value })} placeholder="ข้อความ (ว่าง = ใบไหนก็ได้)" className={`${sel} !py-0.5 text-xs w-40`} />
          </>)}
          {c.kind === "fieldHas" && (<>
            <select value={c.where ?? "own"} onChange={e => upd(i, { where: e.target.value as SkillCond["where"] })} className={small}>
              <option value="own">สนามเรา</option><option value="opponent">สนามศัตรู</option><option value="any">ทั้งสองฝ่าย</option>
            </select>
            <select value={c.match ?? "attr"} onChange={e => upd(i, { match: e.target.value as "attr" | "name" })} className={small}>
              <option value="attr">คุณสมบัติ</option><option value="name">ชื่อ</option>
            </select>
            <input value={c.text ?? ""} onChange={e => upd(i, { text: e.target.value })} placeholder="ข้อความ (ว่าง = ใบไหนก็ได้)" className={`${sel} !py-0.5 text-xs w-40`} />
          </>)}
          {c.kind !== "myTurn" && c.kind !== "selfState" && c.kind !== "buddyCalled" && (
            <select value={c.op ?? "gte"} onChange={e => upd(i, { op: e.target.value as SkillCond["op"] })} className={small}>
              <option value="gte">≥ มากกว่าหรือเท่ากับ</option><option value="lte">≤ น้อยกว่าหรือเท่ากับ</option><option value="eq">= เท่ากับ</option>
            </select>
          )}
          <input type="number" min={0} value={c.value} onChange={e => upd(i, { value: Math.max(0, parseInt(e.target.value) || 0) })} className={`${num} w-16 !py-0.5 text-xs`} />
          <button type="button" onClick={() => setConds(conds.filter((_, j) => j !== i))} className="ml-auto p-1 bg-red-900 hover:bg-red-800 rounded"><Trash2 size={11} /></button>
        </div>
      ))}
    </div>
  );
}

// ไม่บังคับ: ตอนทริกเกอร์ไม่ทำงานทันที แต่ขึ้นเป็นตัวเลือกให้กดใช้เองภายในเทิร์นนั้น
export function OptionalToggle({ skill, onChange }: { skill: AutoSkill; onChange: (s: AutoSkill) => void }) {
  if (!OPTIONAL_TRIGGERS.includes(skill.trigger)) return null;
  return (
    <label className="flex items-center gap-2 text-xs text-slate-300 mb-2 cursor-pointer">
      <input type="checkbox" checked={isOptionalSkill(skill)} onChange={e => onChange({ ...skill, optional: e.target.checked })} />
      ไม่บังคับ — ตอนเกิดเหตุจะขึ้นเป็นตัวเลือก “ใช้ความสามารถนี้” ให้กดเอง (ข้ามก็ได้) ภายในเทิร์นนั้น
    </label>
  );
}

export function NullifyProofToggle({ skill, onChange }: { skill: AutoSkill; onChange: (s: AutoSkill) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-slate-300 mb-2 cursor-pointer">
      <input type="checkbox" checked={!!skill.nullifyProof} onChange={e => onChange({ ...skill, nullifyProof: e.target.checked || undefined })} />
      ความสามารถนี้ไม่สามารถถูกยกเลิกด้วยความสามารถได้ (ถูก Nullify แล้วสกิลนี้ยังทำงาน)
    </label>
  );
}

// ตั้งให้สกิลนี้เป็น "ตัวเลือก": สกิลที่ทริกเกอร์เดียวกันและอยู่กลุ่มเดียวกันจะให้ผู้เล่นเลือกใช้แค่ 1 อย่างตอนทำงาน (เช่น เวทที่เลือกว่าจะใช้ความสามารถไหน)
export function ChoiceGroupControl({ skill, onChange }: { skill: AutoSkill; onChange: (s: AutoSkill) => void }) {
  const on = skill.choiceGroup !== undefined;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
      <label className="flex items-center gap-1.5 cursor-pointer">
        <input type="checkbox" checked={on} onChange={e => onChange(e.target.checked ? { ...skill, choiceGroup: 1, choiceLabel: skill.choiceLabel ?? "" } : { ...skill, choiceGroup: undefined, choiceLabel: undefined })} />
        เป็นตัวเลือก (เลือกใช้ 1 อย่าง)
      </label>
      {on && (
        <>
          <span>กลุ่ม</span>
          <select value={skill.choiceGroup} onChange={e => onChange({ ...skill, choiceGroup: parseInt(e.target.value) })} className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs">
            {[1, 2, 3, 4].map(g => <option key={g} value={g}>กลุ่ม {g}</option>)}
          </select>
          <input value={skill.choiceLabel ?? ""} onChange={e => onChange({ ...skill, choiceLabel: e.target.value })} placeholder="ชื่อตัวเลือก เช่น ทำลายมอนสเตอร์" className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs w-56" />
          <p className="basis-full text-slate-500 leading-relaxed">สกิลที่ทริกเกอร์เดียวกัน (เช่น “เมื่อร่าย”) และอยู่ <b>กลุ่มเดียวกัน</b> จะให้ผู้เล่นเลือกใช้ได้แค่ 1 อย่างตอนทำงาน ที่เหลือไม่ทำงาน · สร้างสกิลแยกกันตัวเลือกละ 1 สกิล แล้วตั้งกลุ่มเดียวกัน · สกิลที่ไม่ได้ติ๊กจะทำงานเสมอตามปกติ</p>
        </>
      )}
    </div>
  );
}


// ปุ่มเลือกชนิดการ์ดได้หลายชนิด (ไม่เลือกอะไร = ชนิดใดก็ได้) — เก็บเป็นข้อความคั่นด้วย , เช่น "Monster,Spell"
function TypeChips({ value, onChange }: { value?: string; onChange: (f: string | undefined) => void }) {
  const kinds = parseTypeFilter(value);
  const chip = (on: boolean) => `px-2 py-0.5 rounded-full border text-xs ${on ? "bg-cyan-700 border-cyan-300 text-white" : "bg-slate-800 border-slate-600 text-slate-300 hover:border-cyan-500"}`;
  const toggle = (k: "Monster" | "Spell" | "Item" | "Impact") => onChange(joinTypeFilter(kinds.includes(k) ? kinds.filter(x => x !== k) : [...kinds, k]));
  return (
    <div className="flex items-center gap-1 flex-wrap" title="เลือกชนิดการ์ดที่จะดึง เลือกได้หลายชนิด (ถ้าดึงจากสุสานจะเอาใบที่ลงสุสานล่าสุดก่อน) — ไม่เลือกอะไร = ชนิดใดก็ได้">
      <button type="button" className={chip(kinds.length === 0)} onClick={() => onChange(undefined)}>ชนิดใดก็ได้</button>
      {([["Monster", "มอนสเตอร์"], ["Spell", "เวท"], ["Item", "ไอเทม"], ["Impact", "Impact"]] as const).map(([k, label]) => (
        <button key={k} type="button" className={chip(kinds.includes(k))} onClick={() => toggle(k)}>{kinds.includes(k) ? "✓ " : ""}{label}</button>
      ))}
    </div>
  );
}
