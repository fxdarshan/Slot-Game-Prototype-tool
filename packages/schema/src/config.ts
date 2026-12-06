import { z } from "zod";

/**
 * GameConfig — the single source of truth for a game (architecture.md §6, ADR 005).
 * v1 (Phase 1): fixed grid, lines/ways, regular/wild/scatter, weights, normal spins, timing.
 * v2 (Phase 2): irregular grids, tumbling spins, stop order, anticipation, feature modules,
 *               win tiers, highlight style, layout zones.
 */
export const SCHEMA_VERSION = 2 as const;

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
  name: z.string().min(1, "Give the symbol a name").max(40),
  tier: z.enum(["low", "high", "special"]),
  kind: SymbolKind.default("regular"),
  /** Wilds only: which symbols the wild can stand in for. */
  substitutes: z.union([z.literal("all"), z.array(id)]).optional(),
  placeholder: z.object({
    shape: PlaceholderShape.default("box"),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #3DD6F5"),
    label: z.string().max(8).optional(),
  }),
});
export type SymbolDef = z.infer<typeof SymbolDef>;

export const GridConfig = z.object({
  reels: z.number().int().min(3).max(8),
  /** Tallest reel. */
  rows: z.number().int().min(2).max(8),
  /** Irregular grids (e.g. 3-4-5-4-3): rows on each reel, each ≤ rows. Omit for a regular grid. */
  rowsPerReel: z.array(z.number().int().min(1).max(8)).optional(),
});
export type GridConfig = z.infer<typeof GridConfig>;

export const PaySystem = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("lines"),
    /** Each line lists the row index (0 = top) on every reel, left to right. */
    lines: z
      .array(z.array(z.number().int().min(0)))
      .min(1, "Add at least one line")
      .max(100),
    bothWays: z.boolean().default(false),
  }),
  z.object({ type: z.literal("ways") }),
  /**
   * Cluster pays: groups of the same symbol touching up/down/left/right pay by group size.
   * Paytable keys are the smallest size of each band: { "5": 1, "7": 2 } pays 5–6 at ×1, 7+ at ×2.
   */
  z.object({ type: z.literal("cluster") }),
  /**
   * MegaWays-style: every spin each reel lands with a random height (minHeight … grid.rows),
   * and ways = product of the heights. `heightWeights[reel]` maps height → relative odds;
   * missing = every height equally likely.
   */
  z.object({
    type: z.literal("megaways"),
    minHeight: z.number().int().min(1).max(8).default(2),
    heightWeights: z.array(z.record(z.string().regex(/^\d+$/), z.number().min(0))).optional(),
  }),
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
  levels: z.array(z.number().positive()).min(1, "Add at least one bet level"),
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

export const ReelWeights = z.array(z.record(id, z.number().min(0)));
export type ReelWeights = z.infer<typeof ReelWeights>;
export const ReelsConfig = z.object({
  mode: z.literal("weights"),
  /** One entry per reel: symbolId → relative weight. 0 or missing = never appears on that reel. */
  weights: ReelWeights,
});
export type ReelsConfig = z.infer<typeof ReelsConfig>;

export const SpinConfig = z.object({
  mode: z.enum(["normal", "tumble"]).default("normal"),
  /**
   * How a new spin looks. "reels": classic spinning reel strips. "drop": the old symbols fall out
   * and the new ones fall straight in (tumble games). "auto": drop for tumble games, reels otherwise.
   */
  style: z.enum(["auto", "reels", "drop"]).default("auto"),
  /** Order the reels stop (or drop) in. */
  stopOrder: z.enum(["ltr", "together", "random"]).default("ltr"),
  /** Slow the remaining reels when a feature is one trigger symbol away. */
  anticipation: z.boolean().default(true),
  tumble: z
    .object({
      /** Most cascades in one spin. */
      maxCascades: z.number().int().min(1).max(50).default(20),
      /** Win multiplier for each cascade step: [1, 2, 3, 5] = ×1 first, ×2 after the first tumble… Empty = none. */
      multiplierLadder: z.array(z.number().min(1).max(1000)).max(20).default([]),
    })
    .default({ maxCascades: 20, multiplierLadder: [] }),
});
export type SpinConfig = z.infer<typeof SpinConfig>;

/** The spin style actually used ("auto" resolved). */
export function spinStyleOf(spin: Pick<SpinConfig, "style" | "mode">): "reels" | "drop" {
  if (spin.style === "auto") return spin.mode === "tumble" ? "drop" : "reels";
  return spin.style;
}

