import { useEffect, useRef, useState } from "react";
import { createPresenter } from "@sgpt/presenter";
import { useGame } from "../store/gameStore";
import { Hud } from "./Hud";

/**
 * The live game stage. A new presenter is made when the game's structure, layout or preview
 * orientation changes; timings, looks and art are applied to the running one.
 */
export function Stage() {
  const host = useRef<HTMLDivElement>(null);
  const game = useGame((s) => s.game);
  const orientation = useGame((s) => s.orientation);
  const features = useGame((s) => s.features);
  const status = useGame((s) => s.status);
  const searching = useGame((s) => s.searching);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let cancelled = false;
    let destroy: (() => void) | null = null;
    const st = useGame.getState();
    createPresenter(el, game, {
      presentation: st.draft.presentation,
      orientation,
      anticipation: features.find((f) => f.anticipation)?.anticipation,
      assets: st.loadedAssets,
      onWinCount: (v) => useGame.getState().setWinShown(v),
      onStatus: (s) => useGame.getState().setStatus(s),
    })
      .then((p) => {
        if (cancelled) {
          p.destroy();
          return;
        }
        destroy = () => p.destroy();
        p.showGrid(useGame.getState().initialGrid());
        useGame.getState().attachPresenter(p);
        setError(null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
      if (useGame.getState().presenter) useGame.getState().attachPresenter(null);
      destroy?.();
    };
  }, [game, orientation, features]);

  return (
    <div className="relative flex h-full flex-col" data-testid="stage">
      <div
        ref={host}
        className="relative min-h-0 flex-1 overflow-hidden"
        data-testid="stage-canvas"
      />
      {(status || searching) && (
        <div
          className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-surface/90 px-3 py-1 text-xs font-medium text-cat-freespins ring-1 ring-cat-freespins/40"
          data-testid="stage-status"
        >
          {searching ?? status}
        </div>
      )}
      {error && (
        <div className="absolute inset-0 grid place-items-center p-8 text-center text-sm text-danger">
          The game stage couldn't start: {error}. WebGL may be turned off in this browser.
        </div>
      )}
      <Hud />
    </div>
  );
}
