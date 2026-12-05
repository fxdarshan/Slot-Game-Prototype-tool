import { useState, type ReactNode } from "react";
import { waysCount } from "@sgpt/schema";
import { runSpin, spinSeed } from "@sgpt/engine";
import { Button, Card, Hint, SectionLabel, Segmented, Slider, Stat } from "../components/ui";
import { SymbolIcon } from "../components/SymbolIcon";
import { fmtMoney, useGame } from "../store/gameStore";

/**
 * Setup panels. Phase 1 shows the current game read-only (editing arrives in Phase 2),
 * except timings and look, which can be tried live because they're what Phase 1 reviews.
 */
export function PanelBody({ section }: { section: string }) {
  switch (section) {
    case "basics":
      return <Basics />;
    case "grid":
      return <GridPanel />;
    case "symbols":
      return <Symbols />;
    case "paytable":
      return <Paytable />;
    case "maths":
      return <Maths />;
    case "spin":
      return <SpinPanel />;
    case "look":
      return <LookPanel />;
    case "features":
      return (
        <Later what="Free spins is the first feature module (Phase 2). Wilds, multipliers, Hold & Win, pick and wheel bonuses follow in Phase 3." />
      );
    case "assets":
      return <Assets />;
    default:
      return null;
  }
}

function ReadOnlyNote() {
  return <p className="text-xs text-dim">Read-only for now: editing arrives in Phase 2.</p>;
}

function Later({ what }: { what: string }) {
  return <Hint>{what}</Hint>;
}

function Basics() {
  const c = useGame((s) => s.config);
  const basis = {
    lineBet: "Line bet (total ÷ lines)",
    totalBet: "Total bet",
    virtualLineBet: `Virtual line bet (total ÷ ${c.bet.virtualLines})`,
  }[c.bet.payBasis];
  return (
    <>
      <Card>
        <Stat label="Game" value={c.meta.name} />
        <Stat label="Orientation" value={c.meta.orientation} />
        <Stat label="Pays are multiples of" value={basis} />
        <Stat
          label="Max win"
          value={c.bet.maxWinX ? `${c.bet.maxWinX.toLocaleString()}× bet` : "No cap"}
        />
      </Card>
      <div>
        <SectionLabel>Bet levels</SectionLabel>
        <div className="flex flex-wrap gap-1.5">
          {c.bet.levels.map((l, i) => (
            <span
              key={l}
              className={`rounded-full px-2.5 py-1 text-sm ${i === c.bet.defaultLevel ? "bg-accent text-accent-ink" : "bg-surface-3 text-muted"}`}
            >
              {fmtMoney(l)}
            </span>
          ))}
        </div>
      </div>
      <ReadOnlyNote />
    </>
  );
}

const LINE_COLOURS = [
  "#3dd6f5",
  "#f472b6",
  "#34d399",
  "#facc15",
  "#a78bfa",
  "#fb923c",
  "#60a5fa",
  "#f87171",
  "#4ade80",
  "#e879f9",
];

