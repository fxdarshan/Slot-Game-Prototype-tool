import { GameConfig } from "./config";
import { migrate } from "./migrate";

export interface Issue {
  /** Path to the field, e.g. ["paySystem", "lines", 3]. Panels use it to highlight the field. */
  path: (string | number)[];
  severity: "error" | "warning";
  /** Plain-language message for artists. */
  message: string;
}

export type ParseResult =
  { ok: true; config: GameConfig; issues: Issue[] } | { ok: false; issues: Issue[] };

/** Upgrade old versions, fill defaults, check shapes, then check the cross-rules. Errors block play. */
export function parseConfig(input: unknown): ParseResult {
  let migrated: unknown;
  try {
    migrated = migrate(input);
  } catch (e) {
    return { ok: false, issues: [{ path: [], severity: "error", message: (e as Error).message }] };
  }
  const parsed = GameConfig.safeParse(migrated);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({
        path: i.path.filter((p): p is string | number => typeof p !== "symbol"),
        severity: "error",
        message: i.message,
      })),
    };
  }
  const issues = crossRules(parsed.data);
  if (issues.some((i) => i.severity === "error")) return { ok: false, issues };
  return { ok: true, config: parsed.data, issues };
}

/** Like parseConfig, but throws with every message joined. For templates and tests. */
export function mustParseConfig(input: unknown): GameConfig {
  const r = parseConfig(input);
  if (!r.ok) {
    throw new Error(
      "Invalid game config:\n" +
        r.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`).join("\n"),
    );
  }
  return r.config;
}

/** Rows on each reel (handles irregular grids). */
export function rowsOf(c: Pick<GameConfig, "grid">): number[] {
  const { reels, rows, rowsPerReel } = c.grid;
  return Array.from({ length: reels }, (_, r) => rowsPerReel?.[r] ?? rows);
}

export function crossRules(c: GameConfig): Issue[] {
  const out: Issue[] = [];
  const err = (path: Issue["path"], message: string) =>
    out.push({ path, severity: "error", message });
  const warn = (path: Issue["path"], message: string) =>
    out.push({ path, severity: "warning", message });

  const { reels, rows } = c.grid;
  if (c.grid.rowsPerReel) {
    if (c.grid.rowsPerReel.length !== reels)
      err(
        ["grid", "rowsPerReel"],
        `Rows are set for ${c.grid.rowsPerReel.length} reels, but the grid has ${reels}.`,
      );
    c.grid.rowsPerReel.forEach((n, r) => {
      if (n > rows)
        err(
          ["grid", "rowsPerReel", r],
          `Reel ${r + 1} has ${n} rows; the tallest reel is set to ${rows}.`,
        );
    });
  }
  const rowCounts = rowsOf(c);
  const cells = rowCounts.reduce((a, b) => a + b, 0);

  const ids = new Set<string>();
  c.symbols.forEach((s, i) => {
    if (ids.has(s.id))
      err(["symbols", i, "id"], `Two symbols are called ${s.id}. Each symbol needs its own ID.`);
    ids.add(s.id);
  });
  const byId = new Map(c.symbols.map((s) => [s.id, s]));

  // Wilds
  c.symbols.forEach((s, i) => {
    if (s.kind !== "wild" || !Array.isArray(s.substitutes)) return;
    for (const t of s.substitutes) {
      const target = byId.get(t);
      if (!target)
        err(["symbols", i, "substitutes"], `${s.id} substitutes for ${t}, which doesn't exist.`);
      else if (target.id === s.id)
        err(["symbols", i, "substitutes"], `${s.id} can't substitute for itself.`);
      else if (target.kind === "scatter")
        warn(
          ["symbols", i, "substitutes"],
          `${s.id} substitutes for scatter ${t}; wilds usually don't.`,
        );
    }
  });

  // Paytable
  c.paytable.forEach((e, i) => {
    if (!byId.has(e.symbolId))
      err(
        ["paytable", i, "symbolId"],
        `The paytable has a row for ${e.symbolId}, which isn't a symbol.`,
      );
    for (const k of Object.keys(e.pays)) {
      const n = Number(k);
      const isScatter = byId.get(e.symbolId)?.kind === "scatter";
      const max = isScatter || c.paySystem.type === "cluster" ? cells : reels;
      if (n < 1 || n > max)
        err(
          ["paytable", i, "pays", k],
          `${e.symbolId} pays for ${n} of a kind, but the grid only allows up to ${max}.`,
        );
    }
  });
  const paying = new Set(
    c.paytable.filter((e) => Object.values(e.pays).some((v) => v > 0)).map((e) => e.symbolId),
  );
  c.symbols.forEach((s, i) => {
    if (s.kind === "regular" && !paying.has(s.id))
      warn(["symbols", i], `${s.id} has no paytable row, so it never pays.`);
  });

  // Cluster pays
  if (c.paySystem.type === "cluster") {
    c.paytable.forEach((e, i) => {
      const keys = Object.keys(e.pays).map(Number);
      if (byId.get(e.symbolId)?.kind !== "scatter" && keys.length && Math.min(...keys) < 4)
        warn(
          ["paytable", i, "pays"],
          `${e.symbolId} pays for clusters of ${Math.min(...keys)}. Cluster games usually start at 4 or 5, or small groups win very often.`,
        );
    });
    if (cells < 16)
      warn(["grid"], "Cluster pays need room for groups to form; use at least 5×4 or 6×5.");
  }

  // MegaWays
  if (c.paySystem.type === "megaways") {
    const ps = c.paySystem;
    if (c.grid.rowsPerReel)
      err(
        ["grid", "rowsPerReel"],
        "MegaWays reels change height every spin; turn off different rows per reel.",
      );
    if (ps.minHeight > rows)
      err(
        ["paySystem", "minHeight"],
        `The smallest reel height (${ps.minHeight}) is taller than the grid (${rows} rows).`,
      );
    if (ps.heightWeights && ps.heightWeights.length !== reels)
      err(
        ["paySystem", "heightWeights"],
        `Height odds are set for ${ps.heightWeights.length} reels, but the grid has ${reels}.`,
      );
    ps.heightWeights?.forEach((w, r) => {
      const any = Object.entries(w).some(
        ([h, v]) => v > 0 && Number(h) >= ps.minHeight && Number(h) <= rows,
      );
      if (!any)
        err(["paySystem", "heightWeights", r], `Reel ${r + 1} has no height that can land.`);
    });
  }

  // Lines
  if (c.paySystem.type === "lines") {
    c.paySystem.lines.forEach((line, li) => {
      if (line.length !== reels)
        err(
          ["paySystem", "lines", li],
          `Line ${li + 1} has ${line.length} positions but the grid has ${reels} reels.`,
        );
      line.forEach((r, ri) => {
        const max = rowCounts[ri] ?? rows;
        if (r >= max)
          err(
            ["paySystem", "lines", li, ri],
            `Line ${li + 1} goes to row ${r + 1} on reel ${ri + 1}, outside a ${max}-row reel.`,
          );
      });
    });
    if (c.bet.payBasis === "virtualLineBet")
      warn(["bet", "payBasis"], "Lines games usually pay on the line bet, not a virtual line bet.");
  }

  // Bet
  if (c.bet.defaultLevel >= c.bet.levels.length)
    err(["bet", "defaultLevel"], "The default bet points past the end of the bet levels.");

  // Reel weights
  if (c.reels.weights.length !== reels)
    err(
      ["reels", "weights"],
      `Weights are set for ${c.reels.weights.length} reels, but the grid has ${reels}.`,
    );
  c.reels.weights.forEach((w, ri) => {
    let total = 0;
    for (const [sid, v] of Object.entries(w)) {
      if (!byId.has(sid))
        err(
          ["reels", "weights", ri, sid],
          `Reel ${ri + 1} has a weight for ${sid}, which isn't a symbol.`,
        );
      total += v;
    }
    if (total <= 0)
      err(["reels", "weights", ri], `Reel ${ri + 1} has no symbols with a weight above 0.`);
  });

  // Features
  const fids = new Set<string>();
  c.features.forEach((f, i) => {
    if (fids.has(f.id)) err(["features", i, "id"], `Two features are called ${f.id}.`);
    fids.add(f.id);
  });
  c.bonusHierarchy.forEach((fid, i) => {
    if (!fids.has(fid))
      warn(["bonusHierarchy", i], `The bonus order lists ${fid}, which isn't a feature.`);
  });

  // Tiers
  const t = c.presentation.winTiers;
  if (!(t.big.x < t.mega.x && t.mega.x < t.epic.x))
    err(["presentation", "winTiers"], "Win tiers must go up: Big < Mega < Epic.");

  return out;
}
