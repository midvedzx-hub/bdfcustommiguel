import { useEffect, useState } from "react";
import { Lobby } from "@/components/Lobby";
import { FlagMaker } from "@/components/FlagMaker";
import { CardStudio } from "@/components/CardStudio";
import { DeckBuilder } from "@/components/DeckBuilder";
import { PlaySelect } from "@/components/PlaySelect";
import { BattleArena } from "@/components/BattleArena";
import { AudioControl } from "@/components/AudioControl";
import { LifeCounter } from "@/components/LifeCounter";
import { LifeRoom } from "@/components/LifeRoom";
import { TeamRandomizer } from "@/components/TeamRandomizer";
import { SpectateJoin } from "@/components/SpectateJoin";
import { startBgm } from "@/game/bgm";
import type { Card, Deck, RuleSet, GameState } from "@/types";
import { buildTestScene } from "@/game/testScene";
import { getFlags, getRules } from "@/storage";
import { requestPersistentStorage } from "@/storage";
import { loadSavedGame, clearSavedGame, type SavedGame } from "@/game/savegame";
import { DEFAULT_RULES } from "@/types";

type Screen = "lobby" | "flag" | "card" | "deck" | "play" | "battle" | "life" | "liferoom" | "team" | "spectate";

function AppInner() {
  const [screen, setScreen] = useState<Screen>("lobby");
  const [battleMode, setBattleMode] = useState<"bot" | "multiplayer" | "spectate">("bot");
  const [spectateRoom, setSpectateRoom] = useState("");
  const [battleDeck, setBattleDeck] = useState<Deck | null>(null);
  const [battleRules, setBattleRules] = useState<RuleSet>(DEFAULT_RULES);
  const [resume, setResume] = useState<SavedGame | undefined>(undefined);
  // ทดสอบการ์ด: เข้า Sandbox ทันทีจาก Card Studio (ไม่แตะเซฟเกมจริง) แล้วกลับมาแก้การ์ดต่อได้ ฉบับร่างไม่หาย
  const [testScene, setTestScene] = useState<{ card: Card; state: GameState; deck: Deck; extraCards: Card[] } | null>(null);
  const [cardDraft, setCardDraft] = useState<Card | null>(null);
  const startCardTest = (card: Card, fromEditor: boolean) => {
    const flags = getFlags();
    if (flags.length === 0) { alert("ต้องมี Flag อย่างน้อย 1 อัน ก่อนจึงจะทดสอบการ์ดได้ (สร้างใน Flag Maker)"); return; }
    const rules = getRules();
    const scene = buildTestScene(card, flags, rules);
    setBattleRules(rules);
    setCardDraft(fromEditor ? card : null); // ทดสอบจากหน้าแก้ไข: กลับมาแล้วฉบับร่างยังอยู่
    setTestScene({ card, state: scene.state, deck: scene.deck, extraCards: scene.extraCards });
    setScreen("battle");
  };
  const [saved, setSaved] = useState<SavedGame | null>(() => loadSavedGame());
  const refreshSaved = () => setSaved(loadSavedGame());

  useEffect(() => { startBgm(); requestPersistentStorage(); }, []);

  // เล่นต่อเกมที่เซฟไว้ (บอท / ออนไลน์ต่อห้องเดิม)
  const startResume = () => {
    const s = loadSavedGame();
    if (!s) { refreshSaved(); return; }
    setBattleRules(s.rules);
    setBattleMode(s.mode);
    setBattleDeck(s.hostDeck);
    setResume(s);
    setScreen("battle");
  };
  const discardSave = () => { clearSavedGame(); setSaved(null); };

  if (screen === "battle" && testScene) {
    return (
      <BattleArena
        mode="bot"
        hostDeck={testScene.deck}
        rules={battleRules}
        initialState={testScene.state}
        testCard={testScene.card}
        extraCards={testScene.extraCards}
        onExit={() => { setTestScene(null); setScreen("card"); }}
      />
    );
  }

  if (screen === "battle" && battleDeck) {
    return (
      <BattleArena
        mode={battleMode}
        spectateRoom={battleMode === "spectate" ? spectateRoom : undefined}
        hostDeck={battleDeck}
        rules={battleRules}
        resume={resume}
        onExit={() => {
          setScreen("lobby");
          setBattleDeck(null);
          setResume(undefined);
          refreshSaved();
        }}
      />
    );
  }

  if (screen === "play") {
    return (
      <PlaySelect
        saved={saved}
        onResume={startResume}
        onDiscardSave={discardSave}
        onExit={() => setScreen("lobby")}
        onPlay={(mode, deck, rules) => {
          setResume(undefined);
          setBattleRules(rules);
          setBattleMode(mode);
          setBattleDeck(deck);
          setScreen("battle");
        }}
      />
    );
  }

  if (screen === "life") return <LifeCounter onExit={() => setScreen("lobby")} onOnline={() => setScreen("liferoom")} />;
  if (screen === "liferoom") return <LifeRoom onExit={() => setScreen("life")} />;
  if (screen === "team") return <TeamRandomizer onExit={() => setScreen("lobby")} />;
  if (screen === "spectate") {
    return (
      <SpectateJoin
        onBack={() => setScreen("lobby")}
        onJoin={room => {
          setResume(undefined);
          setSpectateRoom(room);
          setBattleRules(DEFAULT_RULES);
          setBattleMode("spectate");
          setBattleDeck({ id: "spectate", name: "ผู้ชม", flagId: "", cardIds: [], buddyId: null, buddyIds: [] });
          setScreen("battle");
        }}
      />
    );
  }
  if (screen === "flag") return <FlagMaker onBack={() => setScreen("lobby")} />;
  if (screen === "card") return <CardStudio onBack={() => { setCardDraft(null); setScreen("lobby"); }} startEditing={cardDraft ?? undefined} onTestCard={startCardTest} />;
  if (screen === "deck") return <DeckBuilder onBack={() => setScreen("lobby")} />;

  return (
    <Lobby
      onFlagMaker={() => setScreen("flag")}
      onCardStudio={() => setScreen("card")}
      onDeckBuilder={() => setScreen("deck")}
      onPlay={() => setScreen("play")}
      onLifeCounter={() => setScreen("life")}
      onTeamRandom={() => setScreen("team")}
      onSpectate={() => setScreen("spectate")}
      saved={saved}
      onResume={startResume}
      onDiscardSave={discardSave}
    />
  );
}

function App() {
  return (
    <>
      <AppInner />
      <FabForMenus />
    </>
  );
}

// ปุ่มเสียงลอย: แสดงทุกหน้ายกเว้นหน้าสนามรบ (ในสนามรบอยู่บนแถบเครื่องมือ)
function FabForMenus() {
  const [inBattle, setInBattle] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setInBattle(!!document.querySelector(".bf-root, .life-root")), 400);
    return () => clearInterval(t);
  }, []);
  return inBattle ? null : <AudioControl variant="fab" />;
}

export default App;
