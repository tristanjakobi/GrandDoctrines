import { create } from "zustand";
import {
  attackBlockReason,
  createGame,
  dispatch as runAction,
  getEndTurnWarnings,
  NATIONS,
  provinceDef,
  SAVE_VERSION,
  type ActionResult,
  type DifficultyId,
  type GameAction,
  type GameState,
  type GameStatus,
  type NationId
} from "../game";

export type Screen = "menu" | "setup" | "game";
export type PanelTab = "orders" | "build" | "army" | "diplomacy";
export type ModalId = "intro" | "endTurn" | "dispatch" | "help" | "menu" | "chronicle" | "end" | null;
export type ToastTone = "info" | "good" | "bad" | "war";

export interface SetupOptions {
  nationId: NationId;
  difficulty: DifficultyId;
  tutorial: boolean;
}

export interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
}

export interface SaveMeta {
  nationId: NationId;
  turn: number;
  savedAt: number;
  status: GameStatus;
}

export interface FocusRequest {
  provinceId: string;
  seq: number;
}

interface SaveFile {
  version: number;
  savedAt: number;
  game: GameState;
  seenReportTurn: number | null;
}

const SAVE_KEY = "grand-doctrines.save.v2";

function readSaveFile(): SaveFile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveFile>;
    if (!parsed || parsed.version !== SAVE_VERSION || !parsed.game) return null;
    const game = parsed.game;
    if (game.version !== SAVE_VERSION || typeof game.turn !== "number" || !game.nations || !game.provinces) return null;
    if (!game.nations[game.playerNation]) return null;
    return {
      version: SAVE_VERSION,
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : Date.now(),
      game,
      seenReportTurn: typeof parsed.seenReportTurn === "number" ? parsed.seenReportTurn : null
    };
  } catch {
    return null;
  }
}

function writeSaveFile(game: GameState, seenReportTurn: number | null): SaveMeta | null {
  if (typeof window === "undefined") return null;
  const savedAt = Date.now();
  const payload: SaveFile = { version: SAVE_VERSION, savedAt, game, seenReportTurn };
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    return { nationId: game.playerNation, turn: game.turn, savedAt, status: game.status };
  } catch {
    return null;
  }
}

function metaFromSave(save: SaveFile | null): SaveMeta | null {
  if (!save) return null;
  return {
    nationId: save.game.playerNation,
    turn: save.game.turn,
    savedAt: save.savedAt,
    status: save.game.status
  };
}

function toneForMessage(message: string): ToastTone {
  const lower = message.toLowerCase();
  if (lower.includes("failed") || lower.includes("repulsed") || lower.startsWith("the attack")) return "bad";
  if (lower.includes("declines") || lower.includes("rejects")) return "info";
  if (lower.includes("war") || lower.includes("attack on")) return "war";
  if (
    lower.includes("victory") ||
    lower.includes("capture") ||
    lower.includes("peace") ||
    lower.includes("pact") ||
    lower.includes("adopt") ||
    lower.includes("recruited") ||
    lower.includes("mustered") ||
    lower.includes("reinforced") ||
    lower.includes("built") ||
    lower.includes("merged") ||
    lower.startsWith("repulsed")
  ) {
    return "good";
  }
  return "info";
}

let toastSeq = 1;

export interface AppStore {
  screen: Screen;
  setup: SetupOptions;
  game: GameState | null;
  hasSave: boolean;
  saveMeta: SaveMeta | null;
  tab: PanelTab;
  selectedArmyId: string | null;
  selectedProvinceId: string | null;
  pendingTargetId: string | null;
  modal: ModalId;
  helpReturn: ModalId;
  toasts: Toast[];
  seenReportTurn: number | null;
  focusRequest: FocusRequest | null;

  openSetup: () => void;
  backToMenu: () => void;
  setSetupNation: (nationId: NationId) => void;
  setSetupDifficulty: (difficulty: DifficultyId) => void;
  setSetupTutorial: (tutorial: boolean) => void;
  beginCampaign: () => void;
  continueCampaign: () => void;
  restartCampaign: () => void;
  playAgain: () => void;

  act: (action: GameAction) => ActionResult;
  selectArmy: (armyId: string) => void;
  selectProvince: (provinceId: string) => void;
  /** Selects a province while staying in build mode (used by the Build tab's list and map clicks). */
  selectBuildProvince: (provinceId: string) => void;
  /** Opens the Build tab (and its map mode), optionally focusing a province. */
  focusProvinceForBuild: (provinceId?: string) => void;
  focusArmy: (armyId: string) => void;
  handleMapProvinceClick: (provinceId: string) => void;
  handleMapArmyClick: (armyId: string) => void;
  chooseTarget: (provinceId: string) => void;
  confirmTarget: () => void;
  clearTarget: () => void;
  clearSelection: () => void;
  setTab: (tab: PanelTab) => void;
  endTurnRequest: () => void;
  confirmEndTurn: () => void;
  dismissDispatch: () => void;
  respondOffer: (offerId: string, accept: boolean) => void;

