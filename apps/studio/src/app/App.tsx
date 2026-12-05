import { useState } from "react";
import { NAV_SECTIONS } from "./nav";

/**
 * Phase 0 studio shell: the final layout (architecture.md §10.1) with no working panels yet.
 * Phase 1 puts a playable greybox game on the stage.
 */
export function App() {
  const [active, setActive] = useState("grid");
  const section = NAV_SECTIONS.find((s) => s.id === active) ?? NAV_SECTIONS[0]!;

  return (
    <div className="grid h-full grid-cols-[64px_300px_1fr_280px] grid-rows-[56px_1fr_112px]">
      {/* Top bar */}
      <header className="col-span-full flex items-center gap-3 border-b border-border bg-surface px-4">
        <div className="flex items-center gap-2.5 font-semibold">
          <span className="grid size-7 place-items-center rounded-sm bg-gradient-to-br from-accent to-accent-2 text-xs font-extrabold text-accent-ink">
            SP
          </span>
          Slot Prototype Studio
        </div>
        <span className="rounded-sm bg-surface-2 px-3 py-1.5">Untitled game</span>
        <span className="rounded-full bg-surface-3 px-2.5 py-1 text-xs text-muted">
          Phase 0 · shell
        </span>
        <div className="flex-1" />
        <button
          className="rounded-sm border border-border bg-surface-2 px-3.5 py-2 text-muted"
          disabled
        >
          Save
        </button>
        <button
          className="rounded-sm bg-accent px-3.5 py-2 font-semibold text-accent-ink opacity-60"
          disabled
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
      <aside className="row-span-2 flex flex-col gap-4 border-r border-border bg-surface p-[18px]">
        <div>
          <h2 className="text-lg font-semibold">{section.label}</h2>
          <p className="mt-1 text-sm text-muted">{section.hint}</p>
        </div>
        <div className="rounded-sm border-l-[3px] border-accent bg-surface-2 px-3 py-2.5 text-sm leading-relaxed text-muted">
          This panel arrives in Phase {section.phase}. See{" "}
          <b className="text-text">docs/implementation_plan.md</b>.
        </div>
      </aside>

      {/* Stage */}
      <main
        className="relative flex flex-col items-center justify-center gap-4 bg-stage"
        data-testid="stage"
      >
        <span className="absolute left-3.5 top-3 text-xs text-dim">
          Live game · 1920×1080 · Greybox look
        </span>
        <div className="flex aspect-video w-[min(640px,80%)] items-center justify-center rounded-sm border border-dashed border-[#3b4252] bg-[repeating-linear-gradient(45deg,#1a1f29_0_14px,#161a22_14px_28px)]">
          <div className="rounded-[10px] border-2 border-[#4a5263] bg-[#232833] p-2.5">
            <div className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 15 }, (_, i) => (
                <div
                  key={i}
                  className="size-14 rounded-lg border-2 border-[#2b313b] bg-[#4a515e]"
                />
              ))}
            </div>
          </div>
        </div>
        <p className="text-sm text-muted">The playable game appears here in Phase 1.</p>
      </main>

      {/* Test panel */}
      <aside className="col-start-4 row-span-2 row-start-2 flex flex-col gap-4 border-l border-border bg-surface p-[18px]">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-muted">
          Test & review
        </h3>
        <p className="text-sm text-dim">
          Cheats, speed, overlays and recording arrive in Phases 1–3.
        </p>
      </aside>

      {/* Timeline */}
      <footer className="col-start-3 row-start-3 flex flex-col gap-2 border-t border-border bg-surface px-4 py-3">
        <div className="flex justify-between text-xs text-muted">
          <span>Event timeline</span>
          <span>No spins yet</span>
        </div>
        <div className="h-11 rounded-sm border border-dashed border-border" />
      </footer>
    </div>
  );
}
