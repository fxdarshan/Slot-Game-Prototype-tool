import type { ReactNode } from "react";

/** Studio UI kit v1 (Phase 1 WP4-T2). Styled with the Direction A tokens. */

export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div className="mb-2 text-xs font-medium uppercase tracking-[0.06em] text-muted">
      {children}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-md border border-border bg-surface-2 p-3 ${className}`}>
      {children}
    </div>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-sm border-l-[3px] border-accent bg-surface-2 px-3 py-2.5 text-sm leading-relaxed text-muted">
      {children}
    </div>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex gap-[3px] rounded-sm border border-border bg-surface-2 p-[3px]"
    >
      {options.map((o) => (
        <button
          key={String(o.value)}
          role="radio"
          aria-checked={o.value === value}
          onClick={(e) => {
            onChange(o.value);
            e.currentTarget.blur();
          }}
          className={`flex-1 rounded-[4px] px-1 py-2 text-sm ${
            o.value === value
              ? "bg-accent font-semibold text-accent-ink"
              : "text-muted hover:text-text"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: ReactNode;
  accent?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-sm">
      <span className="text-muted">{label}</span>
      <span className={`font-medium tabular-nums ${accent ? "text-accent" : "text-text"}`}>
        {value}
      </span>
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  const id = `sl-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <label htmlFor={id} className="text-text">
          {label}
        </label>
        <span className="tabular-nums text-accent">
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--color-accent)]"
      />
    </div>
  );
}

export function Button({
  children,
  onClick,
  disabled,
  primary,
  className = "",
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  primary?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <button
      title={title}
      disabled={disabled}
      onClick={(e) => {
        onClick?.();
        e.currentTarget.blur();
      }}
      className={`rounded-sm px-3.5 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-45 ${
        primary
          ? "bg-accent font-semibold text-accent-ink hover:bg-accent-strong"
          : "border border-border bg-surface-2 text-text hover:border-accent/60"
      } ${className}`}
    >
      {children}
    </button>
  );
}