  openModal: (modal: Exclude<ModalId, "help" | "dispatch" | "endTurn" | "end">) => void;
  openHelp: () => void;
  closeModal: () => void;

  pushToast: (text: string, tone?: ToastTone) => void;
  dismissToast: (id: number) => void;
}

const initialSave = readSaveFile();

export const useGameStore = create<AppStore>((set, get) => {
  const saveCurrent = (overrides?: Partial<Pick<AppStore, "seenReportTurn">>): void => {
    const { game, seenReportTurn } = get();
    if (!game) return;
    const meta = writeSaveFile(game, overrides?.seenReportTurn ?? seenReportTurn);
    if (meta) set({ hasSave: true, saveMeta: meta });
  };

  const clearGameUi = (): Pick<AppStore, "tab" | "selectedArmyId" | "selectedProvinceId" | "pendingTargetId"> => ({
    tab: "orders",
    selectedArmyId: null,
    selectedProvinceId: null,
    pendingTargetId: null
  });

  return {
    screen: "menu",
    setup: { nationId: "valoria", difficulty: "cadet", tutorial: true },
    game: null,
    hasSave: initialSave !== null,
    saveMeta: metaFromSave(initialSave),
    tab: "orders",
    selectedArmyId: null,
    selectedProvinceId: null,
    pendingTargetId: null,
    modal: null,
    helpReturn: null,
    toasts: [],
    seenReportTurn: initialSave?.seenReportTurn ?? null,
    focusRequest: null,

    openSetup: () => set({ screen: "setup", modal: null, ...clearGameUi() }),

    backToMenu: () => {
      saveCurrent();
      const save = readSaveFile();
      set({
        screen: "menu",
        modal: null,
        hasSave: save !== null,
        saveMeta: metaFromSave(save),
        ...clearGameUi()
      });
    },

    setSetupNation: (nationId) => set((state) => ({ setup: { ...state.setup, nationId } })),
    setSetupDifficulty: (difficulty) => set((state) => ({ setup: { ...state.setup, difficulty } })),
    setSetupTutorial: (tutorial) => set((state) => ({ setup: { ...state.setup, tutorial } })),

    beginCampaign: () => {
      const { setup } = get();
      const game = createGame({
        playerNation: setup.nationId,
        difficulty: setup.difficulty,
        tutorial: setup.tutorial
      });
      const meta = writeSaveFile(game, 0);
      set({
        game,
        screen: "game",
        hasSave: meta !== null,
        saveMeta: meta,
        seenReportTurn: 0,
        modal: setup.tutorial ? "intro" : null,
        helpReturn: null,
        toasts: [],
        ...clearGameUi()
      });
    },

    continueCampaign: () => {
      const save = readSaveFile();
      if (!save) {
        set({ hasSave: false, saveMeta: null });
        get().pushToast("No saved campaign was found.", "bad");
        return;
      }
      const { game, seenReportTurn } = save;
      let modal: ModalId = null;
      if (game.status !== "playing") modal = "end";
      else if (game.lastReport && (seenReportTurn === null || game.lastReport.completedTurn > seenReportTurn)) modal = "dispatch";
      set({
        game,
        screen: "game",
        seenReportTurn,
        modal,
        helpReturn: null,
        toasts: [],
        hasSave: true,
        saveMeta: metaFromSave(save),
        ...clearGameUi()
      });
    },

    restartCampaign: () => {
      set({ screen: "setup", modal: null, helpReturn: null, ...clearGameUi() });
    },

    playAgain: () => {
      const { game, setup } = get();
      const playerNation = game?.playerNation ?? setup.nationId;
      const difficulty = game?.difficulty ?? setup.difficulty;
      const next = createGame({ playerNation, difficulty, tutorial: false });
      const meta = writeSaveFile(next, 0);
      set({
        game: next,
        screen: "game",
        hasSave: meta !== null,
        saveMeta: meta,
        seenReportTurn: 0,
        modal: null,
        helpReturn: null,
        toasts: [],
        ...clearGameUi()
      });
    },

    act: (action) => {
      const { game } = get();
      if (!game) return { ok: false, error: "No campaign in progress.", state: game as unknown as GameState };
      const result = runAction(game, action);
      if (!result.ok) {
        get().pushToast(result.error ?? "That order could not be carried out.", "bad");
        return result;
      }

      const nextGame = result.state;
      if (action.type === "end-turn") {
        const finished = nextGame.status !== "playing";
        set({
          game: nextGame,
          modal: finished ? "end" : "dispatch",
          helpReturn: null,
          ...clearGameUi()
        });
        saveCurrent();
        return result;
      }

      set({ game: nextGame });
      if (nextGame.status !== "playing") {
        set({ modal: "end", helpReturn: null, ...clearGameUi() });
      } else if (result.message) {
        get().pushToast(result.message, toneForMessage(result.message));
      }
      saveCurrent();
      return result;
    },

    selectArmy: (armyId) => {
      const { game } = get();
      const army = game?.armies[armyId];
      if (!game || !army || army.nationId !== game.playerNation) return;
      set({
        selectedArmyId: armyId,
        selectedProvinceId: army.provinceId,
        pendingTargetId: null,
        tab: "orders"
      });
    },

    selectProvince: (provinceId) => {
      const { game } = get();
      if (!game || !game.provinces[provinceId]) return;
      set({
        selectedArmyId: null,
        selectedProvinceId: provinceId,
        pendingTargetId: null,
        tab: "orders"
      });
    },

    selectBuildProvince: (provinceId) => {
      const { game } = get();
      if (!game || !game.provinces[provinceId]) return;
      set({
        tab: "build",
        selectedProvinceId: provinceId,
        selectedArmyId: null,
        pendingTargetId: null
      });
    },

    focusProvinceForBuild: (provinceId) => {
      // No camera zoom here: the whole country must stay visible in build mode so every
      // green / red province is visible at once.
      set({
        tab: "build",
        selectedArmyId: null,
        pendingTargetId: null,
        selectedProvinceId: provinceId ?? null
      });
    },

    focusArmy: (armyId) => {
      const { game, focusRequest } = get();
      const army = game?.armies[armyId];
      if (!game || !army) return;
      set({
        selectedArmyId: armyId,
        selectedProvinceId: army.provinceId,
        pendingTargetId: null,
        tab: "orders",
        focusRequest: { provinceId: army.provinceId, seq: (focusRequest?.seq ?? 0) + 1 }
      });
    },

    handleMapProvinceClick: (provinceId) => {
      const { game, tab, selectedArmyId, pendingTargetId, chooseTarget, selectProvince, selectArmy, selectBuildProvince } = get();
      if (!game || game.status !== "playing") return;
      const player = game.playerNation;

      // Each panel tab owns its own map mode. Build mode selects provinces; Army and Diplomacy modes are view-only.
      if (tab === "build") {
        selectBuildProvince(provinceId);
        return;
      }
      if (tab === "army" || tab === "diplomacy") {
        return;
      }

      if (selectedArmyId) {
        const army = game.armies[selectedArmyId];
        if (army) {
          const from = provinceDef(army.provinceId);
          if (from.neighbors.includes(provinceId)) {
            chooseTarget(provinceId);
            return;
          }
        }
      }

      // Clicking away from a pending preview cancels it and treats the click as a fresh selection.
      if (pendingTargetId) {
        set({ pendingTargetId: null });
      }

      const occupant = Object.values(game.armies).find((army) => army.provinceId === provinceId);
      if (selectedArmyId) {
        if (occupant && occupant.nationId === player && occupant.id !== selectedArmyId) {
          selectArmy(occupant.id);
          return;
        }
        selectProvince(provinceId);
        return;
      }
      selectProvince(provinceId);
    },

    handleMapArmyClick: (armyId) => {
      const { game, tab, selectedArmyId, handleMapProvinceClick, selectArmy, selectProvince } = get();
      if (!game || game.status !== "playing") return;
      const army = game.armies[armyId];
      if (!army) return;

      // Clicking a token in build mode leaves build mode: own armies open their orders, others inspect the province.
      if (tab === "build") {
        if (army.nationId === game.playerNation) selectArmy(armyId);
        else selectProvince(army.provinceId);
        return;
      }
      // Army mode: clicking one of your armies jumps to Orders so you can command it. Diplomacy mode ignores tokens.
      if (tab === "army" || tab === "diplomacy") {
        if (tab === "army" && army.nationId === game.playerNation) selectArmy(armyId);
        return;
      }

      if (selectedArmyId && selectedArmyId !== armyId) {
        const selected = game.armies[selectedArmyId];
        if (
          selected &&
          selected.movesLeft > 0 &&
          provinceDef(selected.provinceId).neighbors.includes(army.provinceId)
        ) {
          // Adjacent own province: treat as a march / merge order. Otherwise just switch selection.
          handleMapProvinceClick(army.provinceId);
          return;
        }
      }

      if (army.nationId !== game.playerNation) {
        selectProvince(army.provinceId);
        return;
      }
      selectArmy(armyId);
    },

    chooseTarget: (provinceId) => {
      const { game, selectedArmyId, pushToast } = get();
      if (!game || !selectedArmyId) return;
      const army = game.armies[selectedArmyId];
      if (!army) return;
      const player = game.playerNation;
      if (army.nationId !== player) return;
      if (!provinceDef(army.provinceId).neighbors.includes(provinceId)) {
        pushToast("Armies can only act in an adjacent province.", "bad");
        return;
      }
      if (army.movesLeft <= 0) {
        pushToast(`${army.name} has no actions left this turn.`, "bad");
        return;
      }
      const targetOwner = game.provinces[provinceId].owner;
      if (targetOwner !== player) {
        if (army.attackedThisTurn) {
          pushToast(`${army.name} has already attacked this turn. It can still march.`, "bad");
          return;
        }
        const block = attackBlockReason(game, player, provinceId);
        if (block) {
          pushToast(block, "bad");
          return;
        }
      }
      set({ pendingTargetId: provinceId, tab: "orders" });
    },

    confirmTarget: () => {
      const { game, selectedArmyId, pendingTargetId, act } = get();
      if (!game || !selectedArmyId || !pendingTargetId) return;
      const beforeOwner = game.provinces[pendingTargetId].owner;
      const isMove = beforeOwner === game.playerNation;
      const result = isMove
        ? act({ type: "move-army", armyId: selectedArmyId, toProvinceId: pendingTargetId })
        : act({ type: "attack", armyId: selectedArmyId, toProvinceId: pendingTargetId });
      if (!result.ok) return;
      const next = get().game;
      const captured =
        !isMove && next !== null && next.status === "playing" && next.provinces[pendingTargetId].owner === next.playerNation;
      set({
        selectedArmyId: null,
        pendingTargetId: null,
        selectedProvinceId: captured ? pendingTargetId : null,
        tab: "orders"
      });
    },

    clearTarget: () => set({ pendingTargetId: null }),

    clearSelection: () => set({ selectedArmyId: null, selectedProvinceId: null, pendingTargetId: null }),

    setTab: (tab) => {
      const { tab: currentTab } = get();
      // Every tab has its own map mode, so switching tabs drops selections that belong to the previous mode.
      if (tab === currentTab) return;
      if (tab === "build") {
        // Entering build mode drops any army selection; a selected province stays focused if there is one.
        set({ tab, selectedArmyId: null, pendingTargetId: null });
        return;
      }
      if (tab === "army" || tab === "diplomacy") {
        set({ tab, selectedArmyId: null, selectedProvinceId: null, pendingTargetId: null });
        return;
      }
      if (currentTab !== "orders") {
        // Returning to Orders from another map mode starts from the clean orders overview.
        set({ tab, selectedProvinceId: null, selectedArmyId: null, pendingTargetId: null });
        return;
      }
      set({ tab });
    },

    endTurnRequest: () => {
      const { game } = get();
      if (!game || game.status !== "playing") return;
      const warnings = getEndTurnWarnings(game);
      if (warnings.length > 0) {
        set({ modal: "endTurn", helpReturn: null });
      } else {
        get().act({ type: "end-turn" });
      }
    },

    confirmEndTurn: () => {
      set({ modal: null });
      get().act({ type: "end-turn" });
    },

    dismissDispatch: () => {
      const { game } = get();
      if (!game) {
        set({ modal: null });
        return;
      }
      const completedTurn = game.lastReport?.completedTurn ?? game.turn;
      const seen = Math.max(get().seenReportTurn ?? 0, completedTurn);
      set({ modal: null, seenReportTurn: seen });
      saveCurrent({ seenReportTurn: seen });
    },

    respondOffer: (offerId, accept) => {
      get().act({ type: "respond-offer", offerId, accept });
    },

    openModal: (modal) => set({ modal, helpReturn: null }),

    openHelp: () => {
      const { modal } = get();
      set({ helpReturn: modal === "help" ? get().helpReturn : modal, modal: "help" });
    },

    closeModal: () => {
      const { modal, helpReturn } = get();
      if (modal === "end") return;
      if (modal === "help") {
        set({ modal: helpReturn, helpReturn: null });
        return;
      }
      if (modal === "dispatch") {
        get().dismissDispatch();
        return;
      }
      set({ modal: null, helpReturn: null });
    },

    pushToast: (text, tone = "info") => {
      const id = toastSeq;
      toastSeq += 1;
      set((state) => ({ toasts: [...state.toasts.slice(-3), { id, text, tone }] }));
      if (typeof window !== "undefined") {
        window.setTimeout(() => {
          get().dismissToast(id);
        }, 4600);
      }
    },

    dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }))
  };
});

/** Convenience selector: the player's nation definition from the active campaign. */
export function usePlayerNation() {
  const game = useGameStore((state) => state.game);
  return game ? NATIONS[game.playerNation] : null;
}