/** A feature module switched on for this game. Its config is checked by the module's own schema. */
export const FeatureInstance = z.object({
  id: z.string().min(1).max(40),
  type: z.string().min(1),
  enabled: z.boolean().default(true),
  config: z.record(z.string(), z.unknown()).default({}),
});
export type FeatureInstance = z.infer<typeof FeatureInstance>;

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
  /** Drop style: time for the old symbols to fall off the bottom of the screen. */
  dropOutMs: z.number().min(50).max(3000).default(300),
  /** Drop style: how long the reels stay empty before the new symbols fall in (35 ms ≈ 2 frames). */
  dropBlankMs: z.number().min(0).max(1000).default(35),
  /** Drop style: time for the new symbols to fall in from the top. */
  dropInMs: z.number().min(50).max(3000).default(380),
  /** Drop style: delay between rows as a column falls (bottom row first). */
  dropRowStaggerMs: z.number().min(0).max(300).default(25),
  /** Extra spin time per reel while anticipating a feature. */
  anticipationMs: z.number().min(0).max(5000).default(1200),
  /** Time all wins are shown together before cycling. */
  winShowAllMs: z.number().min(0).max(10000).default(1400),
  /** Time each win is shown while cycling. */
  winCycleMs: z.number().min(200).max(10000).default(1100),
  countUpMs: z.number().min(0).max(10000).default(900),
  /** Tumble: show the step's wins, pop them, drop the new symbols. */
  tumbleWinMs: z.number().min(0).max(5000).default(700),
  tumbleRemoveMs: z.number().min(0).max(3000).default(280),
  tumbleDropMs: z.number().min(0).max(3000).default(380),
  /** Hold & Win: one respin (empty cells spin, new cash lands)… */
  respinMs: z.number().min(100).max(5000).default(900),
  /** …and each value collected at the end. */
  collectStepMs: z.number().min(20).max(2000).default(160),
  /** Pick and wheel bonuses: one pick reveal, one wheel spin. */
  pickRevealMs: z.number().min(100).max(5000).default(700),
  wheelSpinMs: z.number().min(500).max(15000).default(4200),
  /** Feature intro and outro placeholder screens. */
  featureIntroMs: z.number().min(0).max(10000).default(2200),
  featureOutroMs: z.number().min(0).max(10000).default(2600),
});
export type TimingProfile = z.infer<typeof TimingProfile>;

export const RectSchema = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
});
export type ZoneRect = z.infer<typeof RectSchema>;

export const LayoutZones = z.object({
  /** Area the reels are fitted into. */
  reels: RectSchema,
  logo: RectSchema,
});
export type LayoutZones = z.infer<typeof LayoutZones>;

export const DEFAULT_LAYOUT: { landscape: LayoutZones; portrait: LayoutZones } = {
  landscape: {
    reels: { x: 300, y: 190, w: 1320, h: 760 },
    logo: { x: 730, y: 48, w: 460, h: 100 },
  },
  portrait: { reels: { x: 110, y: 560, w: 860, h: 860 }, logo: { x: 240, y: 240, w: 600, h: 180 } },
};

const Tier = z.object({
  /** Threshold as a multiple of the total bet. */
  x: z.number().positive(),
  /** Celebration length. */
  ms: z.number().min(0).max(20000),
});

export const PresentationConfig = z.object({
  look: z.enum(["greybox", "colour"]).default("greybox"),
  timing: TimingProfile.default(TimingProfile.parse({})),
  highlight: z
    .object({
      lines: z.boolean().default(true),
      frames: z.boolean().default(true),
      dim: z.boolean().default(true),
      cycle: z.boolean().default(true),
    })
    .default({ lines: true, frames: true, dim: true, cycle: true }),
  winTiers: z
    .object({ big: Tier, mega: Tier, epic: Tier })
    .default({ big: { x: 10, ms: 2500 }, mega: { x: 25, ms: 4000 }, epic: { x: 50, ms: 6000 } }),
  layout: z
    .object({ landscape: LayoutZones, portrait: LayoutZones })
    .default(() => structuredClone(DEFAULT_LAYOUT)),
});
export type PresentationConfig = z.infer<typeof PresentationConfig>;

export const GameConfig = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  meta: z.object({
    id: z.string().min(1),
    name: z.string().min(1, "Give the game a name").max(60),
    themeNotes: z.string().max(2000).optional(),
    orientation: z.enum(["landscape", "portrait", "both"]).default("landscape"),
    /** Set when this game was duplicated from another (for later A/B comparison). */
    parentId: z.string().optional(),
  }),
  bet: BetConfig,
  grid: GridConfig,
  paySystem: PaySystem,
  symbols: z.array(SymbolDef).min(2, "A game needs at least two symbols"),
  paytable: z.array(PaytableEntry),
  reels: ReelsConfig,
  spin: SpinConfig.default(() => SpinConfig.parse({})),
  features: z.array(FeatureInstance).default([]),
  /** Feature ids in trigger priority order. Missing ids come after, in list order. */
  bonusHierarchy: z.array(z.string()).default([]),
  presentation: PresentationConfig.default(() => PresentationConfig.parse({})),
});
export type GameConfig = z.infer<typeof GameConfig>;
/** Config as written in templates and files, before defaults are filled in. */
export type GameConfigInput = z.input<typeof GameConfig>;
