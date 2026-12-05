import { Button, SectionLabel, Segmented, Stat } from "../components/ui";
import { fmtMoney, SPEEDS, useGame } from "../store/gameStore";

/** Test & review panel v0 (Phase 1 WP4-T5): session, last spin + replay, speed, look. */
export function TestPanel() {
  const stats = useGame((s) => s.stats);
  const last = useGame((s) => s.last);
  const session = useGame((s) => s.session);
  const spinning = useGame((s) => s.spinning);
  const replaying = useGame((s) => s.replaying);
  const speed = useGame((s) => s.speed);
  const look = useGame((s) => s.look);
  const { replay, setSpeed, setLook, newSession } = useGame.getState();
  const rtp = stats.bet > 0 ? `${((stats.won / stats.bet) * 100).toFixed(1)}%` : "–";
  const hit = stats.hits > 0 ? `1 in ${(stats.spins / stats.hits).toFixed(1)}` : "–";

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-[18px]">
      <h3 className="text-xs font-semibold uppercase tracking-widest text-muted">Test & review</h3>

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
            <Stat label="Winning combos" value={last.wins.length} />
            <Button className="mt-2 w-full" onClick={() => void replay()} disabled={spinning}>
              {replaying ? "Replaying…" : "Replay last spin"}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-dim">Press Spin (or the space bar) to play.</p>
        )}
      </div>

      <div>
        <SectionLabel>Speed</SectionLabel>
        <Segmented
          label="Playback speed"
          value={speed}
          onChange={setSpeed}
          options={SPEEDS.map((s) => ({
            value: s,
            label: s === 0.25 ? "¼×" : s === 0.5 ? "½×" : `${s}×`,
          }))}
        />
        <p className="mt-2 text-xs text-dim">
          Slows or speeds every animation. Press Spin again mid-spin to hurry.
        </p>
      </div>

      <div>
        <SectionLabel>Placeholder look</SectionLabel>
        <Segmented
          label="Placeholder look"
          value={look}
          onChange={setLook}
          options={[
            { value: "greybox", label: "Greybox" },
            { value: "colour", label: "Colour-coded" },
          ]}
        />
      </div>

      <div>
        <SectionLabel>Session</SectionLabel>
        <div className="rounded-md border border-border bg-surface-2 p-3">
          <Stat label="Spins" value={<span data-testid="spin-count">{stats.spins}</span>} />
          <Stat label="Return so far" value={rtp} />
          <Stat label="Wins" value={hit} />
          <Stat label="Best win" value={`${stats.best.toFixed(2)}×`} />
          <Stat label="Session seed" value={session.sessionSeed} />
          <Button className="mt-2 w-full" onClick={newSession} disabled={spinning}>
            New session
          </Button>
        </div>
        <p className="mt-2 text-xs text-dim">Demo maths: short sessions swing a lot.</p>
      </div>

      <div className="mt-auto text-xs leading-relaxed text-dim">
        Cheats (force free spins, near miss, big win) and recording arrive in Phases 2–3.
      </div>
    </div>
  );
}
