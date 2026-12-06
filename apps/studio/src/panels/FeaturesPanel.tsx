import { useState } from "react";
import { FEATURE_MODULES, PLANNED_FEATURES, getModule, type FreeSpinsConfig } from "@sgpt/features";
import {
  Button,
  Card,
  Field,
  IssueLines,
  NumberInput,
  SectionLabel,
  Select,
  TextInput,
  Toggle,
  useIssues,
} from "../components/ui";
import { useGame } from "../store/gameStore";
import { addSpecial } from "../lib/edit";
import { MODIFIER_EDITORS } from "./ModifierEditors";
import { BONUS_EDITORS } from "./BonusEditors";

const EDITORS = { ...MODIFIER_EDITORS, ...BONUS_EDITORS };

const CAT_COLOUR: Record<string, string> = {
  core: "#94A3B8",
  modifier: "#A78BFA",
  freeSpins: "#38BDF8",
  bonus: "#F472B6",
  jackpot: "#FACC15",
  cluster: "#34D399",
};

/** Feature modules: settings for the ones in the game, and a gallery to add more (Phase 2 WP6). */
export function FeaturesPanel() {
  const d = useGame((s) => s.draft);
  const edit = useGame((s) => s.edit);
  const [open, setOpen] = useState<string | null>(d.features[0]?.id ?? null);
  return (
    <>
      {d.features.length === 0 && (
        <p className="text-sm text-muted">No features yet. Add one from the gallery below.</p>
      )}
      {d.features.map((f, i) => {
        const m = getModule(f.type);
        return (
          <div
            key={f.id}
            className={`rounded-md border bg-surface-2 ${open === f.id ? "border-accent" : "border-border"}`}
          >
            <div className="flex items-center gap-2 px-3 py-2">
              <span
                className="size-2.5 rounded-full"
                style={{ background: CAT_COLOUR[m?.category ?? "core"] }}
              />
              <button
                className="min-w-0 flex-1 text-left text-sm font-medium"
                onClick={() => setOpen(open === f.id ? null : f.id)}
                aria-expanded={open === f.id}
              >
                {m?.label ?? f.type}
                <span className="ml-1 text-xs text-dim">· {f.id}</span>
              </button>
              <Toggle
                label={`${m?.label ?? f.type} on`}
                checked={f.enabled}
                onChange={(v) => edit((c) => (c.features[i]!.enabled = v))}
              />
            </div>
            {open === f.id && f.type === "freeSpins" && <FreeSpinsEditor index={i} />}
            {open === f.id && EDITORS[f.type] && (
              <ModuleEditor index={i} label={m?.label ?? f.type}>
                {EDITORS[f.type]!({ index: i })}
              </ModuleEditor>
            )}
          </div>
        );
      })}
      {d.features.filter((f) => getModule(f.type)?.category !== "modifier").length > 1 && (
        <BonusOrder />
      )}

      <SectionLabel>Add a feature</SectionLabel>
      <div className="grid grid-cols-2 gap-2">
        {FEATURE_MODULES.map((m) => {
          const already = d.features.some((f) => f.type === m.type);
          return (
            <button
              key={m.type}
              disabled={already}
              data-testid={`add-${m.type}`}
              onClick={() =>
                edit((c) => {
                  const id = m.type;
                  // Modules that need a special symbol get one if the game has none.
                  const needs: Record<string, "wild" | "multiplier" | "cash"> = {
                    holdAndWin: "cash",
                    expandingWild: "wild",
                    stickyWild: "wild",
                    randomWilds: "wild",
                    multiplierSymbol: "multiplier",
                  };
                  const kind = needs[m.type];
                  if (kind && !c.symbols.some((s) => s.kind === kind)) addSpecial(c, kind);
                  c.features.push({
                    id,
                    type: m.type,
                    enabled: true,
                    config: m.defaults(c) as Record<string, unknown>,
                  });
                  setOpen(id);
                })
              }
              className="flex flex-col gap-1 rounded-md border border-border bg-surface-2 p-2.5 text-left hover:border-accent disabled:cursor-default disabled:opacity-50"
            >
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <span
                  className="size-2 rounded-full"
                  style={{ background: CAT_COLOUR[m.category] }}
                />
                {m.label}
              </span>
              <span className="text-[11px] leading-snug text-muted">
                {already ? "In this game" : m.description}
              </span>
            </button>
          );
        })}
        {PLANNED_FEATURES.map((p) => (
          <div
            key={p.type}
            className="flex flex-col gap-1 rounded-md border border-dashed border-border p-2.5 opacity-60"
            title={p.description}
          >
            <span className="flex items-center gap-1.5 text-sm font-medium">
              <span
                className="size-2 rounded-full"
                style={{ background: CAT_COLOUR[p.category] }}
              />
              {p.label}
            </span>
            <span className="text-[11px] text-dim">Phase {p.phase}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function FreeSpinsEditor({ index }: { index: number }) {
  const d = useGame((s) => s.draft);
  const edit = useGame((s) => s.edit);
  const cfg = d.features[index]!.config as Partial<FreeSpinsConfig>;
  const issues = useIssues(["features", index]);
  const upd = (fn: (c: Partial<FreeSpinsConfig>) => void, key?: string) =>
    edit((c) => fn(c.features[index]!.config as Partial<FreeSpinsConfig>), key);
  const awards = Object.entries(cfg.awards ?? {}).sort((a, b) => Number(a[0]) - Number(b[0]));
  const nextCount = awards.length ? Number(awards.at(-1)![0]) + 1 : 3;
  return (
    <div className="flex flex-col gap-3 border-t border-border p-3">
      <Field label="Title on screens">
        <TextInput
          value={cfg.title ?? "FREE SPINS"}
          maxLength={24}
          onChange={(v) => upd((c) => (c.title = v.toUpperCase()))}
        />
      </Field>
      <Field label="Trigger symbol">
        <Select
          label="Trigger symbol"
          value={cfg.triggerSymbol ?? ""}
          onChange={(v) => upd((c) => (c.triggerSymbol = v))}
          options={d.symbols.map((s) => ({ value: s.id, label: `${s.id} · ${s.name}` }))}
        />
      </Field>
      <Field label="Spins awarded" hint="How many trigger symbols land → how many free spins">
        <table className="w-full text-sm">
          <tbody>
            {awards.map(([n, spins]) => (
              <tr key={n}>
                <td className="w-16 py-1 text-muted">{n} ×</td>
                <td className="py-1 pr-2">
                  <NumberInput
                    label={`Spins for ${n}`}
                    value={spins}
                    min={1}
                    max={500}
                    onChange={(v) =>
                      v && upd((c) => (c.awards = { ...c.awards, [n]: Math.round(v) }))
                    }
                  />
                </td>
                <td className="py-1">
                  <Button
                    small
                    disabled={awards.length <= 1}
                    onClick={() =>
                      upd((c) => {
                        const a = { ...c.awards };
                        delete a[n];
                        c.awards = a;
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
        <Button
          small
          className="mt-1"
          onClick={() =>
            upd(
              (c) =>
                (c.awards = { ...c.awards, [String(nextCount)]: (awards.at(-1)?.[1] ?? 5) + 5 }),
            )
          }
        >
          + {nextCount} trigger symbols
        </Button>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Win multiplier">
          <NumberInput
            value={cfg.multiplier ?? 1}
            min={1}
            max={1000}
            onChange={(v) => v && upd((c) => (c.multiplier = v))}
          />
        </Field>
        <Field label="Most spins">
          <NumberInput
            value={cfg.maxSpins ?? 100}
            min={1}
            max={1000}
            onChange={(v) => v && upd((c) => (c.maxSpins = Math.round(v)))}
          />
        </Field>
      </div>
      <Toggle
        label="Retrigger during free spins"
        checked={cfg.retrigger ?? true}
        onChange={(v) => upd((c) => (c.retrigger = v))}
      />
      <Toggle
        label="Use own reel weights"
        hint="Edit them in the Maths panel under Free-spin reels"
        checked={Array.isArray(cfg.weights)}
        onChange={(v) =>
          upd((c) => {
            if (v) c.weights = structuredClone(d.reels.weights);
            else delete c.weights;
          })
        }
      />
      <IssueLines issues={issues} />
      <Card>
        <p className="text-xs text-muted">
          Placeholder screens: <b className="text-text">fs.intro</b>, a spin counter,{" "}
          <b className="text-text">+N spins</b> banner and <b className="text-text">fs.outro</b>.
          Drop real art for them in Phase 3; their timings are in the Spin panel.
        </p>
      </Card>
      <div className="flex justify-end">
        <Button small danger onClick={() => edit((c) => c.features.splice(index, 1))}>
          Remove free spins
        </Button>
      </div>
    </div>
  );
}

function BonusOrder() {
  const d = useGame((s) => s.draft);
  const edit = useGame((s) => s.edit);
  // Modifiers never trigger, so they aren't in the order.
  const triggers = d.features.filter((f) => getModule(f.type)?.category !== "modifier");
  const order = [
    ...d.bonusHierarchy.filter((id) => triggers.some((f) => f.id === id)),
    ...triggers.map((f) => f.id).filter((id) => !d.bonusHierarchy.includes(id)),
  ];
  return (
    <Card>
      <SectionLabel>Bonus order · first to trigger wins</SectionLabel>
      {order.map((id, i) => (
        <div key={id} className="flex items-center gap-2 py-1 text-sm">
          <span className="w-5 text-dim">{i + 1}</span>
          <span className="flex-1">{id}</span>
          <Button
            small
            disabled={i === 0}
            onClick={() =>
              edit((c) => {
                const o = order.slice();
                [o[i - 1], o[i]] = [o[i]!, o[i - 1]!];
                c.bonusHierarchy = o;
              })
            }
          >
            ↑
          </Button>
        </div>
      ))}
    </Card>
  );
}

/** Shared frame for a module's settings: the editor, its problems and a remove button. */
function ModuleEditor({
  index,
  label,
  children,
}: {
  index: number;
  label: string;
  children: React.ReactNode;
}) {
  const edit = useGame((s) => s.edit);
  const issues = useIssues(["features", index]);
  return (
    <div className="flex flex-col gap-3 border-t border-border p-3">
      {children}
      <IssueLines issues={issues} />
      <div className="flex justify-end">
        <Button small danger onClick={() => edit((c) => c.features.splice(index, 1))}>
          Remove {label.toLowerCase()}
        </Button>
      </div>
    </div>
  );
}
