import { create } from "zustand";
import {
  compileGame,
  mustParseConfig,
  type CompiledGame,
  type GameConfig,
  type TimingProfile,
} from "@sgpt/schema";
import {
  createSession,
  money,
  randomSeed,
  runSpin,
  type Session,
  type SpinResult,
} from "@sgpt/engine";
import { planSpin, type Look, type Presenter, type SpinPlan } from "@sgpt/presenter";
import { getTemplate, TEMPLATES } from "@sgpt/templates";

export const START_BALANCE = 1000;
export const SPEEDS = [0.25, 0.5, 1, 2] as const;

interface Stats {
  spins: number;
  bet: number;
  won: number;
  hits: number;
  best: number;
}
const emptyStats = (): Stats => ({ spins: 0, bet: 0, won: 0, hits: 0, best: 0 });

export interface GameState {
  templateId: string;
  config: GameConfig;
  game: CompiledGame;
  session: Session;
  balance: number;
  betIndex: number;
  spinning: boolean;
  replaying: boolean;
  auto: boolean;
  speed: number;
  look: Look;
  timing: TimingProfile;
  last: SpinResult | null;
  plan: SpinPlan | null;
  /** Changes on every presented spin; restarts the timeline playhead. */
  planKey: number;
  winShown: number;
  stats: Stats;
  message: string | null;
  presenter: Presenter | null;

  loadTemplate(id: string): void;
  attachPresenter(p: Presenter | null): void;
  initialGrid(): string[][];
  spin(): Promise<void>;
  replay(): Promise<void>;
  changeBet(delta: number): void;
  toggleAuto(): void;
  setSpeed(s: number): void;
  setLook(l: Look): void;
  setTiming(patch: Partial<TimingProfile>): void;
  resetTiming(): void;
  newSession(): void;
  setWinShown(v: number): void;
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

function build(templateId: string) {
  const config = mustParseConfig(getTemplate(templateId).config);
  const game = compileGame(config);
  const session = createSession(game, { seed: randomSeed(), balance: START_BALANCE });
  return { templateId, config, game, session };
}

export const useGame = create<GameState>((set, get) => {
  const first = build(TEMPLATES[0]!.id);
  return {
    ...first,
    balance: START_BALANCE,
    betIndex: first.config.bet.defaultLevel,
    spinning: false,
    replaying: false,
    auto: false,
    speed: initialSpeed(),
    look: first.config.presentation.look,
    timing: first.config.presentation.timing,
    last: null,
    plan: null,
    planKey: 0,
    winShown: 0,
    stats: emptyStats(),
    message: null,
    presenter: null,

    loadTemplate(id) {
      if (id === get().templateId) return;
      const b = build(id);
      set({
        ...b,
        balance: START_BALANCE,
        betIndex: b.config.bet.defaultLevel,
        spinning: false,
        replaying: false,
        auto: false,
        last: null,
        plan: null,
        winShown: 0,
        stats: emptyStats(),
        message: null,
        presenter: null,
        // Keep the artist's look and timing choices across templates.
        config: { ...b.config, presentation: { look: get().look, timing: get().timing } },
      });
    },

    attachPresenter(p) {
      set({ presenter: p });
      if (p) {
        p.setSpeed(get().speed);
        p.setTiming(get().timing);
        p.setLook(get().look);
      }
    },

    initialGrid() {
      const { game, session } = get();
      return runSpin(game, { totalBet: 1, seed: session.sessionSeed ^ 0x5eed }).grid;
    },

    async spin() {
      const s = get();
      if (!s.presenter) return;
      if (s.spinning) {
        s.presenter.hurry();
        return;
      }
      const bet = s.config.bet.levels[s.betIndex]!;
      if (s.session.balance < bet - 1e-9) {
        set({
          auto: false,
          message: "Not enough balance for this bet. Lower the bet or start a new session.",
        });
        return;
      }
      const session = s.session;
      const before = session.balance;
      const r = session.spin(bet);
      set({
        spinning: true,
        replaying: false,
        message: null,
        last: r,
        plan: planSpin(r, s.game.reels, s.game.rows, s.timing),
        planKey: s.planKey + 1,
        balance: money(before - bet),
        winShown: 0,
        stats: {
          spins: s.stats.spins + 1,
          bet: money(s.stats.bet + bet),
          won: money(s.stats.won + r.totalWin),
          hits: s.stats.hits + (r.totalWin > 0 ? 1 : 0),
          best: Math.max(s.stats.best, r.x),
        },
      });
      await s.presenter.present(r);
      if (get().session !== session) return; // template changed mid-spin
      set({ spinning: false, balance: session.balance });
      if (get().auto) setTimeout(() => void get().spin(), r.totalWin > 0 ? 400 : 150);
    },

    async replay() {
      const s = get();
      if (!s.presenter || !s.last || s.spinning) return;
      const r = s.session.replay(s.last.seed, s.last.totalBet);
      set({
        spinning: true,
        replaying: true,
        plan: planSpin(r, s.game.reels, s.game.rows, s.timing),
        planKey: s.planKey + 1,
        winShown: 0,
      });
      await s.presenter.present(r);
      if (get().session !== s.session) return;
      set({ spinning: false, replaying: false });
    },

    changeBet(delta) {
      const { betIndex, config, spinning } = get();
      if (spinning) return;
      const next = Math.min(config.bet.levels.length - 1, Math.max(0, betIndex + delta));
      set({ betIndex: next });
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

    setLook(look) {
      set({ look });
      get().presenter?.setLook(look);
    },

    setTiming(patch) {
      const timing = { ...get().timing, ...patch };
      set({ timing });
      get().presenter?.setTiming(timing);
    },

    resetTiming() {
      const timing = mustParseConfig(getTemplate(get().templateId).config).presentation.timing;
      set({ timing });
      get().presenter?.setTiming(timing);
    },

    newSession() {
      const { game, presenter } = get();
      const session = createSession(game, { seed: randomSeed(), balance: START_BALANCE });
      set({
        session,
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
  };
});

export const fmtMoney = (v: number) =>
  new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
