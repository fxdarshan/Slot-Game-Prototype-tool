import { z } from "zod";

/**
 * GameConfig v1 — the single source of truth for a game (architecture.md §6, ADR 005).
 * Phase 1 covers: fixed grid, lines or ways, regular/wild/scatter symbols, weights,
 * normal spins and the timing profile. Later phases extend this schema and add migrations.
 */
export const SCHEMA_VERSION = 1 as const;

const id = z
  .string()
  .min(1)
  .max(12)
  .regex(/^[A-Z0-9_]+$/, "Use capital letters, digits or _ (for example H1, WILD)");

export const SymbolKind = z.enum([
  "regular",
  "wild",
  "scatter",
  "multiplier",
  "cash",
  "collect",
  "jackpot",
  "collection",
  "mystery",
  "blocker",
]);
export type SymbolKind = z.infer<typeof SymbolKind>;

export const PlaceholderShape = z.enum(["box", "circle", "diamond", "hex", "star"]);
export type PlaceholderShape = z.infer<typeof PlaceholderShape>;

export const SymbolDef = z.object({
  id,
  name: z.string().min(1).max(40),
  tier: z.enum(["low", "high", "special"]),
  kind: SymbolKind.default("regular"),
  /** Wilds only: which symbols the wild can stand in for. */
  substitutes: z.union([z.literal("all"), z.array(id)]).optional(),
  placeholder: z.object({
    shape: PlaceholderShape.default("box"),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    label: z.string().max(8).optional(),
  }),
});
export type SymbolDef = z.infer<typeof SymbolDef>;

export const GridConfig = z.object({
  reels: z.number().int().min(3).max(8),
  rows: z.number().int().min(2).max(8),
});
export type GridConfig = z.infer<typeof GridConfig>;

export const PaySystem = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("lines"),
    /** Each line lists the row index (0 = top) on every reel, left to right. */
    lines: z
      .array(z.array(z.number().int().min(0)))
      .min(1)
      .max(100),
    bothWays: z.boolean().default(false),
  }),
  z.object({ type: z.literal("ways") }),
]);
export type PaySystem = z.infer<typeof PaySystem>;

/** Pays for N of a kind. Keys are counts ("3", "4", "5"); values are multiples of the bet unit. */
export const Pays = z.record(z.string().regex(/^\d+$/), z.number().min(0));

export const PaytableEntry = z.object({
  symbolId: id,
  pays: Pays,
});
export type PaytableEntry = z.infer<typeof PaytableEntry>;

export const BetConfig = z.object({
  levels: z.array(z.number().positive()).min(1),
  defaultLevel: z.number().int().min(0).default(0),
  /**
   * What paytable values multiply:
   * lineBet = total bet ÷ number of lines; totalBet = total bet;
   * virtualLineBet = total bet ÷ virtualLines (common for ways games).
   * Scatter pays always multiply the total bet.
   */
  payBasis: z.enum(["lineBet", "totalBet", "virtualLineBet"]).default("lineBet"),
  virtualLines: z.number().int().positive().default(20),
  /** Max win as a multiple of total bet. 0 = no cap. */
  maxWinX: z.number().min(0).default(5000),
  multiplierMode: z.enum(["add", "multiply"]).default("multiply"),
});
export type BetConfig = z.infer<typeof BetConfig>;

export const ReelsConfig = z.object({
  mode: z.literal("weights"),
  /** One entry per reel: symbolId → relative weight. 0 or missing = never appears on that reel. */
  weights: z.array(z.record(id, z.number().min(0))),
});
export type ReelsConfig = z.infer<typeof ReelsConfig>;

export const SpinConfig = z.object({
  mode: z.literal("normal").default("normal"),
});

/** All presentation timings are in milliseconds unless noted. */
export const TimingProfile = z.object({
  windUpMs: z.number().min(0).max(1000).default(120),
  /** Time from pressing Spin until the first reel starts stopping. */
  spinDurationMs: z.number().min(0).max(10000).default(800),
  reelStopStaggerMs: z.number().min(0).max(2000).default(180),
  /** Reel speed while spinning, in symbol heights per second. */
  spinSpeed: z.number().min(2).max(80).default(24),
  /** 0 = hard stop, 1 = big bounce. */
  stopBounce: z.number().min(0).max(1).default(0.4),
  /** Time all wins are shown together before cycling. */
  winShowAllMs: z.number().min(0).max(10000).default(1400),
  /** Time each win is shown while cycling. */
  winCycleMs: z.number().min(200).max(10000).default(1100),
  countUpMs: z.number().min(0).max(10000).default(900),
});
export type TimingProfile = z.infer<typeof TimingProfile>;

export const PresentationConfig = z.object({
  look: z.enum(["greybox", "colour"]).default("greybox"),
  timing: TimingProfile.default(TimingProfile.parse({})),
});
export type PresentationConfig = z.infer<typeof PresentationConfig>;

export const GameConfig = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  meta: z.object({
    id: z.string().min(1),
    name: z.string().min(1).max(60),
    themeNotes: z.string().max(2000).optional(),
    orientation: z.enum(["landscape", "portrait", "both"]).default("landscape"),
  }),
  bet: BetConfig,
  grid: GridConfig,
  paySystem: PaySystem,
  symbols: z.array(SymbolDef).min(2),
  paytable: z.array(PaytableEntry),
  reels: ReelsConfig,
  spin: SpinConfig.default({ mode: "normal" }),
  presentation: PresentationConfig.default(PresentationConfig.parse({})),
});
export type GameConfig = z.infer<typeof GameConfig>;
/** Config as written in templates and files, before defaults are filled in. */
export type GameConfigInput = z.input<typeof GameConfig>;
