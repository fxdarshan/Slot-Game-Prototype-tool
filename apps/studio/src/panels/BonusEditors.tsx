import {
  Field,
  NumberInput,
  Segmented,
  Select,
  Slider,
  Stepper,
  TextInput,
  Toggle,
} from "../components/ui";
import { JACKPOT_NAMES } from "@sgpt/features";
import { OddsTable, SymbolPick, useFeatureConfig } from "./ModifierEditors";

/** Settings for bonus modules (P3-WP4/WP5): Hold & Win, pick and wheel bonuses. */

export function HoldAndWinEditor({ index }: { index: number }) {
  const { d, cfg, upd } = useFeatureConfig(index);
  const cells = (d.grid.rowsPerReel ?? Array(d.grid.reels).fill(d.grid.rows)).reduce(
    (a: number, b: number) => a + b,
    0,
  );
  const grid = (cfg.grid as "base" | { reels: number; rows: number } | undefined) ?? "base";
  const jackpots = (cfg.jackpots as Record<string, number> | undefined) ?? {};
  const full = (cfg.fullGrid as { jackpot: string; bonusX: number } | undefined) ?? {
    jackpot: "GRAND",
    bonusX: 0,
  };
  return (
    <>
      <Field label="Title on screens">
        <TextInput
          value={(cfg.title as string) ?? "HOLD & WIN"}
          maxLength={24}
          onChange={(v) => upd((c) => (c.title = v.toUpperCase()))}
        />
      </Field>
      <SymbolPick index={index} field="cashSymbol" kinds={["cash"]} label="Cash symbol" />
      <div className="grid grid-cols-2 gap-2">
        <Field label="Cash symbols to start">
          <Stepper
            label="cash symbols to start"
            value={(cfg.trigger as number) ?? 6}
            min={2}
            max={cells}
            onChange={(v) => upd((c) => (c.trigger = v))}
          />
        </Field>
        <Field label="Respins">
          <Stepper
            label="respins"
            value={(cfg.respins as number) ?? 3}
            min={1}
            max={10}
            onChange={(v) => upd((c) => (c.respins = v))}
          />
        </Field>
      </div>
      <Slider
        label="Chance a cell lands cash on a respin"
        value={Math.round(((cfg.landChance as number) ?? 0.06) * 1000) / 10}
        min={0.5}
        max={40}
        step={0.5}
        unit="%"
        onChange={(v) => upd((c) => (c.landChance = v / 100), "landChance")}
      />
      <OddsTable
        index={index}
        field="values"
        label="Cash values"
        hint="Value (× total bet) or MINI / MINOR / MAJOR / GRAND → odds"
        prefix=""
      />
      <Field label="Jackpots (× total bet)">
        <div className="grid grid-cols-4 gap-1.5">
          {JACKPOT_NAMES.map((j) => (
            <label key={j} className="flex flex-col gap-0.5 text-[10px] text-muted">
              {j}
              <NumberInput
                label={`${j} jackpot`}
                value={jackpots[j]}
                min={0}
                max={100000}
                onChange={(v) => upd((c) => (c.jackpots = { ...jackpots, [j]: v ?? 0 }))}
              />
            </label>
          ))}
        </div>
      </Field>
      <Field label="Feature grid">
        <Segmented
          label="Feature grid"
          value={grid === "base" ? "base" : "own"}
          onChange={(v) =>
            upd(
              (c) => (c.grid = v === "base" ? "base" : { reels: d.grid.reels, rows: d.grid.rows }),
            )
          }
          options={[
            { value: "base", label: "Same as the reels" },
            { value: "own", label: "Its own size" },
          ]}
        />
      </Field>
      {grid !== "base" && (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Reels">
            <Stepper
              label="feature reels"
              value={grid.reels}
              min={3}
              max={8}
              onChange={(v) => upd((c) => (c.grid = { ...grid, reels: v }))}
            />
          </Field>
          <Field label="Rows">
            <Stepper
              label="feature rows"
              value={grid.rows}
              min={2}
              max={8}
              onChange={(v) => upd((c) => (c.grid = { ...grid, rows: v }))}
            />
          </Field>
        </div>
      )}
      <Field label="Full grid prize">
        <Select
          label="Full grid jackpot"
          value={full.jackpot}
          onChange={(v) => upd((c) => (c.fullGrid = { ...full, jackpot: v }))}
          options={[
            { value: "none", label: "No jackpot" },
            ...JACKPOT_NAMES.map((j) => ({ value: j, label: j })),
          ]}
        />
      </Field>
      <Toggle
        label="Also pay a bonus for a full grid"
        checked={full.bonusX > 0}
        onChange={(v) => upd((c) => (c.fullGrid = { ...full, bonusX: v ? 100 : 0 }))}
      />
      {full.bonusX > 0 && (
        <Field label="Full grid bonus (× total bet)">
          <NumberInput
            label="Full grid bonus"
            value={full.bonusX}
            min={0}
            max={100000}
            onChange={(v) => upd((c) => (c.fullGrid = { ...full, bonusX: v ?? 0 }))}
          />
        </Field>
      )}
    </>
  );
}

export const BONUS_EDITORS: Record<string, (p: { index: number }) => React.ReactNode> = {
  holdAndWin: HoldAndWinEditor,
};
