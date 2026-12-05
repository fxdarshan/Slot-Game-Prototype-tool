import { useGame } from "../store/gameStore";

const COLOURS: Record<string, string> = {
  spin: "#94A3B8",
  stop: "#7C8CFF",
  win: "#3DD6F5",
  anticipation: "#A78BFA",
  tumble: "#F472B6",
  feature: "#38BDF8",
  tier: "#FACC15",
  cycle: "#34D399",
  idle: "#5D6880",
};

/** Event timeline strip: one block per phase of the last spin, with durations (architecture.md §9.1). */
export function Timeline() {
  const plan = useGame((s) => s.plan);
  const planKey = useGame((s) => s.planKey);
  const speed = useGame((s) => s.speed);
  const last = useGame((s) => s.last);
  const replaying = useGame((s) => s.replaying);

  if (!plan) {
    return (
      <div className="flex h-full flex-col gap-2 px-4 py-3">
        <div className="flex justify-between text-xs text-muted">
          <span>Event timeline</span>
          <span>No spins yet</span>
        </div>
        <div className="grid h-11 place-items-center rounded-sm border border-dashed border-border text-xs text-dim">
          Each phase of a spin appears here with its duration.
        </div>
      </div>
    );
  }
  const total = plan.readyMs;
  return (
    <div className="flex h-full flex-col gap-2 px-4 py-3" data-testid="timeline">
      <div className="flex justify-between text-xs text-muted">
        <span>
          Event timeline · {replaying ? "replay" : "last spin"} · seed {last?.seed}
        </span>
        <span className="tabular-nums">
          Ready after {(total / speed / 1000).toFixed(2)} s
          {speed !== 1 ? ` at ${speed}× · ${(total / 1000).toFixed(2)} s at 1×` : ""}
        </span>
      </div>
      <div className="flex h-11 gap-[3px]">
        {plan.segments.map((s) => (
          <div
            key={s.id}
            title={`${s.label} · ${s.detail}`}
            style={{ flexGrow: Math.max(s.durationMs, total * 0.08), background: COLOURS[s.kind] }}
            className={`flex min-w-0 flex-col justify-center overflow-hidden rounded-sm px-2 text-bg ${s.loops ? "opacity-70" : ""}`}
          >
            <span className="truncate text-[11px] font-semibold">{s.label}</span>
            <span className="truncate text-[10px] opacity-75">{s.detail}</span>
          </div>
        ))}
      </div>
      <div className="relative h-1 overflow-hidden rounded bg-surface-3">
        <div
          key={planKey}
          className="absolute inset-y-0 left-0 rounded bg-accent"
          style={{ animation: `sgpt-playhead ${total / speed}ms linear forwards` }}
        />
      </div>
      <style>{`@keyframes sgpt-playhead{from{width:0}to{width:100%}}`}</style>
    </div>
  );
}
