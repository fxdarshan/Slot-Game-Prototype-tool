import { useState } from "react";
import { TEMPLATES } from "@sgpt/templates";
import { NAV_SECTIONS } from "./nav";
import { Stage } from "../components/Stage";
import { PanelBody } from "../panels/Panels";
import { TestPanel } from "../test-panel/TestPanel";
import { Timeline } from "../test-panel/Timeline";
import { useGame } from "../store/gameStore";

/** Studio layout (architecture.md §10.1). Phase 1: a playable greybox game in the centre. */
export function App() {
  const [active, setActive] = useState("spin");
  const section = NAV_SECTIONS.find((s) => s.id === active) ?? NAV_SECTIONS[0]!;
  const templateId = useGame((s) => s.templateId);
  const spinning = useGame((s) => s.spinning);

  return (
    <div className="grid h-full min-h-[640px] grid-cols-[64px_300px_minmax(0,1fr)_280px] grid-rows-[56px_minmax(0,1fr)_104px]">
      {/* Top bar */}
      <header className="col-span-full flex items-center gap-3 border-b border-border bg-surface px-4">
        <div className="flex items-center gap-2.5 font-semibold">
          <span className="grid size-7 place-items-center rounded-sm bg-gradient-to-br from-accent to-accent-2 text-xs font-extrabold text-accent-ink">
            SP
          </span>
          <span className="hidden lg:inline">Slot Prototype Studio</span>
        </div>
        <label className="sr-only" htmlFor="template">
          Template
        </label>
        <select
          id="template"
          value={templateId}
          disabled={spinning}
          onChange={(e) => useGame.getState().loadTemplate(e.target.value)}
          className="rounded-sm border border-border bg-surface-2 px-3 py-1.5 text-text"
        >
          {TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <span className="rounded-full bg-surface-3 px-2.5 py-1 text-xs text-muted">
          Phase 1 · greybox
        </span>
        <div className="flex-1" />
        <button
          className="rounded-sm border border-border bg-surface-2 px-3.5 py-2 text-muted opacity-60"
          disabled
          title="Phase 2"
        >
          Save
        </button>
        <button
          className="rounded-sm bg-accent px-3.5 py-2 font-semibold text-accent-ink opacity-50"
          disabled
          title="Phase 2"
        >
          Share / Export
        </button>
      </header>

      {/* Left rail */}
      <nav
        aria-label="Setup sections"
        className="row-span-2 flex flex-col items-center gap-1.5 border-r border-border bg-surface pt-2.5"
      >
        {NAV_SECTIONS.map((s) => (
          <button
            key={s.id}
            onClick={() => setActive(s.id)}
            aria-current={s.id === active ? "page" : undefined}
            className={`flex w-12 flex-col items-center gap-0.5 rounded-sm py-1.5 text-[10px] ${
              s.id === active ? "bg-surface-3 text-accent shadow-glow" : "text-dim hover:text-muted"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={s.icon} />
            </svg>
            {s.label}
          </button>
        ))}
      </nav>

      {/* Panel drawer */}
      <aside className="row-span-2 flex min-h-0 flex-col gap-4 overflow-y-auto border-r border-border bg-surface p-[18px]">
        <div>
          <h2 className="text-lg font-semibold">{section.label}</h2>
          <p className="mt-1 text-sm text-muted">{section.hint}</p>
        </div>
        <PanelBody section={section.id} />
      </aside>

      {/* Stage */}
      <main className="min-h-0 bg-stage">
        <Stage />
      </main>

      {/* Test panel */}
      <aside className="col-start-4 row-span-2 row-start-2 min-h-0 border-l border-border bg-surface">
        <TestPanel />
      </aside>

      {/* Timeline */}
      <footer className="col-start-3 row-start-3 border-t border-border bg-surface">
        <Timeline />
      </footer>
    </div>
  );
}
