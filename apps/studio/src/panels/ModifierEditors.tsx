import { useState } from "react";
import { SCOPE_LABELS, type Scope } from "@sgpt/features";
import { Button, Field, NumberInput, Segmented, Select, Slider, Toggle } from "../components/ui";
import { useGame } from "../store/gameStore";

/**
 * Settings for the modifier modules (P3-WP2/WP3): expanding, sticky and random wilds,
 * multiplier symbols and multiplier spots. Each editor edits its feature's config in place.
 */

type Cfg = Record<string, unknown>;

export function useFeatureConfig(index: number) {
  const d = useGame((s) => s.draft);
  const edit = useGame((s) => s.edit);
  const cfg = d.features[index]!.config as Cfg;
  const upd = (fn: (c: Cfg) => void, key?: string) =>
    edit((c) => fn(c.features[index]!.config as Cfg), key);
  return { d, cfg, upd };
}

export function SymbolPick({
  index,
  field = "symbol",
  kinds,
  label = "Symbol",
}: {
  index: number;
  field?: string;
  kinds?: string[];
  label?: string;
}) {
  const { d, cfg, upd } = useFeatureConfig(index);
  const options = d.symbols
    .filter((s) => !kinds || kinds.includes(s.kind))
    .map((s) => ({ value: s.id, label: `${s.id} · ${s.name}` }));
  const value = String(cfg[field] ?? "");
  return (
    <Field
      label={label}
      hint={
        options.length === 0
          ? `Add a ${kinds?.join(" or ")} symbol in the Symbols panel first.`
          : undefined
      }
    >
      <Select
        label={label}
        value={value}
        onChange={(v) => upd((c) => (c[field] = v))}
        options={
          options.some((o) => o.value === value)
            ? options
            : [{ value, label: `${value} (missing)` }, ...options]
        }
      />
    </Field>
  );
}

export function ScopePick({ index }: { index: number }) {
  const { d, cfg, upd } = useFeatureConfig(index);
  const hasFs = d.features.some((f) => f.type === "freeSpins");
  return (
    <Field label="Where it acts">
      <Select
        label="Where it acts"
        value={(cfg.scope as Scope) ?? "all"}
        onChange={(v) => upd((c) => (c.scope = v))}
        options={(Object.keys(SCOPE_LABELS) as Scope[]).map((k) => ({
          value: k,
          label: SCOPE_LABELS[k] + (k === "feature" && !hasFs ? " (add free spins)" : ""),
        }))}
      />
    </Field>
  );
}

export function ReelPick({ index, label = "Reels" }: { index: number; label?: string }) {
  const { d, cfg, upd } = useFeatureConfig(index);
  const reels = cfg.reels as number[] | undefined;
  const on = (r: number) => !reels || reels.includes(r);
  return (
    <Field label={label} hint={reels ? undefined : "All reels"}>
      <div className="flex gap-1">
        {Array.from({ length: d.grid.reels }, (_, r) => (
          <button
            key={r}
            aria-pressed={on(r)}
            onClick={() =>
              upd((c) => {
                const cur =
                  (c.reels as number[] | undefined) ??
                  Array.from({ length: d.grid.reels }, (_, i) => i);
                const next = on(r) ? cur.filter((x) => x !== r) : [...cur, r].sort((a, b) => a - b);
                if (next.length === d.grid.reels || next.length === 0) delete c.reels;
                else c.reels = next;
              })
            }
            className={`flex-1 rounded-sm py-1.5 text-xs ${on(r) ? "bg-accent font-semibold text-accent-ink" : "bg-surface-2 text-muted"}`}
          >
            R{r + 1}
          </button>
        ))}
      </div>
    </Field>
  );
}

