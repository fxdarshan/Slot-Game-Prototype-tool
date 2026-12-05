import { useState, type ReactNode } from "react";
import type { AssetBinding } from "@sgpt/schema";
import { DropZone, Hint, NumberInput, SectionLabel } from "../components/ui";
import { SymbolIcon } from "../components/SymbolIcon";
import { useGame } from "../store/gameStore";
import { readImage } from "../persistence/files";

/**
 * Art swap (Phase 2 WP8). Drop a PNG/WebP/JPEG onto any slot: the stage updates at once.
 * Sprite sheets: set the frame count (and columns) for `land` and `win` states.
 */
export function AssetsPanel() {
  const d = useGame((s) => s.draft);
  const assets = useGame((s) => s.assets);
  const [error, setError] = useState<string | null>(null);
  const slots = [
    ...d.symbols.flatMap((s) => [`sym.${s.id}`, `sym.${s.id}.land`, `sym.${s.id}.win`]),
    "bg.base",
    ...(d.features.some((f) => f.type === "freeSpins") ? ["bg.freeSpins"] : []),
    "ui.frame",
    "ui.logo",
  ];
  const done = slots.filter((id) => assets[id]).length;
  return (
    <>
      <Hint>
        Drop art onto a slot, or click it to choose a file. <b className="text-text">{done}</b> of{" "}
        {slots.length} slots have art; the rest show placeholders.
      </Hint>
      {error && (
        <div role="alert" className="rounded-sm bg-danger/15 px-3 py-2 text-sm text-danger">
          {error}
        </div>
      )}
      <SectionLabel>Symbols</SectionLabel>
      {d.symbols.map((s) => (
        <div key={s.id} className="rounded-md border border-border bg-surface-2 p-2">
          <div className="mb-2 flex items-center gap-2 text-sm font-medium">
            <SymbolIcon def={s} look={d.presentation.look} size={24} />
            {s.id} <span className="text-xs font-normal text-muted">· {s.name}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <Slot
              id={`sym.${s.id}`}
              label="Image"
              onError={setError}
              placeholder={<SymbolIcon def={s} look={d.presentation.look} size={44} />}
            />
            <Slot id={`sym.${s.id}.land`} label="Land sheet" sheet onError={setError} />
            <Slot id={`sym.${s.id}.win`} label="Win sheet" sheet onError={setError} />
          </div>
        </div>
      ))}
      <SectionLabel>Backgrounds, frame and logo</SectionLabel>
      <div className="grid grid-cols-2 gap-1.5">
        <Slot id="bg.base" label="Background" onError={setError} wide />
        {d.features.some((f) => f.type === "freeSpins") && (
          <Slot id="bg.freeSpins" label="Free-spins background" onError={setError} wide />
        )}
        <Slot id="ui.frame" label="Reel frame" onError={setError} wide />
        <Slot id="ui.logo" label="Logo" onError={setError} wide />
      </div>
      <p className="text-xs text-dim">
        Large images are scaled to 2048 px. Art is saved with the project and included in exports.
      </p>
    </>
  );
}

function Slot({
  id,
  label,
  sheet,
  placeholder,
  onError,
  wide,
}: {
  id: string;
  label: string;
  sheet?: boolean;
  placeholder?: ReactNode;
  onError: (e: string | null) => void;
  wide?: boolean;
}) {
  const a = useGame((s) => s.assets[id]);
  const setAsset = useGame((s) => s.setAsset);
  const onFile = async (f: File) => {
    try {
      const b = await readImage(f);
      // Guess sprite sheets laid out in one row of square frames.
      if (sheet && b.width > b.height * 1.5) {
        const frames = Math.round(b.width / b.height);
        setAsset(id, { ...b, frames, cols: frames, fps: 12 });
      } else setAsset(id, b);
      onError(null);
    } catch (e) {
      onError((e as Error).message);
    }
  };
  const upd = (patch: Partial<AssetBinding>) => a && setAsset(id, { ...a, ...patch });
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <DropZone
        onFile={(f) => void onFile(f)}
        label={`${label} for ${id}`}
        className={`grid ${wide ? "h-20" : "h-16"} place-items-center overflow-hidden bg-surface`}
      >
        {a ? (
          <img
            src={a.src}
            alt={`${id} art`}
            className="max-h-full max-w-full object-contain"
            style={
              a.frames > 1
                ? {
                    objectPosition: "left",
                    objectFit: "cover",
                    width: `${100 * (a.cols ?? a.frames)}%`,
                    maxWidth: "none",
                  }
                : undefined
            }
          />
        ) : (
          (placeholder ?? (
            <span className="px-1 text-center text-[10px] text-dim">
              Drop {sheet ? "sheet" : "image"}
            </span>
          ))
        )}
      </DropZone>
      <div className="flex items-center justify-between gap-1">
        <span className="truncate text-[10px] text-muted" title={id}>
          {label}
        </span>
        {a && (
          <button
            className="text-[10px] text-danger hover:underline"
            onClick={() => setAsset(id, null)}
            title="Revert to placeholder"
          >
            Revert
          </button>
        )}
      </div>
      {a && sheet && (
        <div className="grid grid-cols-3 gap-1">
          <NumberInput
            label={`${id} frames`}
            className="px-1 py-1 text-xs"
            value={a.frames}
            min={1}
            max={256}
            onChange={(v) => v && upd({ frames: Math.round(v) })}
          />
          <NumberInput
            label={`${id} columns`}
            className="px-1 py-1 text-xs"
            value={a.cols ?? a.frames}
            min={1}
            max={256}
            onChange={(v) => v && upd({ cols: Math.round(v) })}
          />
          <NumberInput
            label={`${id} fps`}
            className="px-1 py-1 text-xs"
            value={a.fps}
            min={1}
            max={60}
            onChange={(v) => v && upd({ fps: v })}
          />
        </div>
      )}
    </div>
  );
}
