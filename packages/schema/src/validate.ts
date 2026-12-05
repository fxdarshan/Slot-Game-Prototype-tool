import { GameConfig, type GameConfigInput } from "./config";

export interface Issue {
  /** Path to the field, e.g. ["paySystem", "lines", 3]. Panels use it to highlight the field. */
  path: (string | number)[];
  severity: "error" | "warning";
  /** Plain-language message for artists. */
  message: string;
}

export type ParseResult =
  { ok: true; config: GameConfig; issues: Issue[] } | { ok: false; issues: Issue[] };

/** Fill defaults, check shapes, then check the cross-rules. Errors block play; warnings don't. */
export function parseConfig(input: unknown): ParseResult {
  const parsed = GameConfig.safeParse(input);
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
export function mustParseConfig(input: GameConfigInput): GameConfig {
  const r = parseConfig(input);
  if (!r.ok) {
    throw new Error(
      "Invalid game config:\n" +
        r.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`).join("\n"),
    );
  }
  return r.config;
}

export function crossRules(c: GameConfig): Issue[] {
  const out: Issue[] = [];
  const err = (path: Issue["path"], message: string) =>
    out.push({ path, severity: "error", message });
  const warn = (path: Issue["path"], message: string) =>
    out.push({ path, severity: "warning", message });

  const { reels, rows } = c.grid;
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
      const max = isScatter ? reels * rows : reels;
      if (n < 1 || n > max)
        err(
          ["paytable", i, "pays", k],
          `${e.symbolId} pays for ${n} of a kind, but the grid only allows up to ${max}.`,
        );
    }
  });
  const paying = new Set(c.paytable.map((e) => e.symbolId));
  c.symbols.forEach((s, i) => {
    if (s.kind === "regular" && !paying.has(s.id))
      warn(["symbols", i], `${s.id} has no paytable row, so it never pays.`);
  });

  // Lines
  if (c.paySystem.type === "lines") {
    c.paySystem.lines.forEach((line, li) => {
      if (line.length !== reels)
        err(
          ["paySystem", "lines", li],
          `Line ${li + 1} has ${line.length} positions but the grid has ${reels} reels.`,
        );
      line.forEach((r, ri) => {
        if (r >= rows)
          err(
            ["paySystem", "lines", li, ri],
            `Line ${li + 1} goes to row ${r + 1} on reel ${ri + 1}, outside a ${rows}-row grid.`,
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

  return out;
}
