import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Issue } from "@sgpt/schema";
import { useGame } from "../store/gameStore";

/** Studio UI kit (Phase 1 WP4-T2, extended in Phase 2). Styled with the Midnight Studio tokens. */

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between text-xs font-medium uppercase tracking-[0.06em] text-muted">
      <span>{children}</span>
      {right}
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

export function Hint({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  return (
    <div
      className={`rounded-sm border-l-[3px] bg-surface-2 px-3 py-2.5 text-sm leading-relaxed text-muted ${
        tone === "warn" ? "border-warning" : "border-accent"
      }`}
    >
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
  options: readonly { value: T; label: string; disabled?: boolean; title?: string }[];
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
          disabled={o.disabled}
          title={o.title}
          onClick={(e) => {
            onChange(o.value);
            e.currentTarget.blur();
          }}
          className={`min-w-0 flex-1 truncate rounded-[4px] px-1 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40 ${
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
      <span
        className={`text-right font-medium tabular-nums ${accent ? "text-accent" : "text-text"}`}
      >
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
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (v: number) => void;
  hint?: string;
}) {
  const id = useId();
  return (
    <div title={hint}>
      <div className="mb-1 flex justify-between gap-2 text-sm">
        <label htmlFor={id} className="text-text">
          {label}
        </label>
        <span className="shrink-0 tabular-nums text-accent">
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
  danger,
  small,
  className = "",
  title,
  testId,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  primary?: boolean;
  danger?: boolean;
  small?: boolean;
  className?: string;
  title?: string;
  testId?: string;
}) {
  return (
    <button
      title={title}
      disabled={disabled}
      data-testid={testId}
      onClick={(e) => {
        onClick?.();
        e.currentTarget.blur();
      }}
      className={`rounded-sm ${small ? "px-2.5 py-1 text-xs" : "px-3.5 py-2 text-sm"} transition disabled:cursor-not-allowed disabled:opacity-45 ${
        primary
          ? "bg-accent font-semibold text-accent-ink hover:bg-accent-strong"
          : danger
            ? "border border-danger/50 bg-danger/10 text-danger hover:bg-danger/20"
            : "border border-border bg-surface-2 text-text hover:border-accent/60"
      } ${className}`}
    >
      {children}
    </button>
  );
}

/** A labelled field with its validation messages underneath. */
export function Field({
  label,
  children,
  issues = [],
  hint,
  htmlFor,
}: {
  label: string;
  children: ReactNode;
  issues?: Issue[];
  hint?: string;
  htmlFor?: string;
}) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="mb-1.5 block text-xs font-medium uppercase tracking-[0.06em] text-muted"
      >
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-dim">{hint}</p>}
      <IssueLines issues={issues} />
    </div>
  );
}

export function IssueLines({ issues }: { issues: Issue[] }) {
  if (!issues.length) return null;
  return (
    <ul className="mt-1.5 flex flex-col gap-1">
      {issues.map((i, k) => (
        <li
          key={k}
          className={`text-xs leading-snug ${i.severity === "error" ? "text-danger" : "text-warning"}`}
        >
          {i.severity === "error" ? "●" : "▲"} {i.message}
        </li>
      ))}
    </ul>
  );
}

/** Issues whose path starts with `prefix`. */
export function useIssues(prefix: (string | number)[]): Issue[] {
  const issues = useGame((s) => s.issues);
  return issues.filter((i) => prefix.every((p, k) => i.path[k] === p));
}

const inputCls =
  "w-full rounded-sm border border-border bg-surface-2 px-2.5 py-2 text-[15px] text-text outline-none focus:border-accent";

export function TextInput({
  value,
  onChange,
  id,
  placeholder,
  maxLength,
  upper,
  testId,
}: {
  value: string;
  onChange: (v: string) => void;
  id?: string;
  placeholder?: string;
  maxLength?: number;
  upper?: boolean;
  testId?: string;
}) {
  const [v, setV] = useState(value);
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    setV(value);
  }
  return (
    <input
      id={id}
      data-testid={testId}
      className={inputCls}
      value={v}
      maxLength={maxLength}
      placeholder={placeholder}
      onChange={(e) => {
        const x = upper ? e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "") : e.target.value;
        setV(x);
      }}
      onBlur={() => v !== value && onChange(v)}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

/** Number input that commits on blur/Enter, so typing "1" then "5" doesn't apply "1" first. */
export function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  id,
  className = "",
  placeholder,
  allowEmpty,
  testId,
  label,
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  min?: number;
  max?: number;
  step?: number;
  id?: string;
  className?: string;
  placeholder?: string;
  allowEmpty?: boolean;
  testId?: string;
  label?: string;
}) {
  const [v, setV] = useState(value === undefined ? "" : String(value));
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    setV(value === undefined ? "" : String(value));
  }
  const commit = () => {
    if (v.trim() === "") {
      if (allowEmpty) onChange(undefined);
      else setV(value === undefined ? "" : String(value));
      return;
    }
    let n = Number(v);
    if (!Number.isFinite(n)) {
      setV(value === undefined ? "" : String(value));
      return;
    }
    if (min !== undefined) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(max, n);
    setV(String(n));
    if (n !== value) onChange(n);
  };
  return (
    <input
      id={id}
      aria-label={label}
      data-testid={testId}
      inputMode="decimal"
      className={`${inputCls} tabular-nums ${className}`}
      value={v}
      step={step}
      placeholder={placeholder}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
  testId,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
  testId?: string;
}) {
  return (
    <div
      className="flex items-center overflow-hidden rounded-sm border border-border bg-surface-2"
      data-testid={testId}
    >
      <button
        aria-label={`Fewer ${label}`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        className="grid size-10 place-items-center bg-surface-3 text-lg text-muted hover:text-text disabled:opacity-35"
      >
        −
      </button>
      <span className="flex-1 text-center text-lg font-semibold tabular-nums" aria-label={label}>
        {value}
      </span>
      <button
        aria-label={`More ${label}`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className="grid size-10 place-items-center bg-surface-3 text-lg text-muted hover:text-text disabled:opacity-35"
      >
        +
      </button>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-sm" title={hint}>
      <span>{label}</span>
      <button
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={(e) => {
          onChange(!checked);
          e.currentTarget.blur();
        }}
        className={`relative h-[22px] w-[38px] shrink-0 rounded-full transition ${checked ? "bg-accent" : "bg-surface-3"}`}
      >
        <span
          className={`absolute top-[3px] size-4 rounded-full transition-all ${checked ? "left-[19px] bg-accent-ink" : "left-[3px] bg-muted"}`}
        />
      </button>
    </label>
  );
}

export function Select<T extends string>({
  value,
  options,
  onChange,
  id,
  label,
}: {
  value: T;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  onChange: (v: T) => void;
  id?: string;
  label?: string;
}) {
  return (
    <select
      id={id}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className={inputCls}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Modal({
  title,
  children,
  onClose,
  wide,
  footer,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    ref.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-2xl outline-none ${wide ? "max-w-[960px]" : "max-w-[560px]"}`}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            aria-label="Close"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-sm text-muted hover:bg-surface-3 hover:text-text"
          >
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {footer && (
          <div className="flex justify-end gap-2 border-t border-border px-5 py-3">{footer}</div>
        )}
      </div>
    </div>
  );
}

/** Drop zone for images. Click to choose, or drag files onto it. */
export function DropZone({
  onFile,
  children,
  className = "",
  label,
}: {
  onFile: (f: File) => void;
  children: ReactNode;
  className?: string;
  label: string;
}) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files[0];
        if (f) onFile(f);
      }}
      className={`cursor-pointer rounded-md border border-dashed transition ${over ? "border-accent bg-accent/10" : "border-border hover:border-accent/60"} ${className}`}
    >
      <input
        ref={input}
        type="file"
        accept="image/png,image/webp,image/jpeg,image/gif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
      {children}
    </div>
  );
}
