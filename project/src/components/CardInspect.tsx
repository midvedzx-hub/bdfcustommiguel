import { X } from "lucide-react";
import type { Card, Flag } from "@/types";
import { TRIGGER_LABELS, customTextList, callCostLabel, canTransform, transformCostLabel, isMonsterImpact, impactCastCondText } from "@/types";
import { keywordBadges, costText, effectText, skillLines, KEYWORD_HELP, TRIGGER_HELP } from "@/game/helpers";
import { CardView } from "@/components/CardView";

// หน้าต่างดูรายละเอียดการ์ด (ใช้นอกการต่อสู้ เช่น ตอนสร้างเด็ค): ค่าสถานะ / Call Cost / ความสามารถทุกสกิล / คีย์เวิร์ด
export function CardInspectDialog({ card, flag, isBuddy, count, onAdd, onRemove, onClose }: {
  card: Card;
  flag?: Flag | null;
  isBuddy?: boolean;
  count?: number;                 // จำนวนที่อยู่ในเด็คตอนนี้ (ถ้าส่งมาจะแสดงปุ่ม +/−)
  onAdd?: () => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const lines = skillLines(card);
  const badges = keywordBadges(card);
  const cost = costText(card);
  const customTexts = customTextList(card);
  const skills = (card.autoSkills ?? []).filter(sk => {
    const keywordOnly = (sk.trigger === "continuous" || sk.trigger === "onAttack") && keywordBadges({ ...card, autoSkills: [sk] }).length === sk.effects.length;
    return !keywordOnly;
  });
  const hasStats = card.type === "Monster" || card.type === "Item" || card.type === "Impact";
  return (
    <div className="fixed inset-0 bg-black/75 z-[80] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-slate-900 border-2 border-cyan-500 rounded-2xl p-5 max-w-3xl w-full max-h-[94vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex justify-between items-start mb-3 gap-3">
          <h3 className="font-display text-xl font-bold text-cyan-300">{card.name}{isBuddy && <span className="ml-2 text-xs text-amber-300">★ Buddy</span>}</h3>
          <button onClick={onClose} className="p-1 hover:bg-slate-800 rounded shrink-0"><X size={18} /></button>
        </div>
        <div className="flex gap-5 flex-wrap md:flex-nowrap">
          <div className="mx-auto md:mx-0"><CardView card={card} flag={flag ?? undefined} size="xl" /></div>
          <div className="flex-1 min-w-[220px] space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-slate-300">
              <span>ประเภท: <b className="text-white">{card.type}{isMonsterImpact(card) ? " (Monster Impact)" : ""}</b></span>
              <span>สังกัด: <b className="text-white">{flag?.name ?? "-"}</b></span>
              <span>Cost: <b className="text-white">{callCostLabel(card)}</b></span>
              {card.type === "Monster" && <span>Size: <b className="text-white">{card.size}</b></span>}
              {hasStats && (<>
                <span>Power: <b className="text-rose-400">{card.power}</b></span>
                <span>Critical: <b className="text-rose-300">{card.critical}</b></span>
                {(card.type === "Monster" || (card.type === "Item" && card.defense > 0)) && <span>Defense: <b className="text-sky-300">{card.defense}</b></span>}
              </>)}
              {card.attribute && <span className="col-span-2">สายพันธุ์: <b className="text-white">{card.attribute}</b></span>}
            </div>
            {cost && <div><div className="text-xs font-bold text-slate-400 mb-1">Call Cost</div><div className="text-slate-200">{cost}</div></div>}
            {canTransform(card) && <div className="text-fuchsia-300 text-xs">🔄 Transform ได้ → กลายเป็นไอเทม (จ่าย {transformCostLabel(card)})</div>}
            {card.type === "Impact" && <div className="text-rose-300 text-xs">ใช้ได้: {impactCastCondText(card) || "Final Phase"}</div>}
            {(skills.length > 0 || customTexts.length > 0) ? (
              <div>
                <div className="text-xs font-bold text-slate-400 mb-1">ความสามารถ</div>
                <div className="space-y-2">
                  {skills.map((sk, i) => (
                    <div key={i} className="bg-slate-800/60 rounded-lg px-3 py-2">
                      <div className="text-amber-200">【{TRIGGER_LABELS.find(t => t.value === sk.trigger)?.label ?? sk.trigger}】{sk.effects.map(effectText).join("、")}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{TRIGGER_HELP[sk.trigger]}</div>
                    </div>
                  ))}
                  {customTexts.map((t, i) => <div key={`ct${i}`} className="bg-slate-800/60 rounded-lg px-3 py-2 text-slate-200 whitespace-pre-wrap">{t}</div>)}
                </div>
              </div>
            ) : lines.length === 0 && badges.length === 0 ? <div className="text-slate-500">การ์ดใบนี้ไม่มีความสามารถพิเศษ</div> : null}
            {card.flavorText?.trim() && <div className="italic text-slate-400 border-l-2 border-slate-600 pl-3 whitespace-pre-wrap">“{card.flavorText.trim()}”</div>}
            {badges.length > 0 && (
              <div>
                <div className="text-xs font-bold text-slate-400 mb-1">คีย์เวิร์ด</div>
                <div className="space-y-1">
                  {badges.map(b => (
                    <div key={b} className="flex gap-2 items-start">
                      <span className="bg-red-600 text-white rounded px-2 text-xs font-bold shrink-0">{b}</span>
                      <span className="text-slate-300 text-xs">{KEYWORD_HELP[b.replace(/ \d+$/, "")]}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        {(onAdd || onRemove) && (
          <div className="mt-4 pt-3 border-t border-slate-700 flex items-center gap-3 justify-end">
            <span className="text-xs text-slate-400 mr-auto">ในเด็คตอนนี้: <b className="text-cyan-300">{count ?? 0}</b> ใบ</span>
            {onRemove && <button onClick={onRemove} disabled={!count} className="btn !py-1.5 disabled:opacity-40">− เอาออก</button>}
            {onAdd && <button onClick={onAdd} className="btn btn-primary !py-1.5">+ เพิ่มเข้าเด็ค</button>}
          </div>
        )}
      </div>
    </div>
  );
}
