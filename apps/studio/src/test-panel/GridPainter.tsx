import { useState } from "react";
import { Button, Modal } from "../components/ui";
import { SymbolIcon } from "../components/SymbolIcon";
import { useGame } from "../store/gameStore";

/** Cheat: paint every cell, then spin that exact grid (architecture.md §7.7, "force grid"). */
export function GridPainter({ onClose }: { onClose: () => void }) {
  const game = useGame((s) => s.game);
  const look = useGame((s) => s.draft.presentation.look);
  const [brush, setBrush] = useState(game.symbols[0]!.id);
  const [grid, setGrid] = useState<string[][]>(
    () => useGame.getState().last?.base.grid ?? useGame.getState().initialGrid(),
  );
  const byId = new Map(game.symbols.map((s) => [s.id, s]));
  const paint = (r: number, row: number) =>
    setGrid((g) => g.map((col, i) => (i === r ? col.map((s, j) => (j === row ? brush : s)) : col)));
  return (
    <Modal
      title="Paint a grid"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            primary
            testId="spin-painted"
            onClick={() => {
              onClose();
              void useGame.getState().spin({ forcedGrid: grid });
            }}
          >
            Spin this grid
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted">
        Pick a symbol, then click cells to paint them. Everything after the grid lands — wins,
        tumbles, features — plays out normally.
      </p>
      <div className="mb-4 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Brush">
        {game.symbols.map((s) => (
          <button
            key={s.id}
            role="radio"
            aria-checked={brush === s.id}
            aria-label={s.id}
            onClick={() => setBrush(s.id)}
            className={`rounded-md p-1 ${brush === s.id ? "bg-accent/25 ring-2 ring-accent" : "hover:bg-surface-3"}`}
          >
            <SymbolIcon def={s} look={look} size={36} />
          </button>
        ))}
      </div>
      <div className="mx-auto flex w-fit items-center gap-1.5 rounded-lg border-2 border-[#4a5263] bg-[#232833] p-2">
        {grid.map((col, r) => (
          <div key={r} className="flex flex-col gap-1.5">
            {col.map((id, row) => (
              <button
                key={row}
                aria-label={`Reel ${r + 1} row ${row + 1}: ${id}`}
                onClick={() => paint(r, row)}
                className="rounded-md hover:ring-2 hover:ring-accent"
              >
                {byId.get(id) && (
                  <SymbolIcon def={byId.get(id)!} look={look} size={game.reels > 6 ? 44 : 54} />
                )}
              </button>
            ))}
          </div>
        ))}
      </div>
    </Modal>
  );
}
