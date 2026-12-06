import { useState } from "react";
import { rowsOf, type SymbolDef } from "@sgpt/schema";
import {
  Button,
  Card,
  Field,
  IssueLines,
  NumberInput,
  Segmented,
  Select,
  TextInput,
  useIssues,
} from "../components/ui";
import { SymbolIcon } from "../components/SymbolIcon";
import { fmtMoney, useGame } from "../store/gameStore";
import { addSpecial, addSymbol, CLUSTER_BANDS, removeSymbol, renameSymbol } from "../lib/edit";

// ---------- Symbols (Phase 2 WP3-T1/T2) ----------

const SHAPES = [
  { value: "box", label: "Box" },
  { value: "circle", label: "Circle" },
  { value: "diamond", label: "Diamond" },
  { value: "hex", label: "Hexagon" },
  { value: "star", label: "Star" },
] as const;

export function SymbolsPanel() {
  const symbols = useGame((s) => s.draft.symbols);
  const look = useGame((s) => s.draft.presentation.look);
  const edit = useGame((s) => s.edit);
  const [open, setOpen] = useState<string | null>(null);
  const issues = useIssues(["symbols"]);
  const hasWild = symbols.some((s) => s.kind === "wild");
  const hasScatter = symbols.some((s) => s.kind === "scatter");
  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        <Button small testId="add-low" onClick={() => edit((c) => setOpen(addSymbol(c, "low").id))}>
          + Low
        </Button>
        <Button
          small
          testId="add-high"
          onClick={() => edit((c) => setOpen(addSymbol(c, "high").id))}
        >
          + High
        </Button>
        <Button
          small
          disabled={hasWild}
          onClick={() => edit((c) => setOpen(addSpecial(c, "wild").id))}
        >
          + Wild
        </Button>
        <Button
          small
          disabled={hasScatter}
          onClick={() => edit((c) => setOpen(addSpecial(c, "scatter").id))}
        >
          + Scatter
        </Button>
        <Button small onClick={() => edit((c) => setOpen(addSpecial(c, "multiplier").id))}>
          + Multiplier
        </Button>
      </div>
      <div className="flex flex-col gap-1.5" data-testid="symbol-list">
        {symbols.map((d, i) => {
          const mine = issues.filter((x) => x.path[1] === i);
          return (
            <div
              key={`${d.id}-${i}`}
              className={`rounded-md border bg-surface-2 ${open === d.id ? "border-accent" : mine.some((x) => x.severity === "error") ? "border-danger" : "border-border"}`}
            >
              <button
                className="flex w-full items-center gap-3 px-2.5 py-1.5 text-left"
                onClick={() => setOpen(open === d.id ? null : d.id)}
                aria-expanded={open === d.id}
              >
                <SymbolIcon def={d} look={look} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{d.name}</div>
                  <div className="text-xs text-muted">
                    {d.kind === "regular" ? `${d.tier} pay` : d.kind}
                    {mine.length > 0 && (
                      <span
                        className={
                          mine.some((x) => x.severity === "error")
                            ? " text-danger"
                            : " text-warning"
                        }
                      >
                        {" "}
                        · {mine.length} note{mine.length > 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                </div>
                <span className="text-xs text-dim">{d.id}</span>
              </button>
              {open === d.id && <SymbolEditor def={d} index={i} />}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-dim">
        Multiplier, cash, collect and jackpot symbols arrive with their features in Phase 3.
      </p>
    </>
  );
}

function SymbolEditor({ def, index }: { def: SymbolDef; index: number }) {
  const edit = useGame((s) => s.edit);
  const symbols = useGame((s) => s.draft.symbols);
  const issues = useIssues(["symbols", index]);
  const upd = (fn: (s: SymbolDef) => void) => edit((c) => fn(c.symbols[index]!));
  return (
    <div className="flex flex-col gap-3 border-t border-border p-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label="ID" hint="Used in the paytable and asset names">
          <TextInput
            value={def.id}
            upper
            maxLength={12}
            onChange={(v) => v && edit((c) => renameSymbol(c, def.id, v))}
          />
        </Field>
        <Field label="Name">
          <TextInput value={def.name} maxLength={40} onChange={(v) => upd((s) => (s.name = v))} />
        </Field>
      </div>
      <Field label="Kind">
        <Segmented
          label="Symbol kind"
          value={def.kind === "regular" ? def.tier : def.kind}
          onChange={(v) =>
            upd((s) => {
              if (v === "low" || v === "high") {
                s.kind = "regular";
                s.tier = v;
                delete s.substitutes;
              } else {
                s.kind = v as "wild" | "scatter";
                s.tier = "special";
                if (v === "wild") s.substitutes = "all";
                else delete s.substitutes;
              }
            })
          }
          options={[
            { value: "low", label: "Low" },
            { value: "high", label: "High" },
            { value: "wild", label: "Wild" },
            { value: "scatter", label: "Scatter" },
          ]}
        />
      </Field>
      {def.kind === "wild" && (
        <Field label="Stands in for">
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => upd((s) => (s.substitutes = "all"))}
              className={`rounded-full px-2.5 py-1 text-xs ${def.substitutes === "all" || !def.substitutes ? "bg-accent text-accent-ink" : "bg-surface-3 text-muted"}`}
            >
              All regular
            </button>
            {symbols
              .filter((s) => s.kind === "regular")
              .map((s) => {
                const on = Array.isArray(def.substitutes) && def.substitutes.includes(s.id);
                return (
                  <button
                    key={s.id}
                    onClick={() =>
                      upd((w) => {
                        const list = Array.isArray(w.substitutes) ? w.substitutes : [];
                        w.substitutes = on ? list.filter((x) => x !== s.id) : [...list, s.id];
                      })
                    }
                    className={`rounded-full px-2.5 py-1 text-xs ${on ? "bg-accent text-accent-ink" : "bg-surface-3 text-muted"}`}
                  >
                    {s.id}
                  </button>
                );
              })}
          </div>
        </Field>
      )}
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
        <Field label="Placeholder shape">
          <Select
            label="Shape"
            value={def.placeholder.shape}
            options={SHAPES}
            onChange={(v) => upd((s) => (s.placeholder.shape = v))}
          />
        </Field>
        <Field label="Colour">
          <input
            type="color"
            aria-label="Placeholder colour"
            value={def.placeholder.color.toLowerCase()}
            onChange={(e) => upd((s) => (s.placeholder.color = e.target.value.toUpperCase()))}
            className="h-[38px] w-12 cursor-pointer rounded-sm border border-border bg-surface-2"
          />
        </Field>
        <Field label="Label">
          <TextInput
            value={def.placeholder.label ?? ""}
            maxLength={8}
            placeholder={def.id}
            onChange={(v) =>
              upd((s) => (v ? (s.placeholder.label = v) : delete s.placeholder.label))
            }
          />
        </Field>
      </div>
      <IssueLines issues={issues} />
      <div className="flex justify-end">
        <Button
          small
          danger
          disabled={symbols.length <= 2}
          onClick={() => edit((c) => removeSymbol(c, def.id))}
        >
          Delete {def.id}
        </Button>
      </div>
    </div>
  );
}

// ---------- Paytable (Phase 2 WP3-T3/T4) ----------

export function PaytablePanel() {
  const d = useGame((s) => s.draft);
  const look = d.presentation.look;
  const edit = useGame((s) => s.edit);
  const bet = useGame((s) => s.draft.bet.levels[s.betIndex] ?? s.draft.bet.levels[0]!);
  const issues = useIssues(["paytable"]);
  const cluster = d.paySystem.type === "cluster";
  const maxCount = d.grid.reels;
  const [extra, setExtra] = useState<number | undefined>(undefined);
  const counts = cluster
    ? [
        ...new Set([
          ...d.paytable.flatMap((e) => Object.keys(e.pays).map(Number)),
          ...CLUSTER_BANDS.filter((b) => b <= rowsOf(d).reduce((a, x) => a + x, 0)),
        ]),
      ].sort((a, b) => a - b)
    : Array.from({ length: Math.max(0, maxCount - 1) }, (_, i) => i + 2);
  const header = (n: number, i: number) => {
    if (!cluster) return `×${n}`;
    const next = counts[i + 1];
    return next === undefined ? `${n}+` : next === n + 1 ? `${n}` : `${n}–${next - 1}`;
  };
  const basis =
    d.bet.payBasis === "lineBet"
      ? "line bet"
      : d.bet.payBasis === "totalBet"
        ? "total bet"
        : `total bet ÷ ${d.bet.virtualLines}`;
  const unit =
    d.bet.payBasis === "totalBet"
      ? bet
      : d.bet.payBasis === "virtualLineBet"
        ? bet / d.bet.virtualLines
        : d.paySystem.type === "lines"
          ? bet / d.paySystem.lines.length
          : bet / d.bet.virtualLines;
  const rows = d.symbols.filter((s) => s.kind !== "wild" || d.paySystem.type === "lines");
  return (
    <>
      <p className="text-sm text-muted">
        Multiples of the <b className="text-text">{basis}</b>; scatters multiply the total bet.
        Leave a cell empty for no pay.
        {cluster &&
          " Columns are cluster sizes: a group pays the value of the biggest column it reaches."}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm" data-testid="paytable">
          <thead>
            <tr className="text-xs text-muted">
              <th className="pb-1 text-left font-medium">Symbol</th>
              {counts.map((n, i) => (
                <th key={n} className="pb-1 text-center font-medium">
                  {header(n, i)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...rows].reverse().map((s) => {
              const entryIndex = d.paytable.findIndex((e) => e.symbolId === s.id);
              const entry = d.paytable[entryIndex];
              return (
                <tr key={s.id} className="border-t border-border">
                  <td className="py-1 pr-1" title={s.name}>
                    <SymbolIcon def={s} look={look} size={28} />
                  </td>
                  {counts.map((n) => (
                    <td key={n} className="px-0.5 py-1">
                      <NumberInput
                        label={`${s.id} ×${n}`}
                        className="px-1 py-1.5 text-center text-sm"
                        value={entry?.pays[String(n)]}
                        min={0}
                        max={1000000}
                        allowEmpty
                        onChange={(v) =>
                          edit((c) => {
                            let e = c.paytable.find((x) => x.symbolId === s.id);
                            if (!e) {
                              e = { symbolId: s.id, pays: {} };
                              c.paytable.push(e);
                            }
                            if (v === undefined || v === 0) delete e.pays[String(n)];
                            else e.pays[String(n)] = v;
                          })
                        }
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {cluster && (
        <div className="flex items-end gap-2">
          <Field label="Add a cluster size">
            <NumberInput
              label="New cluster size"
              value={extra}
              min={2}
              max={64}
              allowEmpty
              onChange={setExtra}
            />
          </Field>
          <Button
            small
            disabled={!extra || counts.includes(extra)}
            onClick={() =>
              edit((c) => {
                if (!extra) return;
                // Start the new band at the pay it already gets (from the band below), so nothing changes until edited.
                for (const e of c.paytable) {
                  if (c.symbols.find((s) => s.id === e.symbolId)?.kind !== "regular") continue;
                  const below = Object.keys(e.pays)
                    .map(Number)
                    .filter((k) => k < extra)
                    .sort((a, b) => b - a)[0];
                  if (below !== undefined) e.pays[String(extra)] = e.pays[String(below)]!;
                }
                setExtra(undefined);
              })
            }
          >
            Add column
          </Button>
        </div>
      )}
      <IssueLines issues={issues} />
      <PaytablePreview unit={unit} bet={bet} />
    </>
  );
}

/** How the paytable reads in-game at the current bet. */
function PaytablePreview({ unit, bet }: { unit: number; bet: number }) {
  const d = useGame((s) => s.draft);
  const look = d.presentation.look;
  return (
    <Card>
      <div className="mb-2 text-center text-xs font-semibold uppercase tracking-widest text-muted">
        Paytable at {fmtMoney(bet)} bet
      </div>
      <div className="grid grid-cols-2 gap-2">
        {d.paytable
          .filter((e) => Object.keys(e.pays).length)
          .slice()
          .reverse()
          .map((e) => {
            const s = d.symbols.find((x) => x.id === e.symbolId);
            if (!s) return null;
            const u = s.kind === "scatter" ? bet : unit;
            return (
              <div key={e.symbolId} className="flex items-center gap-2 rounded-sm bg-surface p-1.5">
                <SymbolIcon def={s} look={look} size={30} />
                <div className="text-[11px] leading-tight tabular-nums text-muted">
                  {Object.entries(e.pays)
                    .sort((a, b) => Number(b[0]) - Number(a[0]))
                    .map(([n, v]) => (
                      <div key={n}>
                        <span className="text-dim">{n}×</span>{" "}
                        <span className="text-text">{fmtMoney(v * u)}</span>
                      </div>
                    ))}
                </div>
              </div>
            );
          })}
      </div>
    </Card>
  );
}