/** Value → odds table (counts of random wilds, multiplier values…). */
export function OddsTable({
  index,
  field,
  label,
  hint,
  prefix = "",
  min = 1,
}: {
  index: number;
  field: string;
  label: string;
  hint?: string;
  prefix?: string;
  min?: number;
}) {
  const { cfg, upd } = useFeatureConfig(index);
  const odds = (cfg[field] as Record<string, number> | undefined) ?? {};
  const rows = Object.entries(odds).sort((a, b) => Number(a[0]) - Number(b[0]));
  const total = rows.reduce((a, [, w]) => a + w, 0) || 1;
  const [add, setAdd] = useState<number | undefined>(undefined);
  return (
    <Field label={label} hint={hint}>
      <table className="w-full text-sm">
        <tbody>
          {rows.map(([v, w]) => (
            <tr key={v}>
              <td className="w-16 py-1 text-muted">
                {prefix}
                {v}
              </td>
              <td className="py-1 pr-2">
                <NumberInput
                  label={`Odds for ${prefix}${v}`}
                  value={w}
                  min={0}
                  max={100000}
                  onChange={(x) =>
                    upd((c) => (c[field] = { ...odds, [v]: x ?? 0 }), `${field}.${v}`)
                  }
                />
              </td>
              <td className="w-12 py-1 text-right text-xs tabular-nums text-dim">
                {Math.round((w / total) * 100)}%
              </td>
              <td className="py-1 pl-1">
                <Button
                  small
                  disabled={rows.length <= 1}
                  onClick={() =>
                    upd((c) => {
                      const o = { ...odds };
                      delete o[v];
                      c[field] = o;
                    })
                  }
                >
                  ×
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-1 flex items-center gap-2">
        <NumberInput
          label="New value"
          value={add}
          min={min}
          max={100000}
          allowEmpty
          onChange={setAdd}
        />
        <Button
          small
          disabled={add === undefined || String(add) in odds}
          onClick={() => {
            if (add === undefined) return;
            upd((c) => (c[field] = { ...odds, [String(add)]: 1 }));
            setAdd(undefined);
          }}
        >
          + Add
        </Button>
      </div>
    </Field>
  );
}

export function ExpandingWildEditor({ index }: { index: number }) {
  const { cfg, upd } = useFeatureConfig(index);
  return (
    <>
      <SymbolPick index={index} kinds={["wild"]} label="Wild symbol" />
      <Field label="When it expands">
        <Segmented
          label="When it expands"
          value={(cfg.when as "win" | "always") ?? "win"}
          onChange={(v) => upd((c) => (c.when = v))}
          options={[
            { value: "win", label: "When it makes a win" },
            { value: "always", label: "Always" },
          ]}
        />
      </Field>
      <ReelPick index={index} label="Reels where it can expand" />
      <ScopePick index={index} />
    </>
  );
}

export function StickyWildEditor({ index }: { index: number }) {
  const { cfg, upd } = useFeatureConfig(index);
  return (
    <>
      <SymbolPick index={index} kinds={["wild"]} label="Wild symbol" />
      <Slider
        label="Stays for"
        value={(cfg.spins as number) ?? 3}
        min={1}
        max={20}
        step={1}
        unit=" spins"
        onChange={(v) => upd((c) => (c.spins = v), "spins")}
      />
      <ScopePick index={index} />
    </>
  );
}

export function RandomWildsEditor({ index }: { index: number }) {
  const { cfg, upd } = useFeatureConfig(index);
  return (
    <>
      <SymbolPick index={index} kinds={["wild"]} label="Wild symbol" />
      <Slider
        label="Chance per spin"
        value={Math.round(((cfg.chance as number) ?? 0.1) * 100)}
        min={0}
        max={100}
        step={1}
        unit="%"
        onChange={(v) => upd((c) => (c.chance = v / 100), "chance")}
      />
      <OddsTable
        index={index}
        field="counts"
        label="How many wilds"
        hint="Number of wilds → odds"
      />
      <ReelPick index={index} label="Reels that can get wilds" />
      <Toggle
        label="Can cover scatters and specials"
        checked={!!cfg.coverSpecials}
        onChange={(v) => upd((c) => (c.coverSpecials = v))}
      />
      <Toggle
        label="Only on spins that would lose"
        checked={cfg.when === "noWin"}
        onChange={(v) => upd((c) => (c.when = v ? "noWin" : "all"))}
      />
      <ScopePick index={index} />
    </>
  );
}

export function MultiplierSymbolEditor({ index }: { index: number }) {
  const { cfg, upd } = useFeatureConfig(index);
  const applies = (cfg.applies as "total" | "wins") ?? "total";
  return (
    <>
      <Field
        label="What it multiplies"
        hint={
          applies === "total"
            ? "Multipliers on the grid at the end of the spin multiply the whole win (if it wins)."
            : "A wild that multiplies the wins it's part of."
        }
      >
        <Segmented
          label="What it multiplies"
          value={applies}
          onChange={(v) => upd((c) => (c.applies = v))}
          options={[
            { value: "total", label: "Whole spin win" },
            { value: "wins", label: "Its own wins (wild)" },
          ]}
        />
      </Field>
      <SymbolPick
        index={index}
        kinds={applies === "wins" ? ["wild"] : ["multiplier", "wild", "scatter"]}
        label="Multiplier symbol"
      />
      <OddsTable index={index} field="values" label="Values" hint="Multiplier → odds" prefix="×" />
      <ScopePick index={index} />
    </>
  );
}

export function MultiplierSpotsEditor({ index }: { index: number }) {
  const { cfg, upd } = useFeatureConfig(index);
  return (
    <>
      <p className="text-xs text-muted">
        A cell is marked when a winning symbol pops there. The next pop turns it into a multiplier;
        each pop after that grows it. Wins over spots are multiplied by their total.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="First value">
          <NumberInput
            label="First value"
            value={(cfg.start as number) ?? 2}
            min={2}
            max={100}
            onChange={(v) => v && upd((c) => (c.start = v))}
          />
        </Field>
        <Field label="Largest value">
          <NumberInput
            label="Largest value"
            value={(cfg.max as number) ?? 128}
            min={2}
            max={10000}
            onChange={(v) => v && upd((c) => (c.max = v))}
          />
        </Field>
      </div>
      <Field label="Each further pop">
        <Segmented
          label="Growth"
          value={(cfg.grow as "double" | "add") ?? "double"}
          onChange={(v) => upd((c) => (c.grow = v))}
          options={[
            { value: "double", label: "Doubles" },
            { value: "add", label: `Adds ${(cfg.start as number) ?? 2}` },
          ]}
        />
      </Field>
      <Toggle
        label="In free spins, spots stay until the feature ends"
        checked={cfg.keep !== "spin"}
        onChange={(v) => upd((c) => (c.keep = v ? "feature" : "spin"))}
      />
      <ScopePick index={index} />
    </>
  );
}

export const MODIFIER_EDITORS: Record<string, (p: { index: number }) => React.ReactNode> = {
  expandingWild: ExpandingWildEditor,
  stickyWild: StickyWildEditor,
  randomWilds: RandomWildsEditor,
  multiplierSymbol: MultiplierSymbolEditor,
  multiplierPositions: MultiplierSpotsEditor,
};
