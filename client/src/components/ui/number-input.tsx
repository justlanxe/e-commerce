import * as React from "react";

export type NumberInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "defaultValue" | "onChange" | "min" | "max"
> & {
  value: number | null | undefined;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Round to a whole number on commit. */
  integer?: boolean;
  /** Committed when the field is left empty or unparseable. Defaults to the
   *  last committed value, so clearing and leaving the field is a no-op. */
  fallback?: number;
};

const clamp = (n: number, min?: number, max?: number) => {
  let out = n;
  if (min !== undefined) out = Math.max(min, out);
  if (max !== undefined) out = Math.min(max, out);
  return out;
};

/**
 * Number field that lets the user type freely.
 *
 * A plain controlled `<input type="number">` whose onChange clamps or
 * coerces (`Math.max(min, Number(v))`, `parseInt(v) || 0`) rewrites the field
 * on every keystroke: clearing it snaps to the minimum and typing "12" with
 * min 10 becomes "10" after the first digit. This keeps the raw text while
 * focused, forwards in-range values live (so previews still update as you
 * type), and only clamps / falls back when the field is blurred.
 */
const NumberInput = React.forwardRef<HTMLInputElement, NumberInputProps>(
  ({ value, onValueChange, min, max, integer, fallback, onFocus, onBlur, onKeyDown, ...props }, ref) => {
    const [draft, setDraft] = React.useState<string | null>(null);

    const parse = (raw: string) => {
      if (raw.trim() === "") return null;
      const n = Number(raw);
      return Number.isFinite(n) ? n : null;
    };

    const commit = () => {
      if (draft === null) return;
      const parsed = parse(draft);
      const base = parsed ?? fallback ?? value ?? min ?? 0;
      const next = clamp(integer ? Math.round(base) : base, min, max);
      setDraft(null);
      if (next !== value) onValueChange(next);
    };

    const display =
      draft ?? (value === null || value === undefined || Number.isNaN(value) ? "" : String(value));

    return (
      <input
        {...props}
        ref={ref}
        type="number"
        min={min}
        max={max}
        value={display}
        onFocus={(e) => {
          setDraft(display);
          onFocus?.(e);
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          const parsed = parse(raw);
          if (
            parsed !== null &&
            (!integer || Number.isInteger(parsed)) &&
            clamp(parsed, min, max) === parsed
          ) {
            onValueChange(parsed);
          }
        }}
        onBlur={(e) => {
          commit();
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          onKeyDown?.(e);
        }}
      />
    );
  },
);

NumberInput.displayName = "NumberInput";

export { NumberInput };
export default NumberInput;
