import { create } from "zustand";
import {
  compileGame,
  parseConfig,
  type AssetBinding,
  type AssetBindings,
  type CompiledGame,
  type GameConfig,
  type Issue,
} from "@sgpt/schema";
import {
  createSession,
  findRound,
  money,
  nearMissGrid,
  randomSeed,
  runSpin,
  type FeatureRuntime,
  type RoundResult,
  type Session,
} from "@sgpt/engine";
import { buildFeatures, getModule, validateFeatures } from "@sgpt/features";
import {
  emptyAssets,
  loadAssets,
  planRound,
  type LoadedAssets,
  type Orientation,
  type Overlays,
  type Presenter,
  type RoundPlan,
} from "@sgpt/presenter";
import { getTemplate, TEMPLATES } from "@sgpt/templates";
import {
  listProjects,
  loadProject,
  newProjectId,
  saveProject,
  storageAvailable,
  type RecentEntry,
} from "../persistence/db";
import { generateLines, resizeGrid } from "../lib/edit";

export const START_BALANCE = 1000;
export const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;

interface Stats {
  spins: number;
  bet: number;
  won: number;
  hits: number;
  features: number;
  best: number;
}
const emptyStats = (): Stats => ({ spins: 0, bet: 0, won: 0, hits: 0, features: 0, best: 0 });

interface Snapshot {
  draft: GameConfig;
  assets: AssetBindings;
}

export interface WizardChoices {
  templateId: string;
  name: string;
  reels: number;
  rows: number;
  pay: "lines" | "ways";
  spin: "normal" | "tumble";
  freeSpins: boolean;
}

export interface GameState {
  projectId: string;
  /** The config being edited. May be invalid while the artist is mid-change. */
  draft: GameConfig;
  assets: AssetBindings;
  loadedAssets: LoadedAssets;
  /** Last valid compiled game — what's playing on the stage. */
  game: CompiledGame;
  features: FeatureRuntime[];
  issues: Issue[];
  valid: boolean;
  past: Snapshot[];
  future: Snapshot[];
  saveState: "saved" | "saving" | "unsaved" | "unavailable";
  recent: RecentEntry[];

  session: Session;
  balance: number;
  betIndex: number;
  spinning: boolean;
  replaying: boolean;
  auto: boolean;
  speed: number;
  paused: boolean;
  overlays: Overlays;
  orientation: Orientation;
  layoutEditing: boolean;
  last: RoundResult | null;
  plan: RoundPlan | null;
  planKey: number;
  winShown: number;
  status: string | null;
  stats: Stats;
  message: string | null;
  searching: string | null;
  presenter: Presenter | null;
  wizardOpen: boolean;

  // Project
  init(): Promise<void>;
  createFromWizard(c: WizardChoices): void;
  openProject(id: string): Promise<void>;
  loadConfig(raw: unknown, assets: AssetBindings, opts?: { id?: string; asNew?: boolean }): boolean;
  duplicate(): void;
  /** Edit the draft. `key` merges rapid edits (e.g. a slider drag) into one undo step. */
  edit(fn: (d: GameConfig) => void, key?: string): void;
  setAsset(id: string, binding: AssetBinding | null): void;
  undo(): void;
  redo(): void;
  setWizard(open: boolean): void;

  // Play
  attachPresenter(p: Presenter | null): void;
  initialGrid(): string[][];
  spin(opts?: { forcedGrid?: string[][]; seed?: number }): Promise<void>;
  replay(): Promise<void>;
  forceFeature(featureId: string, cheatId: string): Promise<void>;
  nearMiss(): Promise<void>;
  forceWin(minX: number, maxX: number, label: string): Promise<void>;
  changeBet(delta: number): void;
  toggleAuto(): void;
  setSpeed(s: number): void;
  setPaused(p: boolean): void;
  setOverlays(o: Partial<Overlays>): void;
  setOrientation(o: Orientation): void;
  setLayoutEditing(on: boolean): void;
  newSession(): void;
  setWinShown(v: number): void;
  setStatus(s: string | null): void;
  dismissMessage(): void;
}

