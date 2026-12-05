import { useEffect, useRef, useState } from "react";
import { createPresenter } from "@sgpt/presenter";
import { useGame } from "../store/gameStore";
import { Hud } from "./Hud";

/** The live game stage: mounts a presenter for the current game and the HUD over it. */
export function Stage() {
  const host = useRef<HTMLDivElement>(null);
  const game = useGame((s) => s.game);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let cancelled = false;
    let destroy: (() => void) | null = null;
    const st = useGame.getState();
    createPresenter(el, game, {
      timing: st.timing,
      look: st.look,
      onWinCount: (v) => useGame.getState().setWinShown(v),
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
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
      useGame.getState().attachPresenter(null);
      destroy?.();
    };
  }, [game]);

  return (
    <div className="relative flex h-full flex-col" data-testid="stage">
      <div
        ref={host}
        className="relative min-h-0 flex-1 overflow-hidden"
        data-testid="stage-canvas"
      />
      {error && (
        <div className="absolute inset-0 grid place-items-center p-8 text-center text-sm text-danger">
          The game stage couldn't start: {error}. WebGL may be turned off in this browser.
        </div>
      )}
      <Hud />
    </div>
  );
}
