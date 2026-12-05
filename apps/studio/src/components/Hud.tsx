import { useEffect } from "react";
import { fmtMoney, useGame } from "../store/gameStore";

/** Player HUD under the stage: balance, bet, spin, win, auto. Space spins; press again to hurry. */
export function Hud() {
  const balance = useGame((s) => s.balance);
  const bet = useGame((s) => s.game.config.bet.levels[s.betIndex] ?? s.game.config.bet.levels[0]!);
  const betIndex = useGame((s) => s.betIndex);
  const levels = useGame((s) => s.game.config.bet.levels.length);
  const spinning = useGame((s) => s.spinning);
  const auto = useGame((s) => s.auto);
  const win = useGame((s) => s.winShown);
  const message = useGame((s) => s.message);
  const ready = useGame((s) => s.presenter !== null);
  const { spin, changeBet, toggleAuto, dismissMessage } = useGame.getState();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const t = e.target as HTMLElement | null;
      if (t && (["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName) || t.closest("[role=dialog]")))
        return;
      e.preventDefault();
      if (!e.repeat) void useGame.getState().spin();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative border-t border-border bg-surface/80 px-5 py-3">
      {message && (
        <div
          role="status"
          className="absolute -top-12 left-1/2 z-10 flex max-w-[90%] -translate-x-1/2 items-center gap-3 rounded-sm bg-warning px-3 py-1.5 text-sm font-medium text-bg"
        >
          <span>{message}</span>
          <button
            aria-label="Dismiss"
            onClick={dismissMessage}
            className="opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}
      <div className="mx-auto flex max-w-[720px] items-center justify-between gap-4">
        <Readout label="Balance" value={fmtMoney(balance)} testId="balance" />
        <div className="flex items-center gap-2">
          <StepBtn
            label="Lower bet"
            onClick={() => changeBet(-1)}
            disabled={spinning || betIndex === 0}
          >
            −
          </StepBtn>
          <Readout label="Bet" value={fmtMoney(bet)} testId="bet" center />
          <StepBtn
            label="Raise bet"
            onClick={() => changeBet(1)}
            disabled={spinning || betIndex === levels - 1}
          >
            +
          </StepBtn>
        </div>
        <button
          aria-label={spinning ? "Hurry" : "Spin"}
          data-testid="spin-button"
          title="Space"
          disabled={!ready}
          onClick={(e) => {
            void spin();
            e.currentTarget.blur();
          }}
          className={`grid size-16 shrink-0 place-items-center rounded-full bg-accent text-2xl text-accent-ink shadow-glow transition hover:bg-accent-strong disabled:opacity-40 ${
            spinning ? "scale-95" : ""
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            className={`size-7 ${spinning ? "animate-spin" : ""}`}
            fill="none"
            stroke="currentColor"
            strokeWidth={2.4}
            strokeLinecap="round"
          >
            <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" />
          </svg>
        </button>
        <Readout label="Win" value={fmtMoney(win)} testId="win" accent={win > 0} />
        <button
          onClick={(e) => {
            toggleAuto();
            e.currentTarget.blur();
          }}
          aria-pressed={auto}
          data-testid="auto-button"
          className={`w-16 rounded-sm border px-2 py-2 text-sm ${
            auto
              ? "border-accent bg-accent/15 text-accent"
              : "border-border bg-surface-2 text-muted hover:text-text"
          }`}
        >
          Auto
        </button>
      </div>
    </div>
  );
}

function Readout({
  label,
  value,
  accent,
  center,
  testId,
}: {
  label: string;
  value: string;
  accent?: boolean;
  center?: boolean;
  testId: string;
}) {
  return (
    <div className={`min-w-[88px] ${center ? "text-center" : ""}`}>
      <div className="text-xs text-muted">{label}</div>
      <div
        data-testid={testId}
        className={`text-lg font-semibold tabular-nums ${accent ? "text-accent" : "text-text"}`}
      >
        {value}
      </div>
    </div>
  );
}

function StepBtn({
  children,
  onClick,
  disabled,
  label,
}: {
  children: string;
  onClick: () => void;
  disabled: boolean;
  label: string;
}) {
  return (
    <button
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        onClick();
        e.currentTarget.blur();
      }}
      className="grid size-9 place-items-center rounded-sm border border-border bg-surface-3 text-lg text-muted hover:text-text disabled:opacity-35"
    >
      {children}
    </button>
  );
}
