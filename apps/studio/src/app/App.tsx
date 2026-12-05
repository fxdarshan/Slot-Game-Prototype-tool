import { useEffect, useState } from "react";
import { NAV_SECTIONS } from "./nav";
import { TopBar } from "./TopBar";
import { Wizard } from "./Wizard";
import { Stage } from "../components/Stage";
import { PanelBody } from "../panels/Panels";
import { TestPanel } from "../test-panel/TestPanel";
import { Timeline } from "../test-panel/Timeline";
import { useGame } from "../store/gameStore";
import { sectionOf } from "../lib/edit";

/** Studio layout (architecture.md §10.1). Phase 2: every setup panel edits the live game. */
export function App() {
  const [active, setActive] = useState("grid");
  const section = NAV_SECTIONS.find((s) => s.id === active) ?? NAV_SECTIONS[0]!;
  const issues = useGame((s) => s.issues);
  const bySection = new Map<string, "error" | "warning">();
  for (const i of issues) {
    const k = sectionOf(i.path);
    if (bySection.get(k) !== "error") bySection.set(k, i.severity);
  }

  useEffect(() => {
    void useGame.getState().init();
  }, []);

  return (
    <div className="grid h-full min-h-[640px] grid-cols-[64px_320px_minmax(0,1fr)_280px] grid-rows-[56px_minmax(0,1fr)_104px]">
      <TopBar onGoTo={setActive} />

      {/* Left rail */}
      <nav
        aria-label="Setup sections"
        className="row-span-2 flex flex-col items-center gap-1.5 border-r border-border bg-surface pt-2.5"
      >
        {NAV_SECTIONS.map((s) => {
          const mark = bySection.get(s.id);
          return (
            <button
              key={s.id}
              onClick={() => setActive(s.id)}
              aria-current={s.id === active ? "page" : undefined}
              className={`relative flex w-12 flex-col items-center gap-0.5 rounded-sm py-1.5 text-[10px] ${
                s.id === active
                  ? "bg-surface-3 text-accent shadow-glow"
                  : "text-dim hover:text-muted"
              }`}
            >
              {mark && (
                <span
                  className={`absolute right-1.5 top-1 size-2 rounded-full ${mark === "error" ? "bg-danger" : "bg-warning"}`}
                  aria-label={mark === "error" ? "has problems" : "has notes"}
                />
              )}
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
          );
        })}
      </nav>

      {/* Panel drawer */}
      <aside
        className="row-span-2 flex min-h-0 flex-col gap-4 overflow-y-auto border-r border-border bg-surface p-[18px]"
        data-testid="panel"
      >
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
      <Wizard />
    </div>
  );
}
