import { useEffect, useRef, useState } from "react";
import { useGame } from "../store/gameStore";
import { Button, Modal, Segmented } from "../components/ui";
import {
  buildPlayableHtml,
  download,
  formatBytes,
  loadPlayerTemplate,
  playerAvailable,
  readSlotproj,
  safeName,
  writeSlotproj,
} from "../persistence/files";
import { sectionOf } from "../lib/edit";

/** Top bar: project, history, problems, save/open/export, help (architecture.md §10.1). */
export function TopBar({ onGoTo }: { onGoTo: (section: string) => void }) {
  const name = useGame((s) => s.draft.meta.name);
  const saveState = useGame((s) => s.saveState);
  const canUndo = useGame((s) => s.past.length > 0);
  const canRedo = useGame((s) => s.future.length > 0);
  const spinning = useGame((s) => s.spinning);
  const issues = useGame((s) => s.issues);
  const { undo, redo, setWizard } = useGame.getState();
  const [menu, setMenu] = useState(false);
  const [problems, setProblems] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [help, setHelp] = useState(false);
  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.length - errors;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (
        mod &&
        (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))
      ) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  return (
    <header className="col-span-full flex items-center gap-2.5 border-b border-border bg-surface px-4">
      <div className="flex items-center gap-2.5 font-semibold">
        <span className="grid size-7 place-items-center rounded-sm bg-gradient-to-br from-accent to-accent-2 text-sm font-extrabold text-accent-ink">
          M
        </span>
        <span className="hidden xl:inline">MockD</span>
      </div>
      <div className="relative">
        <button
          onClick={() => setMenu(!menu)}
          aria-expanded={menu}
          data-testid="project-menu"
          className="flex max-w-[260px] items-center gap-2 rounded-sm bg-surface-2 px-3 py-1.5 hover:bg-surface-3"
        >
          <span className="truncate" data-testid="project-name">
            {name}
          </span>
          <span className="text-xs text-muted">▾</span>
        </button>
        {menu && <ProjectMenu onClose={() => setMenu(false)} onExport={() => setExporting(true)} />}
      </div>
      <span className="hidden text-xs text-dim lg:inline" data-testid="save-state">
        {saveState === "saved"
          ? "Saved in this browser"
          : saveState === "saving"
            ? "Saving…"
            : saveState === "unsaved"
              ? "Unsaved changes"
              : "Browser storage is off — use Save file"}
      </span>
      <div className="flex-1" />
      <IconBtn label="Undo (Ctrl+Z)" disabled={!canUndo || spinning} onClick={undo}>
        ↶
      </IconBtn>
      <IconBtn label="Redo (Ctrl+Y)" disabled={!canRedo || spinning} onClick={redo}>
        ↷
      </IconBtn>
      <button
        onClick={() => setProblems(true)}
        data-testid="problems"
        className={`rounded-sm px-2.5 py-1.5 text-xs font-medium ${errors ? "bg-danger/15 text-danger" : warnings ? "bg-warning/15 text-warning" : "bg-success/10 text-success"}`}
      >
        {errors
          ? `${errors} problem${errors > 1 ? "s" : ""}`
          : warnings
            ? `${warnings} note${warnings > 1 ? "s" : ""}`
            : "All good"}
      </button>
      <IconBtn label="Help" onClick={() => setHelp(true)}>
        ?
      </IconBtn>
      <Button onClick={() => setWizard(true)} testId="new-game">
        New game
      </Button>
      <Button primary onClick={() => setExporting(true)} testId="export">
        Share / Export
      </Button>
      {problems && (
        <Modal title="Problems and notes" onClose={() => setProblems(false)}>
          {issues.length === 0 ? (
            <p className="text-sm text-muted">Nothing to fix. The game is valid.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {issues.map((i, k) => (
                <li key={k}>
                  <button
                    className="w-full rounded-sm border border-border bg-surface-2 px-3 py-2 text-left text-sm hover:border-accent"
                    onClick={() => {
                      onGoTo(sectionOf(i.path));
                      setProblems(false);
                    }}
                  >
                    <span className={i.severity === "error" ? "text-danger" : "text-warning"}>
                      {i.severity === "error" ? "Problem" : "Note"}
                    </span>{" "}
                    · {i.message}
                    <span className="ml-1 text-xs text-dim">→ {sectionOf(i.path)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {errors > 0 && (
            <p className="mt-3 text-xs text-dim">
              While there are problems, the stage keeps playing the last valid version.
            </p>
          )}
        </Modal>
      )}
      {exporting && <ExportDialog onClose={() => setExporting(false)} />}
      {help && <HelpDialog onClose={() => setHelp(false)} />}
    </header>
  );
}

function IconBtn({
  children,
  label,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-[34px] place-items-center rounded-sm border border-border bg-surface-2 text-muted hover:text-text disabled:opacity-35"
    >
      {children}
    </button>
  );
}

function ProjectMenu({ onClose, onExport }: { onClose: () => void; onExport: () => void }) {
  const recent = useGame((s) => s.recent);
  const projectId = useGame((s) => s.projectId);
  const { openProject, duplicate, loadConfig, setWizard } = useGame.getState();
  const file = useRef<HTMLInputElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [onClose]);
  const item = "block w-full rounded-sm px-3 py-2 text-left text-sm hover:bg-surface-3";
  return (
    <div
      ref={ref}
      className="absolute left-0 top-11 z-40 w-[300px] rounded-md border border-border bg-surface p-1.5 shadow-2xl"
      role="menu"
    >
      <button className={item} onClick={() => (setWizard(true), onClose())}>
        New game…
      </button>
      <button
        className={item}
        data-testid="save-file"
        onClick={async () => {
          const s = useGame.getState();
          download(
            `${safeName(s.draft.meta.name)}.slotproj`,
            await writeSlotproj(s.draft, s.assets),
          );
          onClose();
        }}
      >
        Save file (.slotproj)
      </button>
      <button className={item} onClick={() => file.current?.click()}>
        Open file…
      </button>
      <input
        ref={file}
        type="file"
        accept=".slotproj,application/zip"
        className="hidden"
        data-testid="open-file"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            const p = await readSlotproj(f);
            loadConfig(p.config, p.assets, { asNew: true });
          } catch (err) {
            useGame.setState({ message: (err as Error).message });
          }
          onClose();
        }}
      />
      <button className={item} onClick={() => (duplicate(), onClose())}>
        Duplicate as variation
      </button>
      <button className={item} onClick={() => (onExport(), onClose())}>
        Export playable HTML…
      </button>
      {recent.length > 0 && (
        <>
          <div className="mx-3 mb-1 mt-2 text-[11px] font-medium uppercase tracking-wider text-dim">
            Recent in this browser
          </div>
          <div className="max-h-56 overflow-y-auto">
            {recent.slice(0, 12).map((r) => (
              <button
                key={r.id}
                className={`${item} flex justify-between gap-2 ${r.id === projectId ? "text-accent" : ""}`}
                onClick={() => (void openProject(r.id), onClose())}
              >
                <span className="truncate">{r.name}</span>
                <span className="shrink-0 text-xs text-dim">
                  {new Date(r.updatedAt).toLocaleDateString()}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function ExportDialog({ onClose }: { onClose: () => void }) {
  const draft = useGame((s) => s.draft);
  const assets = useGame((s) => s.assets);
  const valid = useGame((s) => s.valid);
  const [mode, setMode] = useState<"reviewer" | "clean">("reviewer");
  const [template, setTemplate] = useState<string | null>(null);
  useEffect(() => {
    void loadPlayerTemplate().then(setTemplate);
  }, []);
  let html: string | null = null;
  let err: string | null = null;
  try {
    html = valid && template ? buildPlayableHtml(template, draft, assets, { mode }) : null;
  } catch (e) {
    err = (e as Error).message;
  }
  const size = html ? new Blob([html]).size : 0;
  return (
    <Modal
      title="Share a playable demo"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          <Button
            primary
            disabled={!html}
            testId="download-html"
            onClick={() => {
              if (!html) return;
              download(
                `${safeName(draft.meta.name)}.html`,
                new Blob([html], { type: "text/html" }),
              );
            }}
          >
            Download HTML
          </Button>
        </>
      }
    >
      <p className="mb-4 text-sm text-muted">
        One HTML file with the game and its art. It plays offline in any modern browser: email it,
        drop it in a shared folder, or host it anywhere.
      </p>
      <Segmented
        label="Version"
        value={mode}
        onChange={setMode}
        options={[
          { value: "reviewer", label: "Reviewer (with cheats and speed)" },
          { value: "clean", label: "Clean (players' view)" },
        ]}
      />
      <div className="mt-4 rounded-md border border-border bg-surface-2 p-3 text-sm">
        {!playerAvailable ? (
          <span className="text-warning">
            The player isn't built in this copy of MockD. Run `pnpm build`, then try again.
          </span>
        ) : !template ? (
          <span className="text-muted">Preparing…</span>
        ) : !valid ? (
          <span className="text-danger">
            Fix the problems first: exports always use a valid game.
          </span>
        ) : err ? (
          <span className="text-danger">{err}</span>
        ) : (
          <>
            <b>{safeName(draft.meta.name)}.html</b> · {formatBytes(size)} ·{" "}
            {Object.keys(assets).length} art file{Object.keys(assets).length === 1 ? "" : "s"}
          </>
        )}
      </div>
      <p className="mt-3 text-xs text-dim">Demo maths only: the file says so on screen.</p>
    </Modal>
  );
}

function HelpDialog({ onClose }: { onClose: () => void }) {
  const steps: [string, string][] = [
    [
      "Start",
      "New game → pick a template, set the grid and spin type. You land on a playable game.",
    ],
    [
      "Shape it",
      "Use the left panels: Grid, Symbols, Paytable, Maths (how often symbols appear), Spin (type and timings), Features (free spins), Look (wins, tiers, layout).",
    ],
    ["Play", "Spin or press Space; press again to hurry. Auto keeps spinning."],
    [
      "Review",
      "Right panel: force free spins, a near miss or a big win; replay the last spin; slow down to ¼×; pause; show safe areas.",
    ],
    [
      "Art",
      "Assets panel: drop images onto symbols, backgrounds, frame and logo. Sprite sheets for land and win states.",
    ],
    [
      "Keep and share",
      "Work saves itself in this browser. Project menu: Save file (.slotproj) to keep or hand over; Export playable HTML to share.",
    ],
    [
      "Undo",
      "Ctrl+Z / Ctrl+Y. The problems badge lists anything to fix; click one to jump to its panel.",
    ],
  ];
  return (
    <Modal title="Getting started with MockD" onClose={onClose}>
      <ol className="flex flex-col gap-3">
        {steps.map(([t, d], i) => (
          <li key={t} className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-accent-ink">
              {i + 1}
            </span>
            <span className="text-sm text-muted">
              <b className="text-text">{t}.</b> {d}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-xs text-dim">
        All maths in MockD is demo maths: an estimate, not certified.
      </p>
    </Modal>
  );
}
