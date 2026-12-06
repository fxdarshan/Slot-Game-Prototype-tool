import { useState } from "react";
import {
  averageWays,
  compileGame,
  DEFAULT_LAYOUT,
  rowsOf,
  spinStyleOf,
  waysCount,
} from "@sgpt/schema";
import {
  Button,
  Card,
  Field,
  Hint,
  IssueLines,
  NumberInput,
  SectionLabel,
  Segmented,
  Select,
  Slider,
  Stepper,
  TextInput,
  Toggle,
  useIssues,
} from "../components/ui";
import { fmtMoney, useGame } from "../store/gameStore";
import { generateLines, resizeGrid, switchPaySystem } from "../lib/edit";
import { SymbolsPanel, PaytablePanel } from "./SymbolsPaytable";
import { MathsPanel } from "./MathsPanel";
import { FeaturesPanel } from "./FeaturesPanel";
import { AssetsPanel } from "./AssetsPanel";

/** Setup panels (implementation_plan.md Phase 2 WP2–WP8). Every change applies to the stage live. */
export function PanelBody({ section }: { section: string }) {
  switch (section) {
    case "basics":
      return <BasicsPanel />;
    case "grid":
      return <GridPanel />;
    case "symbols":
      return <SymbolsPanel />;
    case "paytable":
      return <PaytablePanel />;
    case "maths":
      return <MathsPanel />;
    case "spin":
      return <SpinPanel />;
    case "features":
      return <FeaturesPanel />;
    case "look":
      return <LookPanel />;
    case "assets":
      return <AssetsPanel />;
    default:
      return null;
  }
}

// ---------- Basics ----------