// ---------- Analysis ----------

interface Analysis {
  issues: Issue[];
  ok: boolean;
  config?: GameConfig;
  game?: CompiledGame;
  features?: FeatureRuntime[];
}

export function analyse(raw: unknown): Analysis {
  const r = parseConfig(raw);
  if (!r.ok) return { issues: r.issues, ok: false };
  const fIssues = validateFeatures(r.config);
  const issues = [...r.issues, ...fIssues];
  if (fIssues.some((i) => i.severity === "error")) return { issues, ok: false, config: r.config };
  const game = compileGame(r.config);
  return { issues, ok: true, config: r.config, game, features: buildFeatures(game) };
}

/** Parts of the config that need a new engine and stage when they change. */
function structuralKey(c: GameConfig): string {
  const { presentation, meta, ...rest } = c;
  return JSON.stringify({ rest, layout: presentation.layout, orientation: meta.orientation });
}

function templateConfig(id: string): GameConfig {
  const a = analyse(structuredClone(getTemplate(id).config));
  if (!a.config) throw new Error(`Template ${id} is invalid`);
  return a.config;
}

/** `?speed=N` in the URL starts at that playback speed (used by end-to-end tests). */
function initialSpeed(): number {
  try {
    const v = Number(new URLSearchParams(globalThis.location?.search ?? "").get("speed"));
    return v > 0 && v <= 50 ? v : 1;
  } catch {
    return 1;
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let assetLoad = 0;

export const useGame = create<GameState>((set, get) => {
  const firstDraft = templateConfig(TEMPLATES[0]!.id);
  const first = analyse(firstDraft);

  /** Apply a new draft/assets: validate, recompile if needed, update the stage, schedule a save. */
  function apply(draft: GameConfig, assets: AssetBindings, opts: { fresh?: boolean } = {}) {
    const a = analyse(draft);
    const s = get();
    const next: Partial<GameState> = {
      draft: a.config && a.ok ? a.config : draft,
      assets,
      issues: a.issues,
      valid: a.ok,
    };
    if (a.ok && a.game && a.features) {
      const structural =
        opts.fresh || structuralKey(a.game.config) !== structuralKey(s.game.config);
      if (structural) {
        next.game = a.game;
        next.features = a.features;
        next.session = createSession(a.game, {
          seed: randomSeed(),
          balance: opts.fresh ? START_BALANCE : s.session.balance,
          features: a.features,
        });
        next.betIndex = Math.min(s.betIndex, a.game.config.bet.levels.length - 1);
        if (opts.fresh) {
          next.balance = START_BALANCE;
          next.betIndex = a.game.config.bet.defaultLevel;
          next.stats = emptyStats();
          next.last = null;
          next.plan = null;
        }
        next.auto = false;
        next.spinning = false;
        next.presenter = null;
      } else {
        // Presentation-only change: keep the running game and stage, and update them in place.
        s.presenter?.setPresentation(a.game.config.presentation);
      }
    }
    if (assets !== s.assets) {
      const n = ++assetLoad;
      void loadAssets(assets).then((loaded) => {
        if (n !== assetLoad) return;
        set({ loadedAssets: loaded });
        get().presenter?.setAssets(loaded);
      });
    }
    set(next);
    scheduleSave();
  }

  function scheduleSave() {
    if (!storageAvailable) {
      set({ saveState: "unavailable" });
      return;
    }
    set({ saveState: "unsaved" });
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const s = get();
      set({ saveState: "saving" });
      const ok = await saveProject({
        id: s.projectId,
        name: s.draft.meta.name,
        updatedAt: Date.now(),
        config: s.draft,
        assets: s.assets,
        parentId: s.draft.meta.parentId,
      });
      set({
        saveState: ok ? "saved" : "unavailable",
        recent: ok ? await listProjects() : get().recent,
      });
    }, 1500);
  }

  let lastKey: string | null = null;
  let lastAt = 0;

  async function play(
    r: RoundResult,
    presenter: Presenter,
    opts: { replay?: boolean; before?: number } = {},
  ) {
    const s = get();
    const session = s.session;
    set({
      spinning: true,
      replaying: !!opts.replay,
      message: null,
      last: r,
      plan: planRound(r, presenter.planInfo()),
      planKey: s.planKey + 1,
      winShown: 0,
      ...(opts.replay
        ? {}
        : {
            balance: money((opts.before ?? s.balance) - r.totalBet),
            stats: {
              spins: s.stats.spins + 1,
              bet: money(s.stats.bet + r.totalBet),
              won: money(s.stats.won + r.totalWin),
              hits: s.stats.hits + (r.totalWin > 0 ? 1 : 0),
              features: s.stats.features + (r.feature ? 1 : 0),
              best: Math.max(s.stats.best, r.x),
            },
          }),
    });
    await presenter.presentRound(r);
    if (get().session !== session || get().presenter !== presenter) return;
    set({ spinning: false, replaying: false, balance: session.balance });
    if (get().auto && !opts.replay) setTimeout(() => void get().spin(), r.totalWin > 0 ? 400 : 150);
  }

  return {
    projectId: newProjectId(),
    draft: first.config!,
    assets: {},
    loadedAssets: emptyAssets(),
    game: first.game!,
    features: first.features!,
    issues: first.issues,
    valid: true,
    past: [],
    future: [],
    saveState: "saved",
    recent: [],

    session: createSession(first.game!, {
      seed: randomSeed(),
      balance: START_BALANCE,
      features: first.features,
    }),
    balance: START_BALANCE,
    betIndex: first.config!.bet.defaultLevel,
    spinning: false,
    replaying: false,
    auto: false,
    speed: initialSpeed(),
    paused: false,
    overlays: { safeArea: false, device: "none" },
    orientation: "landscape",
    layoutEditing: false,
    last: null,
    plan: null,
    planKey: 0,
    winShown: 0,
    status: null,
    stats: emptyStats(),
    message: null,
    searching: null,
    presenter: null,
    wizardOpen: false,

    async init() {
      const recent = await listProjects();
      set({ recent, saveState: storageAvailable ? "saved" : "unavailable" });
      const skipWizard = new URLSearchParams(globalThis.location?.search ?? "").has("nowizard");
      if (recent[0]) await get().openProject(recent[0].id);
      else if (!skipWizard) set({ wizardOpen: true });
    },

    createFromWizard(c) {
      const d = templateConfig(c.templateId);
      d.meta.name = c.name.trim() || d.meta.name;
      d.meta.id = newProjectId();
      if (d.grid.reels !== c.reels || d.grid.rows !== c.rows) resizeGrid(d, c.reels, c.rows);
      if (c.pay !== d.paySystem.type) {
        if (c.pay === "ways") {
          d.paySystem = { type: "ways" };
          d.bet.payBasis = "virtualLineBet";
          d.bet.virtualLines = 25;
          d.paytable = d.paytable.filter(
            (e) => d.symbols.find((s) => s.id === e.symbolId)?.kind !== "wild",
          );
        } else {
          const counts = Array.from({ length: c.reels }, () => c.rows);
          const want = c.reels === 5 && c.rows === 3 ? 20 : Math.min(25, c.rows * 5);
          d.paySystem = { type: "lines", lines: generateLines(counts, want), bothWays: false };
          d.bet.payBasis = "lineBet";
        }
      }
      d.spin.mode = c.spin;
      if (!c.freeSpins) d.features = d.features.filter((f) => f.type !== "freeSpins");
      else if (!d.features.some((f) => f.type === "freeSpins")) {
        const m = getModule("freeSpins")!;
        d.features.push({
          id: "freeSpins",
          type: "freeSpins",
          enabled: true,
          config: m.defaults(d) as Record<string, unknown>,
        });
      }
      set({
        projectId: newProjectId(),
        past: [],
        future: [],
        wizardOpen: false,
        orientation: "landscape",
        layoutEditing: false,
      });
      apply(d, {}, { fresh: true });
    },

    async openProject(id) {
      const p = await loadProject(id);
      if (!p) {
        set({ message: "That project couldn't be opened." });
        return;
      }
      get().loadConfig(p.config, p.assets, { id: p.id });
    },

    loadConfig(raw, assets, opts = {}) {
      const a = analyse(raw);
      const draft = a.config ?? (raw as GameConfig);
      if (!a.config) {
        set({ message: `This project has problems: ${a.issues[0]?.message ?? "unknown"}` });
        return false;
      }
      set({
        projectId: opts.asNew || !opts.id ? newProjectId() : opts.id,
        past: [],
        future: [],
        wizardOpen: false,
        layoutEditing: false,
      });
      apply(draft, assets, { fresh: true });
      return true;
    },

    duplicate() {
      const s = get();
      const d = structuredClone(s.draft);
      d.meta.parentId = s.draft.meta.id;
      d.meta.id = newProjectId();
      d.meta.name = `${s.draft.meta.name} (variation)`.slice(0, 60);
      set({ projectId: newProjectId(), past: [], future: [] });
      apply(d, s.assets, { fresh: true });
      set({ message: "Duplicated as a variation. The original is still in Recent projects." });
    },

    edit(fn, key) {
      const s = get();
      const next = structuredClone(s.draft);
      fn(next);
      const now = Date.now();
      const merge = key && key === lastKey && now - lastAt < 900;
      lastKey = key ?? null;
      lastAt = now;
      set({
        past: merge ? s.past : [...s.past.slice(-99), { draft: s.draft, assets: s.assets }],
        future: [],
      });
      apply(next, s.assets);
    },

    setAsset(id, binding) {
      const s = get();
      const assets = { ...s.assets };
      if (binding) assets[id] = binding;
      else delete assets[id];
      set({ past: [...s.past.slice(-99), { draft: s.draft, assets: s.assets }], future: [] });
      lastKey = null;
      apply(s.draft, assets);
    },

    undo() {
      const s = get();
      const prev = s.past.at(-1);
      if (!prev || s.spinning) return;
      set({
        past: s.past.slice(0, -1),
        future: [{ draft: s.draft, assets: s.assets }, ...s.future],
      });
      lastKey = null;
      apply(prev.draft, prev.assets);
    },

    redo() {
      const s = get();
      const next = s.future[0];
      if (!next || s.spinning) return;
      set({ future: s.future.slice(1), past: [...s.past, { draft: s.draft, assets: s.assets }] });
      lastKey = null;
      apply(next.draft, next.assets);
    },

    setWizard(open) {
      set({ wizardOpen: open });
    },

    attachPresenter(p) {
      set({ presenter: p });
      if (p) {
        const s = get();
        p.setSpeed(s.speed);
        p.setPresentation(s.draft.presentation);
        p.setOverlays(s.overlays);
        if (s.layoutEditing)
          p.setLayoutEditing(true, (zones) =>
            get().edit((d) => (d.presentation.layout[get().orientation] = zones)),
          );
      }
    },

    initialGrid() {
      const { game, session } = get();
      return runSpin(game, { totalBet: 1, seed: session.sessionSeed ^ 0x5eed }).grid;
    },

    async spin(opts) {
      const s = get();
      if (!s.presenter || s.searching) return;
      if (s.spinning) {
        s.presenter.hurry();
        return;
      }
      if (s.paused) get().setPaused(false);
      const bet = s.game.config.bet.levels[s.betIndex]!;
      if (s.session.balance < bet - 1e-9) {
        set({
          auto: false,
          message: "Not enough balance for this bet. Lower the bet or start a new session.",
        });
        return;
      }
      const before = s.session.balance;
      const r = s.session.play(bet, { forcedGrid: opts?.forcedGrid, seed: opts?.seed });
      await play(r, s.presenter, { before });
    },

    async replay() {
      const s = get();
      if (!s.presenter || !s.last || s.spinning) return;
      const r = s.session.replay(s.last.seed, s.last.totalBet, { forcedGrid: undefined });
      // A forced round's grid isn't seed-derived: replay the exact round instead.
      const same = JSON.stringify(r.base.grid) === JSON.stringify(s.last.base.grid);
      await play(same ? r : s.last, s.presenter, { replay: true });
    },

    async forceFeature(featureId, cheatId) {
      const s = get();
      const inst = s.game.config.features.find((f) => f.id === featureId);
      const m = inst && getModule(inst.type);
      const cheat = m?.cheats.find((c) => c.id === cheatId);
      if (!inst || !m || !cheat) return;
      const grid = cheat.makeGrid(m.schema.parse(inst.config), s.game, randomSeed());
      await get().spin({ forcedGrid: grid });
    },

    async nearMiss() {
      const s = get();
      const a = s.features.find((f) => f.anticipation)?.anticipation;
      if (!a) {
        set({ message: "Near miss needs a feature with trigger symbols (e.g. free spins)." });
        return;
      }
      await get().spin({ forcedGrid: nearMissGrid(s.game, a.symbolId, a.needed, randomSeed()) });
    },

    async forceWin(minX, maxX, label) {
      const s = get();
      if (s.spinning || s.searching) return;
      set({ searching: `Looking for a ${label}…` });
      const bet = s.game.config.bet.levels[s.betIndex]!;
      const start = randomSeed();
      let found: RoundResult | null = null;
      // Search in slices so the page stays responsive.
      for (let slice = 0; slice < 40 && !found; slice++) {
        found = findRound(
          s.game,
          { totalBet: bet, features: s.features },
          (r) => r.x >= minX && r.x <= maxX,
          (start + slice * 7919) >>> 0,
          1500,
        );
        await new Promise((r) => setTimeout(r, 0));
        if (get().game !== s.game) break;
      }
      set({ searching: null });
      if (!found) {
        set({
          message: `No ${label} found in 60,000 tries. This game may not pay that much often.`,
        });
        return;
      }
      await get().spin({ seed: found.seed });
    },

    changeBet(delta) {
      const { betIndex, game, spinning } = get();
      if (spinning) return;
      set({ betIndex: Math.min(game.config.bet.levels.length - 1, Math.max(0, betIndex + delta)) });
    },

    toggleAuto() {
      const auto = !get().auto;
      set({ auto });
      if (auto && !get().spinning) void get().spin();
    },

    setSpeed(speed) {
      set({ speed });
      get().presenter?.setSpeed(speed);
    },

    setPaused(paused) {
      set({ paused });
      get().presenter?.setPaused(paused);
    },

    setOverlays(o) {
      const overlays = { ...get().overlays, ...o };
      set({ overlays });
      get().presenter?.setOverlays(overlays);
    },

    setOrientation(orientation) {
      if (orientation === get().orientation) return;
      set({ orientation, presenter: null, spinning: false, auto: false });
    },

    setLayoutEditing(on) {
      set({ layoutEditing: on });
      get().presenter?.setLayoutEditing(on, (zones) =>
        get().edit((d) => (d.presentation.layout[get().orientation] = zones)),
      );
    },

    newSession() {
      const { game, features, presenter } = get();
      set({
        session: createSession(game, { seed: randomSeed(), balance: START_BALANCE, features }),
        balance: START_BALANCE,
        auto: false,
        last: null,
        plan: null,
        winShown: 0,
        stats: emptyStats(),
        message: null,
      });
      presenter?.showGrid(get().initialGrid());
    },

    setWinShown(v) {
      set({ winShown: v });
    },
    setStatus(s) {
      set({ status: s });
    },
    dismissMessage() {
      set({ message: null });
    },
  };
});

export const fmtMoney = (v: number) =>
  new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
