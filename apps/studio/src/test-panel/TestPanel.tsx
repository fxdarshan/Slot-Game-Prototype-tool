import { useState } from "react";
import { getModule } from "@sgpt/features";
import { Button, SectionLabel, Segmented, Stat, Toggle } from "../components/ui";
import { fmtMoney, SPEEDS, useGame } from "../store/gameStore";
import { GridPainter } from "./GridPainter";

/** Test & review panel (Phase 2 WP9): cheats, replay, speed, pause, overlays, session. */
export function TestPanel() {
  const stats = useGame((s) => s.stats);
  const last = useGame((s) => s.last);
  const session = useGame((s) => s.session);
  const spinning = useGame((s) => s.spinning);
  const replaying = useGame((s) => s.replaying);
  const searching = useGame((s) => s.searching);
  const speed = useGame((s) => s.speed);
  const paused = useGame((s) => s.paused);
  const overlays = useGame((s) => s.overlays);
  const game = useGame((s) => s.game);
  const features = useGame((s) => s.features);
  const ready = useGame((s) => s.presenter !== null);
  const { replay, setSpeed, setPaused, setOverlays, newSession, forceFeature, nearMiss, forceWin } =
    useGame.getState();
  const [painter, setPainter] = useState(false);
  const busy = spinning || !!searching || !ready;
  const tiers = useGame((s) => s.draft.presentation.winTiers);
  const rtp = stats.bet > 0 ? `${((stats.won / stats.bet) * 100).toFixed(1)}%` : "–";
  const hit = stats.hits > 0 ? `1 in ${(stats.spins / stats.hits).toFixed(1)}` : "–";

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-[18px]">
      <h3 className="text-xs font-semibold uppercase tracking-widest text-muted">Test & review</h3>

      <div>
        <SectionLabel>Force an outcome</SectionLabel>
        <div className="flex flex-col gap-1.5">
          {game.config.features
            .filter((f) => f.enabled)
            .flatMap((f) => {
              const m = getModule(f.type);
              return (m?.cheats ?? []).map((c) => (
                <CheatButton
                  key={`${f.id}.${c.id}`}
                  colour="bg-cat-freespins"
                  disabled={busy}
                  title={c.description}
                  testId={`cheat-${f.id}-${c.id}`}
                  onClick={() => void forceFeature(f.id, c.id)}
                >
                  {c.label}
                </CheatButton>
              ));
            })}
          <CheatButton
            colour="bg-cat-core"
            disabled={busy || !features.some((f) => f.anticipation)}
            title="One trigger symbol short: anticipation, then no feature"
            testId="cheat-near-miss"
            onClick={() => void nearMiss()}
          >
            Near miss
          </CheatButton>
          <CheatButton
            colour="bg-cat-jackpot"
            disabled={busy}
            title={`A round paying ${tiers.big.x}× to ${tiers.mega.x}× the bet`}
            testId="cheat-big-win"
            onClick={() => void forceWin(tiers.big.x, tiers.mega.x, "Big win")}
          >
            Big win ({tiers.big.x}–{tiers.mega.x}×)
          </CheatButton>
          <CheatButton
            colour="bg-cat-jackpot"
            disabled={busy}
            title={`A round paying ${tiers.mega.x}× or more`}
            onClick={() => void forceWin(tiers.mega.x, Infinity, "Mega win")}
          >
            Mega win ({tiers.mega.x}×+)
          </CheatButton>
          <CheatButton
            colour="bg-cat-bonus"
            disabled={busy}
            title="Choose every symbol, then spin"
            testId="cheat-paint"
            onClick={() => setPainter(true)}
          >
            Paint a grid…
          </CheatButton>
        </div>
      </div>

      <div>
        <SectionLabel>Last spin</SectionLabel>
        {last ? (
          <div className="rounded-md border border-border bg-surface-2 p-3">
            <Stat label="Seed" value={<span data-testid="last-seed">{last.seed}</span>} />
            <Stat
              label="Win"
              value={`${fmtMoney(last.totalWin)} · ${last.x.toFixed(2)}×`}
              accent={last.totalWin > 0}
            />
            {last.feature && (
              <Stat
                label={last.feature.title.toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}
                value={`${last.feature.spins.length} spins · ${fmtMoney(last.feature.totalWin)}`}
              />
            )}
            <Stat label="Winning combos" value={last.base.wins.length} />
            <Button className="mt-2 w-full" onClick={() => void replay()} disabled={busy}>
              {replaying ? "Replaying…" : "Replay last spin"}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-dim">Press Spin (or the space bar) to play.</p>
        )}
      </div>

      <div>
        <SectionLabel right={<Toggle label="Pause" checked={paused} onChange={setPaused} />}>
          Speed
        </SectionLabel>
        <Segmented
          label="Playback speed"
          value={speed}
          onChange={setSpeed}
          options={SPEEDS.map((s) => ({
            value: s,
            label: s === 0.25 ? "¼×" : s === 0.5 ? "½×" : s === 4 ? "Turbo" : `${s}×`,
          }))}
        />
        <p className="mt-2 text-xs text-dim">
          Slows or speeds every animation. Press Spin again mid-spin to hurry.
        </p>
      </div>

      <div className="flex flex-col gap-2.5">
        <SectionLabel>Overlays</SectionLabel>
        <Toggle
          label="Safe areas (90% / 80%)"
          checked={overlays.safeArea}
          onChange={(v) => setOverlays({ safeArea: v })}
        />
        <Toggle
          label="Phone screen (19.5:9)"
          checked={overlays.device === "phone"}
          onChange={(v) => setOverlays({ device: v ? "phone" : "none" })}
        />
      </div>

      <div>
        <SectionLabel>Session</SectionLabel>
        <div className="rounded-md border border-border bg-surface-2 p-3">
          <Stat label="Spins" value={<span data-testid="spin-count">{stats.spins}</span>} />
          <Stat label="Return so far" value={rtp} />
          <Stat label="Wins" value={hit} />
          <Stat label="Features" value={stats.features} />
          <Stat label="Best win" value={`${stats.best.toFixed(2)}×`} />
          <Stat label="Session seed" value={session.sessionSeed} />
          <Button className="mt-2 w-full" onClick={newSession} disabled={spinning}>
            New session
          </Button>
        </div>
        <p className="mt-2 text-xs text-dim">Demo maths: short sessions swing a lot.</p>
      </div>
      {painter && <GridPainter onClose={() => setPainter(false)} />}
    </div>
  );
}

function CheatButton({
  children,
  onClick,
  disabled,
  colour,
  title,
  testId,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  colour: string;
  title?: string;
  testId?: string;
}) {
  return (
    <button
      title={title}
      disabled={disabled}
      data-testid={testId}
      onClick={(e) => {
        onClick();
        e.currentTarget.blur();
      }}
      className="flex items-center gap-2.5 rounded-sm border border-border bg-surface-2 px-3 py-2 text-left text-sm hover:border-accent/60 disabled:cursor-not-allowed disabled:opacity-45"
    >
      <span className={`size-2.5 shrink-0 rounded-full ${colour}`} />
      {children}
    </button>
  );
}