function GridPanel() {
  const game = useGame((s) => s.game);
  const c = game.config;
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Big label="Reels" value={game.reels} />
        <Big label="Rows" value={game.rows} />
      </div>
      <Card>
        <Stat label="Pay system" value={c.paySystem.type === "lines" ? "Lines" : "Ways"} />
        {c.paySystem.type === "lines" ? (
          <>
            <Stat label="Lines" value={game.lines.length} />
            <Stat label="Pay both ways" value={c.paySystem.bothWays ? "On" : "Off"} />
          </>
        ) : (
          <Stat label="Ways" value={waysCount(game)} />
        )}
      </Card>
      {game.lines.length > 0 && (
        <div>
          <SectionLabel>Paylines</SectionLabel>
          <div className="grid grid-cols-4 gap-1.5">
            {game.lines.map((line, i) => (
              <div
                key={i}
                className="rounded-[4px] border border-border bg-surface-2 p-1"
                title={`Line ${i + 1}`}
              >
                <svg viewBox={`0 0 ${game.reels * 10} ${game.rows * 10}`} className="block w-full">
                  {Array.from({ length: game.reels * game.rows }, (_, k) => (
                    <rect
                      key={k}
                      x={(k % game.reels) * 10 + 1}
                      y={Math.floor(k / game.reels) * 10 + 1}
                      width="8"
                      height="8"
                      rx="1.5"
                      fill="#232d42"
                    />
                  ))}
                  <polyline
                    points={Array.from(
                      line,
                      (row, reel) => `${reel * 10 + 5},${row * 10 + 5}`,
                    ).join(" ")}
                    fill="none"
                    stroke={LINE_COLOURS[i % LINE_COLOURS.length]}
                    strokeWidth="2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </svg>
                <div className="text-center text-[10px] text-dim">{i + 1}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      <ReadOnlyNote />
    </>
  );
}

function Big({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-md border border-border bg-surface-2 p-3 text-center">
      <div className="text-xs uppercase tracking-[0.06em] text-muted">{label}</div>
      <div className="text-2xl font-semibold">{value}</div>
    </div>
  );
}

function Symbols() {
  const symbols = useGame((s) => s.config.symbols);
  const look = useGame((s) => s.look);
  return (
    <>
      <div className="flex flex-col gap-1.5">
        {symbols.map((d) => (
          <div
            key={d.id}
            className="flex items-center gap-3 rounded-md border border-border bg-surface-2 px-2.5 py-1.5"
          >
            <SymbolIcon def={d} look={look} size={36} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{d.name}</div>
              <div className="text-xs text-muted">
                {d.kind === "regular" ? `${d.tier} pay` : d.kind}
                {d.kind === "wild" ? " · stands in for all regular symbols" : ""}
                {d.kind === "scatter" ? " · pays anywhere" : ""}
              </div>
            </div>
            <span className="text-xs text-dim">{d.id}</span>
          </div>
        ))}
      </div>
      <ReadOnlyNote />
    </>
  );
}

function Paytable() {
  const c = useGame((s) => s.config);
  const look = useGame((s) => s.look);
  const bet = useGame((s) => s.config.bet.levels[s.betIndex]!);
  const byId = new Map(c.symbols.map((d) => [d.id, d]));
  const counts = Array.from(
    new Set(c.paytable.flatMap((e) => Object.keys(e.pays).map(Number))),
  ).sort((a, b) => a - b);
  const basis =
    c.bet.payBasis === "lineBet"
      ? "line bet"
      : c.bet.payBasis === "totalBet"
        ? "total bet"
        : "virtual line bet";
  return (
    <>
      <p className="text-sm text-muted">
        Multiples of the {basis}. Scatters multiply the total bet.
      </p>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th className="pb-1 text-left font-medium">Symbol</th>
            {counts.map((n) => (
              <th key={n} className="pb-1 text-right font-medium">
                ×{n}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...c.paytable].reverse().map((e) => {
            const d = byId.get(e.symbolId);
            return (
              <tr key={e.symbolId} className="border-t border-border">
                <td className="py-1">{d && <SymbolIcon def={d} look={look} size={28} />}</td>
                {counts.map((n) => (
                  <td key={n} className="py-1 text-right tabular-nums">
                    {e.pays[String(n)] ?? "–"}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-xs text-dim">At a {fmtMoney(bet)} bet.</p>
      <ReadOnlyNote />
    </>
  );
}

function Maths() {
  const game = useGame((s) => s.game);
  const look = useGame((s) => s.look);
  const [est, setEst] = useState<{ rtp: number; hit: number; n: number } | null>(null);
  const run = () => {
    const n = 20_000;
    let won = 0;
    let hits = 0;
    const seed = Date.now() >>> 0;
    for (let i = 0; i < n; i++) {
      const r = runSpin(game, { totalBet: 1, seed: spinSeed(seed, i) });
      won += r.totalWin;
      if (r.totalWin > 0) hits++;
    }
    setEst({ rtp: (won / n) * 100, hit: n / hits, n });
  };
  return (
    <>
      <p className="text-sm text-muted">
        How often each symbol appears on each reel (relative weights).
      </p>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th className="pb-1 text-left font-medium">Symbol</th>
            {game.reelTables.map((_, i) => (
              <th key={i} className="pb-1 text-right font-medium">
                R{i + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {game.symbols.map((d) => (
            <tr key={d.id} className="border-t border-border">
              <td className="py-0.5">
                <SymbolIcon def={d} look={look} size={24} />
              </td>
              {game.config.reels.weights.map((w, i) => (
                <td
                  key={i}
                  className={`py-0.5 text-right tabular-nums ${w[d.id] ? "" : "text-dim"}`}
                >
                  {w[d.id] ?? 0}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <Card>
        <SectionLabel>Quick estimate</SectionLabel>
        {est ? (
          <>
            <Stat label="Return to player" value={`${est.rtp.toFixed(1)}%`} accent />
            <Stat label="A win every" value={`${est.hit.toFixed(1)} spins`} />
            <p className="mt-1 text-xs text-dim">
              {est.n.toLocaleString()} spins · demo maths, an estimate, not certified.
            </p>
          </>
        ) : (
          <p className="text-sm text-dim">Runs 20,000 spins in your browser.</p>
        )}
        <Button className="mt-2 w-full" onClick={run}>
          {est ? "Run again" : "Run quick estimate"}
        </Button>
      </Card>
      <ReadOnlyNote />
    </>
  );
}

function SpinPanel() {
  const t = useGame((s) => s.timing);
  const { setTiming, resetTiming } = useGame.getState();
  return (
    <>
      <Hint>
        Try timings live on the stage. Changes apply from the next spin; saving them arrives in
        Phase 2.
      </Hint>
      <SectionLabel>Reels</SectionLabel>
      <Slider
        label="Spin time before first stop"
        value={t.spinDurationMs}
        min={0}
        max={3000}
        step={50}
        unit=" ms"
        onChange={(v) => setTiming({ spinDurationMs: v })}
      />
      <Slider
        label="Stop stagger between reels"
        value={t.reelStopStaggerMs}
        min={0}
        max={800}
        step={10}
        unit=" ms"
        onChange={(v) => setTiming({ reelStopStaggerMs: v })}
      />
      <Slider
        label="Spin speed"
        value={t.spinSpeed}
        min={4}
        max={60}
        step={1}
        unit=" sym/s"
        onChange={(v) => setTiming({ spinSpeed: v })}
      />
      <Slider
        label="Stop bounce"
        value={t.stopBounce}
        min={0}
        max={1}
        step={0.05}
        unit=""
        onChange={(v) => setTiming({ stopBounce: v })}
      />
      <Slider
        label="Wind-up before spinning"
        value={t.windUpMs}
        min={0}
        max={500}
        step={10}
        unit=" ms"
        onChange={(v) => setTiming({ windUpMs: v })}
      />
      <SectionLabel>Wins</SectionLabel>
      <Slider
        label="Show all wins"
        value={t.winShowAllMs}
        min={300}
        max={5000}
        step={50}
        unit=" ms"
        onChange={(v) => setTiming({ winShowAllMs: v })}
      />
      <Slider
        label="Count-up"
        value={t.countUpMs}
        min={0}
        max={5000}
        step={50}
        unit=" ms"
        onChange={(v) => setTiming({ countUpMs: v })}
      />
      <Slider
        label="Each win while cycling"
        value={t.winCycleMs}
        min={300}
        max={4000}
        step={50}
        unit=" ms"
        onChange={(v) => setTiming({ winCycleMs: v })}
      />
      <Button onClick={resetTiming}>Reset to template timings</Button>
      <p className="text-xs text-dim">Spin type is Normal. Tumbling arrives in Phase 2.</p>
    </>
  );
}

function LookPanel() {
  const look = useGame((s) => s.look);
  return (
    <>
      <SectionLabel>Placeholder look</SectionLabel>
      <Segmented
        label="Placeholder look"
        value={look}
        onChange={useGame.getState().setLook}
        options={[
          { value: "greybox", label: "Greybox" },
          { value: "colour", label: "Colour-coded" },
        ]}
      />
      <Hint>
        Layout zones (background, frame, logo) are shown as labelled placeholders. Dragging them and
        win-tier celebrations arrive in Phase 2.
      </Hint>
    </>
  );
}

function Assets() {
  const symbols = useGame((s) => s.config.symbols);
  return (
    <>
      <Hint>
        Dropping in real art arrives in Phase 2. This is a preview of the asset list the tool will
        generate.
      </Hint>
      <div className="flex flex-col gap-1 text-sm">
        {symbols.map((d) => (
          <div key={d.id} className="flex justify-between border-b border-border py-1">
            <span>sym.{d.id}</span>
            <span className="text-xs text-muted">
              idle · land · win{d.kind === "scatter" ? " · anticipation" : ""}
            </span>
          </div>
        ))}
        <div className="flex justify-between border-b border-border py-1">
          <span>bg.base</span>
          <span className="text-xs text-muted">1920×1080</span>
        </div>
        <div className="flex justify-between border-b border-border py-1">
          <span>ui.frame · ui.logo</span>
          <span className="text-xs text-muted">static</span>
        </div>
      </div>
    </>
  );
}