function BasicsPanel() {
  const d = useGame((s) => s.draft);
  const edit = useGame((s) => s.edit);
  const [newBet, setNewBet] = useState<number | undefined>(undefined);
  return (
    <>
      <Field label="Game name" htmlFor="game-name" issues={useIssues(["meta", "name"])}>
        <TextInput
          id="game-name"
          testId="game-name"
          value={d.meta.name}
          maxLength={60}
          onChange={(v) => edit((c) => (c.meta.name = v))}
        />
      </Field>
      <Field
        label="Orientation"
        hint="Which screens the game is designed for. Preview either in the Look panel."
      >
        <Segmented
          label="Orientation"
          value={d.meta.orientation}
          onChange={(v) => edit((c) => (c.meta.orientation = v))}
          options={[
            { value: "landscape", label: "Landscape" },
            { value: "portrait", label: "Portrait" },
            { value: "both", label: "Both" },
          ]}
        />
      </Field>
      <Field
        label="Bet levels"
        issues={useIssues(["bet", "levels"])}
        hint="Click a level to make it the default; × removes it."
      >
        <div className="flex flex-wrap gap-1.5">
          {d.bet.levels.map((l, i) => (
            <span
              key={`${l}-${i}`}
              className={`flex items-center overflow-hidden rounded-full text-sm ${i === d.bet.defaultLevel ? "bg-accent text-accent-ink" : "bg-surface-3 text-muted"}`}
            >
              <button
                className="py-1 pl-2.5 pr-1.5"
                title="Make default"
                onClick={() => edit((c) => (c.bet.defaultLevel = i))}
              >
                {fmtMoney(l)}
              </button>
              <button
                aria-label={`Remove bet ${l}`}
                className="py-1 pl-0.5 pr-2 opacity-70 hover:opacity-100 disabled:hidden"
                disabled={d.bet.levels.length <= 1}
                onClick={() =>
                  edit((c) => {
                    c.bet.levels.splice(i, 1);
                    c.bet.defaultLevel = Math.min(c.bet.defaultLevel, c.bet.levels.length - 1);
                  })
                }
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <NumberInput
            value={newBet}
            onChange={setNewBet}
            min={0.01}
            max={100000}
            allowEmpty
            placeholder="Add a bet, e.g. 20"
            label="New bet level"
          />
          <Button
            disabled={!newBet}
            onClick={() => {
              if (!newBet) return;
              edit((c) => {
                if (!c.bet.levels.includes(newBet))
                  c.bet.levels = [...c.bet.levels, newBet].sort((a, b) => a - b);
              });
              setNewBet(undefined);
            }}
          >
            Add
          </Button>
        </div>
      </Field>
      <Field label="Paytable values are multiples of" issues={useIssues(["bet", "payBasis"])}>
        <Select
          label="Pay basis"
          value={d.bet.payBasis}
          onChange={(v) => edit((c) => (c.bet.payBasis = v))}
          options={[
            { value: "lineBet", label: "Line bet (total bet ÷ lines)" },
            { value: "totalBet", label: "Total bet" },
            { value: "virtualLineBet", label: "Virtual line bet (total ÷ N)" },
          ]}
        />
      </Field>
      {d.bet.payBasis === "virtualLineBet" && (
        <Field label="Virtual lines (N)" hint="Ways games often divide the bet by 20 or 25.">
          <NumberInput
            value={d.bet.virtualLines}
            min={1}
            max={100000}
            onChange={(v) => v && edit((c) => (c.bet.virtualLines = Math.round(v)))}
          />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Max win (× bet)" hint="0 = no cap">
          <NumberInput
            value={d.bet.maxWinX}
            min={0}
            max={1000000}
            onChange={(v) => edit((c) => (c.bet.maxWinX = v ?? 0))}
          />
        </Field>
        <Field label="Multipliers" hint="How two multipliers combine">
          <Segmented
            label="Multiplier rule"
            value={d.bet.multiplierMode}
            onChange={(v) => edit((c) => (c.bet.multiplierMode = v))}
            options={[
              { value: "add", label: "Add" },
              { value: "multiply", label: "Multiply" },
            ]}
          />
        </Field>
      </div>
    </>
  );
}

// ---------- Grid ----------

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
  const d = useGame((s) => s.draft);
  const edit = useGame((s) => s.edit);
  const counts = rowsOf(d);
  const irregular = !!d.grid.rowsPerReel;
  const [sel, setSel] = useState(0);
  const lines = d.paySystem.type === "lines" ? d.paySystem.lines : [];
  const line = lines[Math.min(sel, lines.length - 1)];
  const gridIssues = useIssues(["grid"]);
  const lineIssues = useIssues(["paySystem"]);

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Reels">
          <Stepper
            label="reels"
            testId="reels-stepper"
            value={d.grid.reels}
            min={3}
            max={8}
            onChange={(v) => edit((c) => resizeGrid(c, v, c.grid.rows, c.grid.rowsPerReel))}
          />
        </Field>
        <Field label={irregular ? "Tallest reel" : "Rows"}>
          <Stepper
            label="rows"
            testId="rows-stepper"
            value={d.grid.rows}
            min={2}
            max={8}
            onChange={(v) => edit((c) => resizeGrid(c, c.grid.reels, v, c.grid.rowsPerReel))}
          />
        </Field>
      </div>
      {(d.paySystem.type === "lines" || d.paySystem.type === "ways") && (
        <Toggle
          label="Different rows per reel"
          hint="For shapes like 3-4-5-4-3"
          checked={irregular}
          onChange={(on) =>
            edit((c) => {
              if (on) {
                const r = c.grid.rows;
                const n = c.grid.reels;
                const mid = (n - 1) / 2;
                resizeGrid(
                  c,
                  n,
                  r,
                  Array.from({ length: n }, (_, i) =>
                    Math.max(1, r - Math.round(Math.abs(i - mid))),
                  ),
                );
              } else {
                resizeGrid(c, c.grid.reels, c.grid.rows);
              }
            })
          }
        />
      )}
      {irregular && (
        <div className="flex gap-1.5">
          {counts.map((n, r) => (
            <div key={r} className="flex-1 text-center">
              <div className="text-[10px] text-dim">R{r + 1}</div>
              <NumberInput
                label={`Rows on reel ${r + 1}`}
                className="px-1 text-center"
                value={n}
                min={1}
                max={d.grid.rows}
                onChange={(v) =>
                  v &&
                  edit((c) => {
                    const per = rowsOf(c);
                    per[r] = v;
                    resizeGrid(c, c.grid.reels, c.grid.rows, per);
                  })
                }
              />
            </div>
          ))}
        </div>
      )}
      <IssueLines issues={gridIssues} />

      <Field label="Pay system">
        <Segmented
          label="Pay system"
          value={d.paySystem.type}
          onChange={(v) => edit((c) => switchPaySystem(c, v))}
          options={[
            { value: "lines", label: "Lines" },
            { value: "ways", label: "Ways" },
            { value: "cluster", label: "Cluster" },
            { value: "megaways", label: "Mega", title: "MegaWays: reel heights change every spin" },
          ]}
        />
      </Field>
      {d.paySystem.type === "cluster" && (
        <Card>
          <div className="text-sm text-muted">
            <b className="text-text">Cluster pays</b> — groups of the same symbol touching up, down,
            left or right pay by size. Wilds join any group. Set the size bands in the Paytable.
          </div>
        </Card>
      )}
      {d.paySystem.type === "megaways" && <MegaWaysSettings />}
      {d.paySystem.type === "ways" ? (
        <Card>
          <div className="text-sm text-muted">
            <b className="text-text">{waysCount({ rowsOf: counts }).toLocaleString()} ways</b> —
            matching symbols on adjacent reels, from the left, pay in any row.
          </div>
        </Card>
      ) : d.paySystem.type !== "lines" ? null : (
        <>
          <Toggle
            label="Pay both ways"
            checked={d.paySystem.type === "lines" && d.paySystem.bothWays}
            onChange={(v) =>
              edit((c) => c.paySystem.type === "lines" && (c.paySystem.bothWays = v))
            }
          />
          <SectionLabel
            right={
              <span className="flex gap-1">
                <Button
                  small
                  onClick={() =>
                    edit(
                      (c) =>
                        c.paySystem.type === "lines" &&
                        c.paySystem.lines.push(
                          Array(c.grid.reels).fill(Math.floor((c.grid.rows - 1) / 2)),
                        ),
                    )
                  }
                >
                  + Line
                </Button>
                <Button
                  small
                  title="Replace with a standard set"
                  onClick={() =>
                    edit(
                      (c) =>
                        c.paySystem.type === "lines" &&
                        (c.paySystem.lines = generateLines(rowsOf(c), c.paySystem.lines.length)),
                    )
                  }
                >
                  Reset
                </Button>
              </span>
            }
          >
            Paylines · {lines.length}
          </SectionLabel>
          <div className="grid grid-cols-5 gap-1.5">
            {lines.map((l, i) => (
              <button
                key={i}
                title={`Line ${i + 1}`}
                onClick={() => setSel(i)}
                className={`rounded-[4px] border bg-surface-2 p-1 ${i === sel ? "border-accent" : "border-border"} ${lineIssues.some((x) => x.path[2] === i) ? "ring-1 ring-danger" : ""}`}
              >
                <LineDiagram
                  line={l}
                  counts={counts}
                  rows={d.grid.rows}
                  colour={LINE_COLOURS[i % LINE_COLOURS.length]!}
                />
                <div className="text-center text-[10px] text-dim">{i + 1}</div>
              </button>
            ))}
          </div>
          {line && (
            <Card>
              <SectionLabel
                right={
                  <Button
                    small
                    danger
                    disabled={lines.length <= 1}
                    onClick={() =>
                      edit((c) => c.paySystem.type === "lines" && c.paySystem.lines.splice(sel, 1))
                    }
                  >
                    Delete
                  </Button>
                }
              >
                Edit line {sel + 1} · click a cell on each reel
              </SectionLabel>
              <div
                className="grid gap-1"
                style={{ gridTemplateColumns: `repeat(${d.grid.reels}, minmax(0, 1fr))` }}
              >
                {counts.map((n, r) => (
                  <div key={r} className="flex flex-col justify-center gap-1">
                    {Array.from({ length: n }, (_, row) => (
                      <button
                        key={row}
                        aria-label={`Reel ${r + 1}, row ${row + 1}`}
                        onClick={() =>
                          edit(
                            (c) =>
                              c.paySystem.type === "lines" && (c.paySystem.lines[sel]![r] = row),
                          )
                        }
                        className={`aspect-square rounded-[4px] ${line[r] === row ? "bg-accent" : "bg-surface-3 hover:bg-accent/40"}`}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </Card>
          )}
          <IssueLines issues={lineIssues} />
        </>
      )}
    </>
  );
}

function LineDiagram({
  line,
  counts,
  rows,
  colour,
}: {
  line: number[];
  counts: number[];
  rows: number;
  colour: string;
}) {
  const reels = counts.length;
  const top = (r: number) => ((rows - counts[r]!) / 2) * 10;
  return (
    <svg viewBox={`0 0 ${reels * 10} ${rows * 10}`} className="block w-full">
      {counts.map((n, r) =>
        Array.from({ length: n }, (_, row) => (
          <rect
            key={`${r}-${row}`}
            x={r * 10 + 1}
            y={top(r) + row * 10 + 1}
            width="8"
            height="8"
            rx="1.5"
            fill="#232d42"
          />
        )),
      )}
      <polyline
        points={line.map((row, reel) => `${reel * 10 + 5},${top(reel) + row * 10 + 5}`).join(" ")}
        fill="none"
        stroke={colour}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

// ---------- Spin ----------

function SpinPanel() {
  const d = useGame((s) => s.draft);
  const edit = useGame((s) => s.edit);
  const t = d.presentation.timing;
  const set = (k: keyof typeof t) => (v: number) =>
    edit((c) => (c.presentation.timing[k] = v), `timing.${k}`);
  const [ladder, setLadder] = useState(d.spin.tumble.multiplierLadder.join(", "));
  const tumbleIssues = useIssues(["spin", "tumble"]);
  const style = spinStyleOf(d.spin);
  return (
    <>
      <Field label="Spin type">
        <Segmented
          label="Spin type"
          value={d.spin.mode}
          onChange={(v) => edit((c) => (c.spin.mode = v))}
          options={[
            { value: "normal", label: "Normal" },
            { value: "tumble", label: "Tumble" },
          ]}
        />
      </Field>
      {d.spin.mode === "tumble" && (
        <Card className="flex flex-col gap-3">
          <Field label="Most tumbles per spin">
            <NumberInput
              value={d.spin.tumble.maxCascades}
              min={1}
              max={50}
              onChange={(v) => v && edit((c) => (c.spin.tumble.maxCascades = Math.round(v)))}
            />
          </Field>
          <Field
            label="Multiplier per tumble"
            hint="e.g. 1, 2, 3, 5 — the last value repeats. Leave empty for none."
            issues={tumbleIssues}
          >
            <input
              className="w-full rounded-sm border border-border bg-surface-2 px-2.5 py-2 text-[15px] outline-none focus:border-accent"
              value={ladder}
              aria-label="Multiplier ladder"
              onChange={(e) => setLadder(e.target.value)}
              onBlur={() =>
                edit((c) => {
                  c.spin.tumble.multiplierLadder = ladder
                    .split(/[,\s]+/)
                    .map(Number)
                    .filter((n) => Number.isFinite(n) && n >= 1)
                    .slice(0, 20);
                })
              }
            />
          </Field>
          <Slider
            label="Show each tumble's wins"
            value={t.tumbleWinMs}
            min={0}
            max={2000}
            step={20}
            unit=" ms"
            onChange={set("tumbleWinMs")}
          />
          <Slider
            label="Pop winners"
            value={t.tumbleRemoveMs}
            min={0}
            max={1500}
            step={20}
            unit=" ms"
            onChange={set("tumbleRemoveMs")}
          />
          <Slider
            label="Drop new symbols"
            value={t.tumbleDropMs}
            min={0}
            max={1500}
            step={20}
            unit=" ms"
            onChange={set("tumbleDropMs")}
          />
        </Card>
      )}
      <Field label="Stop order">
        <Segmented
          label="Stop order"
          value={d.spin.stopOrder}
          onChange={(v) => edit((c) => (c.spin.stopOrder = v))}
          options={[
            { value: "ltr", label: "Left → right" },
            { value: "together", label: "Together" },
            { value: "random", label: "Random" },
          ]}
        />
      </Field>
      <Toggle
        label="Anticipation"
        hint="Slow the last reels when a feature is one symbol away"
        checked={d.spin.anticipation}
        onChange={(v) => edit((c) => (c.spin.anticipation = v))}
      />
      <Field
        label="New spin style"
        hint={
          style === "drop"
            ? "All symbols fall off the screen, the reels stay empty for a moment, then the new symbols fall in from the top — the tumble-game look."
            : "Classic spinning reel strips that stop one by one."
        }
      >
        <Segmented
          label="New spin style"
          value={d.spin.style}
          onChange={(v) => edit((c) => (c.spin.style = v))}
          options={[
            { value: "auto", label: `Auto (${d.spin.mode === "tumble" ? "drop" : "reels"})` },
            { value: "reels", label: "Spin reels" },
            { value: "drop", label: "Drop" },
          ]}
        />
      </Field>
      <SectionLabel>{style === "drop" ? "Drop timing" : "Reel timing"}</SectionLabel>
      <Slider
        label={style === "drop" ? "Delay between reels" : "Stop stagger between reels"}
        value={t.reelStopStaggerMs}
        min={0}
        max={800}
        step={10}
        unit=" ms"
        onChange={set("reelStopStaggerMs")}
      />
      {style === "drop" ? (
        <>
          <Slider
            label="Old symbols fall off"
            value={t.dropOutMs}
            min={50}
            max={1500}
            step={10}
            unit=" ms"
            onChange={set("dropOutMs")}
          />
          <Slider
            label="Empty screen"
            value={t.dropBlankMs}
            min={0}
            max={500}
            step={5}
            unit=" ms"
            onChange={set("dropBlankMs")}
          />
          <Slider
            label="New symbols fall in"
            value={t.dropInMs}
            min={50}
            max={1500}
            step={10}
            unit=" ms"
            onChange={set("dropInMs")}
          />
          <Slider
            label="Delay between rows"
            value={t.dropRowStaggerMs}
            min={0}
            max={200}
            step={5}
            unit=" ms"
            onChange={set("dropRowStaggerMs")}
          />
        </>
      ) : (
        <>
          <Slider
            label="Spin time before first stop"
            value={t.spinDurationMs}
            min={0}
            max={3000}
            step={50}
            unit=" ms"
            onChange={set("spinDurationMs")}
          />
          <Slider
            label="Spin speed"
            value={t.spinSpeed}
            min={4}
            max={60}
            step={1}
            unit=" sym/s"
            onChange={set("spinSpeed")}
          />
          <Slider
            label="Stop bounce"
            value={t.stopBounce}
            min={0}
            max={1}
            step={0.05}
            unit=""
            onChange={set("stopBounce")}
          />
          <Slider
            label="Wind-up before spinning"
            value={t.windUpMs}
            min={0}
            max={500}
            step={10}
            unit=" ms"
            onChange={set("windUpMs")}
          />
        </>
      )}
      {d.spin.anticipation && (
        <Slider
          label="Anticipation per reel"
          value={t.anticipationMs}
          min={0}
          max={4000}
          step={50}
          unit=" ms"
          onChange={set("anticipationMs")}
        />
      )}
      <SectionLabel>Win timing</SectionLabel>
      <Slider
        label="Show all wins"
        value={t.winShowAllMs}
        min={300}
        max={5000}
        step={50}
        unit=" ms"
        onChange={set("winShowAllMs")}
      />
      <Slider
        label="Count-up"
        value={t.countUpMs}
        min={0}
        max={5000}
        step={50}
        unit=" ms"
        onChange={set("countUpMs")}
      />
      <Slider
        label="Each win while cycling"
        value={t.winCycleMs}
        min={300}
        max={4000}
        step={50}
        unit=" ms"
        onChange={set("winCycleMs")}
      />
      <SectionLabel>Feature screens</SectionLabel>
      <Slider
        label="Intro screen"
        value={t.featureIntroMs}
        min={0}
        max={8000}
        step={100}
        unit=" ms"
        onChange={set("featureIntroMs")}
      />
      <Slider
        label="Outro screen"
        value={t.featureOutroMs}
        min={0}
        max={8000}
        step={100}
        unit=" ms"
        onChange={set("featureOutroMs")}
      />
    </>
  );
}

// ---------- Look ----------

function LookPanel() {
  const d = useGame((s) => s.draft);
  const edit = useGame((s) => s.edit);
  const orientation = useGame((s) => s.orientation);
  const layoutEditing = useGame((s) => s.layoutEditing);
  const { setOrientation, setLayoutEditing } = useGame.getState();
  const h = d.presentation.highlight;
  const tiers = d.presentation.winTiers;
  return (
    <>
      <Field label="Placeholder look">
        <Segmented
          label="Placeholder look"
          value={d.presentation.look}
          onChange={(v) => edit((c) => (c.presentation.look = v))}
          options={[
            { value: "greybox", label: "Greybox" },
            { value: "colour", label: "Colour-coded" },
          ]}
        />
      </Field>
      <SectionLabel>Win highlight</SectionLabel>
      <div className="flex flex-col gap-2.5">
        <Toggle
          label="Draw win lines"
          checked={h.lines}
          onChange={(v) => edit((c) => (c.presentation.highlight.lines = v))}
        />
        <Toggle
          label="Frame winning symbols"
          checked={h.frames}
          onChange={(v) => edit((c) => (c.presentation.highlight.frames = v))}
        />
        <Toggle
          label="Dim the rest"
          checked={h.dim}
          onChange={(v) => edit((c) => (c.presentation.highlight.dim = v))}
        />
        <Toggle
          label="Cycle through wins"
          checked={h.cycle}
          onChange={(v) => edit((c) => (c.presentation.highlight.cycle = v))}
        />
      </div>
      <SectionLabel>Win tiers</SectionLabel>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th className="pb-1 text-left font-medium">Tier</th>
            <th className="pb-1 text-left font-medium">From (× bet)</th>
            <th className="pb-1 text-left font-medium">Length (ms)</th>
          </tr>
        </thead>
        <tbody>
          {(["big", "mega", "epic"] as const).map((k) => (
            <tr key={k}>
              <td className="py-1 pr-2 capitalize">{k}</td>
              <td className="py-1 pr-2">
                <NumberInput
                  label={`${k} threshold`}
                  value={tiers[k].x}
                  min={1}
                  max={100000}
                  onChange={(v) => v && edit((c) => (c.presentation.winTiers[k].x = v))}
                />
              </td>
              <td className="py-1">
                <NumberInput
                  label={`${k} length`}
                  value={tiers[k].ms}
                  min={0}
                  max={20000}
                  step={100}
                  onChange={(v) => edit((c) => (c.presentation.winTiers[k].ms = v ?? 0))}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <IssueLines issues={useIssues(["presentation", "winTiers"])} />
      <SectionLabel>Layout</SectionLabel>
      <Segmented
        label="Preview orientation"
        value={orientation}
        onChange={setOrientation}
        options={[
          { value: "landscape", label: "Landscape 16:9" },
          { value: "portrait", label: "Portrait 9:16" },
        ]}
      />
      <Toggle
        label="Edit layout zones on the stage"
        hint="Drag the reel and logo zones; drag the corner to resize"
        checked={layoutEditing}
        onChange={setLayoutEditing}
      />
      {layoutEditing && (
        <Hint>
          Drag a zone to move it; drag its corner square to resize. Each orientation has its own
          layout.
        </Hint>
      )}
      <Button
        onClick={() =>
          edit(
            (c) =>
              (c.presentation.layout[orientation] = structuredClone(DEFAULT_LAYOUT[orientation])),
          )
        }
      >
        Reset {orientation} layout
      </Button>
    </>
  );
}

/** MegaWays: smallest reel height and each reel's height odds (P3-WP1-T3). */
function MegaWaysSettings() {
  const d = useGame((s) => s.draft);
  const edit = useGame((s) => s.edit);
  const issues = useIssues(["paySystem"]);
  if (d.paySystem.type !== "megaways") return null;
  const ps = d.paySystem;
  const lo = Math.min(ps.minHeight, d.grid.rows);
  const heights = Array.from({ length: d.grid.rows - lo + 1 }, (_, i) => lo + i);
  const weightOf = (r: number, h: number) => ps.heightWeights?.[r]?.[String(h)] ?? 1;
  let avg = 0;
  try {
    avg = averageWays(
      compileGame({ ...d, grid: { reels: d.grid.reels, rows: d.grid.rows } } as never),
    );
  } catch {
    avg = 0;
  }
  const max = d.grid.rows ** d.grid.reels;
  return (
    <Card>
      <div className="text-sm text-muted">
        Every spin, each reel lands with {lo}–{d.grid.rows} symbols. Up to{" "}
        <b className="text-text">{max.toLocaleString()} ways</b>
        {avg > 0 && <> · about {Math.round(avg).toLocaleString()} on average</>}.
      </div>
      <Field label="Smallest reel height" hint="The tallest is the grid's row count.">
        <Stepper
          label="smallest reel height"
          value={ps.minHeight}
          min={1}
          max={d.grid.rows}
          onChange={(v) =>
            edit((c) => c.paySystem.type === "megaways" && (c.paySystem.minHeight = v))
          }
        />
      </Field>
      <SectionLabel>Height odds per reel</SectionLabel>
      <p className="text-xs text-dim">
        How often each reel lands with each height. Bigger = more often.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs" data-testid="height-odds">
          <thead>
            <tr className="text-muted">
              <th className="pb-1 text-left font-medium">Height</th>
              {Array.from({ length: d.grid.reels }, (_, r) => (
                <th key={r} className="pb-1 text-center font-medium">
                  R{r + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {heights.map((h) => (
              <tr key={h} className="border-t border-border">
                <td className="py-1 pr-1 text-muted">{h}</td>
                {Array.from({ length: d.grid.reels }, (_, r) => (
                  <td key={r} className="px-0.5 py-1">
                    <NumberInput
                      label={`Reel ${r + 1} height ${h} odds`}
                      className="px-1 py-1 text-center text-xs"
                      value={weightOf(r, h)}
                      min={0}
                      max={1000}
                      onChange={(v) =>
                        edit((c) => {
                          if (c.paySystem.type !== "megaways") return;
                          const hw = (c.paySystem.heightWeights ??= Array.from(
                            { length: c.grid.reels },
                            () => Object.fromEntries(heights.map((x) => [String(x), 1])),
                          ));
                          (hw[r] ??= {})[String(h)] = v ?? 0;
                        }, `mw.${r}.${h}`)
                      }
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <IssueLines issues={issues} />
    </Card>
  );
}
