import { useState } from "react";
import { getTemplate, TEMPLATES } from "@sgpt/templates";
import { Button, Field, Modal, Segmented, Stepper, TextInput, Toggle } from "../components/ui";
import { useGame, type WizardChoices } from "../store/gameStore";

/** First-run wizard (Phase 2 WP1-T3): Template → Grid & pay system → Spin type → playable game. */
export function Wizard() {
  const open = useGame((s) => s.wizardOpen);
  const hasProjects = useGame((s) => s.recent.length > 0);
  const { setWizard, createFromWizard } = useGame.getState();
  const [step, setStep] = useState(0);
  const [c, setC] = useState<WizardChoices>(() => fromTemplate(TEMPLATES[0]!.id));
  if (!open) return null;

  const close = () => {
    setStep(0);
    setWizard(false);
  };
  const steps = ["Template", "Grid & pays", "Spin & features"];
  return (
    <Modal
      title={hasProjects ? "New game" : "Welcome to MockD — let's set up a game"}
      onClose={close}
      wide
      footer={
        <>
          <span className="mr-auto text-xs text-dim">
            You can change everything later in the panels.
          </span>
          {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
          {step < 2 ? (
            <Button primary onClick={() => setStep(step + 1)} testId="wizard-next">
              Next
            </Button>
          ) : (
            <Button
              primary
              testId="wizard-create"
              onClick={() => {
                createFromWizard(c);
                setStep(0);
              }}
            >
              Create and play
            </Button>
          )}
        </>
      }
    >
      <ol className="mb-5 flex gap-2" aria-label="Steps">
        {steps.map((s, i) => (
          <li
            key={s}
            className={`flex-1 rounded-sm border-b-2 pb-2 text-sm ${i === step ? "border-accent font-semibold text-text" : i < step ? "border-accent/40 text-muted" : "border-border text-dim"}`}
          >
            {i + 1}. {s}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TEMPLATES.map((t) => {
            const soon = !!t.comingInPhase;
            const on = c.templateId === t.id;
            const cfg = t.config;
            return (
              <button
                key={t.id}
                disabled={soon}
                data-testid={`template-${t.id}`}
                onClick={() =>
                  setC({
                    ...fromTemplate(t.id),
                    name: c.name === getTemplate(c.templateId).name ? t.name : c.name,
                  })
                }
                className={`flex flex-col gap-2 rounded-lg border p-3 text-left transition ${on ? "border-accent bg-accent/10" : "border-border bg-surface-2 hover:border-accent/60"} disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <MiniGrid
                  reels={cfg.grid.reels}
                  rows={cfg.grid.rows}
                  tumble={cfg.spin?.mode === "tumble"}
                />
                <div className="text-sm font-semibold">{t.name}</div>
                <div className="text-xs leading-snug text-muted">{t.description}</div>
                <div className="flex flex-wrap gap-1">
                  {soon ? (
                    <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[10px] text-dim">
                      Coming in Phase {t.comingInPhase}
                    </span>
                  ) : (
                    t.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-surface-3 px-2 py-0.5 text-[10px] text-muted"
                      >
                        {tag}
                      </span>
                    ))
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {step === 1 && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-[1fr_260px]">
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Reels">
                <Stepper
                  label="reels"
                  value={c.reels}
                  min={3}
                  max={8}
                  onChange={(v) => setC({ ...c, reels: v })}
                />
              </Field>
              <Field label="Rows">
                <Stepper
                  label="rows"
                  value={c.rows}
                  min={2}
                  max={8}
                  onChange={(v) => setC({ ...c, rows: v })}
                />
              </Field>
            </div>
            <Field
              label="Pay system"
              hint={
                c.pay === "lines"
                  ? "Fixed paylines across the reels."
                  : c.pay === "cluster"
                    ? "Groups of 5 or more touching symbols pay, by group size."
                    : c.pay === "megaways"
                      ? `Reels land with 2–${c.rows} symbols each spin: up to ${(c.rows ** c.reels).toLocaleString()} ways.`
                      : `${(c.rows ** c.reels).toLocaleString()} ways: matching symbols on adjacent reels pay in any row.`
              }
            >
              <Segmented
                label="Pay system"
                value={c.pay}
                onChange={(v) => setC({ ...c, pay: v })}
                options={[
                  { value: "lines", label: "Lines" },
                  { value: "ways", label: "Ways" },
                  { value: "cluster", label: "Cluster" },
                  { value: "megaways", label: "Mega" },
                ]}
              />
            </Field>
          </div>
          <div className="grid place-items-center rounded-lg bg-stage p-4">
            <MiniGrid reels={c.reels} rows={c.rows} tumble={c.spin === "tumble"} big />
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-4">
          <Field label="Spin type">
            <Segmented
              label="Spin type"
              value={c.spin}
              onChange={(v) => setC({ ...c, spin: v })}
              options={[
                { value: "normal", label: "Normal: reels spin and stop" },
                { value: "tumble", label: "Tumble: winners drop away, new symbols fall" },
              ]}
            />
          </Field>
          <Toggle
            label="Free spins (scatters trigger them)"
            checked={c.freeSpins}
            onChange={(v) => setC({ ...c, freeSpins: v })}
          />
          <Field label="Game name">
            <TextInput
              testId="wizard-name"
              value={c.name}
              maxLength={60}
              onChange={(v) => setC({ ...c, name: v })}
            />
          </Field>
        </div>
      )}
    </Modal>
  );
}

function fromTemplate(id: string): WizardChoices {
  const t = getTemplate(id);
  return {
    templateId: id,
    name: t.name,
    reels: t.config.grid.reels,
    rows: t.config.grid.rows,
    pay: t.config.paySystem.type,
    spin: t.config.spin?.mode ?? "normal",
    freeSpins: (t.config.features ?? []).some((f) => f.type === "freeSpins"),
  };
}

function MiniGrid({
  reels,
  rows,
  tumble,
  big,
}: {
  reels: number;
  rows: number;
  tumble?: boolean;
  big?: boolean;
}) {
  const size = big ? Math.min(34, 220 / Math.max(reels, rows)) : Math.min(16, 120 / reels);
  return (
    <div
      className="flex w-fit gap-[3px] rounded-md border border-[#4a5263] bg-[#232833] p-1.5"
      aria-hidden="true"
    >
      {Array.from({ length: reels }, (_, r) => (
        <div key={r} className="flex flex-col gap-[3px]">
          {Array.from({ length: rows }, (_, row) => (
            <div
              key={row}
              style={{ width: size, height: size }}
              className={`rounded-[3px] ${tumble && row === 0 && r % 2 === 1 ? "bg-cat-bonus/70" : (r + row) % 4 === 0 ? "bg-[#7d8697]" : "bg-[#4a515e]"}`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
