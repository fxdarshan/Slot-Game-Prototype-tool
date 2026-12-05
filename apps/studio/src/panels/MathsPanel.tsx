import { useState } from "react";
import { compileGame, rowsOf } from "@sgpt/schema";
import { playRound, spinSeed } from "@sgpt/engine";
import { buildFeatures } from "@sgpt/features";
import {
  Button,
  Card,
  Hint,
  IssueLines,
  SectionLabel,
  Segmented,
  Stat,
  useIssues,
} from "../components/ui";
import { SymbolIcon } from "../components/SymbolIcon";
import { analyse, useGame } from "../store/gameStore";
import { applyVolatility } from "../lib/edit";

/** Weights per reel, volatility presets and a quick estimate (Phase 2 WP4). */
export function MathsPanel() {
  const d = useGame((s) => s.draft);
  const edit = useGame((s) => s.edit);
  const valid = useGame((s) => s.valid);
  const [reel, setReel] = useState(0);
  const fsIndex = d.features.findIndex(
    (f) => f.type === "freeSpins" && Array.isArray(f.config.weights),
  );
  const [set, setSet] = useState<"base" | "fs">("base");
  const usingFs = set === "fs" && fsIndex >= 0;
  const weights = usingFs
    ? (d.features[fsIndex]!.config.weights as Record<string, number>[])
    : d.reels.weights;
  const r = Math.min(reel, weights.length - 1);
  const w = weights[r] ?? {};
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  const rows = rowsOf(d)[r] ?? d.grid.rows;
  const issues = useIssues(["reels"]);

  const setWeight = (id: string, v: number) =>
    edit((c) => {
      const target = usingFs
        ? (c.features[fsIndex]!.config.weights as Record<string, number>[])
        : c.reels.weights;
      target[r]![id] = v;
    }, `w.${set}.${r}.${id}`);

  return (
    <>
      {fsIndex >= 0 && (
        <Segmented
          label="Reel set"
          value={set}
          onChange={setSet}
          options={[
            { value: "base", label: "Base game reels" },
            { value: "fs", label: "Free-spin reels" },
          ]}
        />
      )}
      <div className="flex gap-1" role="tablist" aria-label="Reel">
        {weights.map((_, i) => (
          <button
            key={i}
            role="tab"
            aria-selected={i === r}
            onClick={() => setReel(i)}
            className={`flex-1 rounded-sm py-1.5 text-sm ${i === r ? "bg-accent font-semibold text-accent-ink" : "bg-surface-2 text-muted"}`}
          >
            R{i + 1}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">
        How often each symbol appears on reel {r + 1}. A bigger number means more often.
      </p>
      <div className="flex flex-col gap-2">
        {d.symbols.map((s) => {
          const v = w[s.id] ?? 0;
          const share = total > 0 ? v / total : 0;
          return (
            <div key={s.id} className="grid grid-cols-[28px_1fr_42px] items-center gap-2">
              <SymbolIcon def={s} look={d.presentation.look} size={28} />
              <div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  step={0.5}
                  value={v}
                  aria-label={`${s.id} weight on reel ${r + 1}`}
                  onChange={(e) => setWeight(s.id, Number(e.target.value))}
                  className="w-full accent-[var(--color-accent)]"
                />
                <div className="h-1 overflow-hidden rounded bg-surface-3">
                  <div
                    className="h-full rounded bg-accent-2"
                    style={{ width: `${Math.min(100, share * 100 * 3)}%` }}
                  />
                </div>
                <div className="mt-0.5 text-[10px] text-dim">
                  {v > 0
                    ? `~1 in ${(1 / share).toFixed(1)} positions · ${(share * rows).toFixed(2)} per spin`
                    : "never on this reel"}
                </div>
              </div>
              <span className="text-right text-sm tabular-nums">{v}</span>
            </div>
          );
        })}
      </div>
      <Button
        onClick={() =>
          edit((c) => {
            const target = usingFs
              ? (c.features[fsIndex]!.config.weights as Record<string, number>[])
              : c.reels.weights;
            const src = { ...target[r]! };
            for (let i = 0; i < target.length; i++) if (i !== r) target[i] = { ...src };
          })
        }
      >
        Copy reel {r + 1} to all reels
      </Button>
      <IssueLines issues={issues} />

      <SectionLabel>Volatility starting point</SectionLabel>
      <div className="grid grid-cols-3 gap-1.5">
        {(["low", "medium", "high"] as const).map((v) => (
          <Button key={v} small onClick={() => edit((c) => applyVolatility(c, v))}>
            {v[0]!.toUpperCase() + v.slice(1)}
          </Button>
        ))}
      </div>
      <p className="text-xs text-dim">
        Shifts weight between low symbols and high symbols, wilds and scatters. Run the estimate
        after.
      </p>

      <QuickEstimate disabled={!valid} />
      {!valid && <Hint tone="warn">Fix the problems in other panels to run the estimate.</Hint>}
    </>
  );
}

function QuickEstimate({ disabled }: { disabled: boolean }) {
  const [est, setEst] = useState<{
    rtp: number;
    base: number;
    hit: number;
    fs: number;
    n: number;
  } | null>(null);
  const [running, setRunning] = useState(false);
  const run = async () => {
    const a = analyse(useGame.getState().draft);
    if (!a.ok || !a.config) return;
    setRunning(true);
    const game = compileGame(a.config);
    const features = buildFeatures(game);
    const n = 20_000;
    let won = 0;
    let base = 0;
    let hits = 0;
    let fs = 0;
    const seed = Date.now() >>> 0;
    for (let i = 0; i < n; i++) {
      const r = playRound(game, { totalBet: 1, seed: spinSeed(seed, i), features });
      won += r.totalWin;
      base += r.base.totalWin;
      if (r.totalWin > 0) hits++;
      if (r.feature) fs++;
      if (i % 2000 === 1999) await new Promise((res) => setTimeout(res, 0));
    }
    setEst({
      rtp: (won / n) * 100,
      base: (base / n) * 100,
      hit: n / Math.max(1, hits),
      fs: fs ? n / fs : Infinity,
      n,
    });
    setRunning(false);
  };
  return (
    <Card>
      <SectionLabel>Quick estimate</SectionLabel>
      {est ? (
        <>
          <Stat label="Return to player" value={`${est.rtp.toFixed(1)}%`} accent />
          <Stat label="…from base game" value={`${est.base.toFixed(1)}%`} />
          <Stat label="A win every" value={`${est.hit.toFixed(1)} spins`} />
          <Stat
            label="Feature every"
            value={Number.isFinite(est.fs) ? `${Math.round(est.fs)} spins` : "never in this run"}
          />
          <p className="mt-1 text-xs text-dim">
            {est.n.toLocaleString()} rounds · demo maths, an estimate, not certified.
          </p>
        </>
      ) : (
        <p className="text-sm text-dim">Plays 20,000 rounds in your browser, features included.</p>
      )}
      <Button
        className="mt-2 w-full"
        onClick={() => void run()}
        disabled={disabled || running}
        testId="run-estimate"
      >
        {running ? "Running…" : est ? "Run again" : "Run quick estimate"}
      </Button>
    </Card>
  );
}
