import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "../ui/button";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type TourPlacement = "top" | "bottom" | "center";

export interface TourStep {
  id: string;
  /** data-tour attribute value of the element(s) to spotlight; undefined => centered card, no cutout.
   *  When several elements share the attribute (e.g. every design zone), all of them are highlighted. */
  target?: string;
  title: string;
  body: string;
  /** Preferred tooltip placement; defaults to auto (below when target sits in the top half of the viewport) */
  placement?: TourPlacement;
  /** When the target matches several elements, cut one combined hole around all of them instead of one hole each */
  mergeTargets?: boolean;
  /** Runs when the step activates, before measuring (e.g. expand a collapsed panel) */
  onBeforeStep?: () => void;
}

interface SpotlightTourProps {
  steps: TourStep[];
  /** completed=true when the user finished the last step, false on skip/Esc */
  onClose: (completed: boolean) => void;
}

interface SpotRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const SPOTLIGHT_PADDING = 8;
const TOOLTIP_GAP = 12;
const EDGE_MARGIN = 12;
const MORPH_TRANSITION = "all 300ms cubic-bezier(0.16,1,0.3,1)";

function findTargetRects(target?: string): SpotRect[] {
  if (!target) return [];
  const rects: SpotRect[] = [];
  document.querySelectorAll(`[data-tour="${target}"]`).forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width >= 2 && r.height >= 2) {
      rects.push({ top: r.top, left: r.left, width: r.width, height: r.height });
    }
  });
  return rects;
}

function unionOf(rects: SpotRect[]): SpotRect {
  const top = Math.min(...rects.map((r) => r.top));
  const left = Math.min(...rects.map((r) => r.left));
  const right = Math.max(...rects.map((r) => r.left + r.width));
  const bottom = Math.max(...rects.map((r) => r.top + r.height));
  return { top, left, width: right - left, height: bottom - top };
}

function pad(r: SpotRect): SpotRect {
  return {
    top: r.top - SPOTLIGHT_PADDING,
    left: r.left - SPOTLIGHT_PADDING,
    width: r.width + SPOTLIGHT_PADDING * 2,
    height: r.height + SPOTLIGHT_PADDING * 2,
  };
}

// ---------------------------------------------------------------------------
// SpotlightTour — dims the screen, highlights the current step's element(s)
// with a tooltip. Blocks interaction with the underlying UI while open.
// ---------------------------------------------------------------------------

export function SpotlightTour({ steps, onClose }: SpotlightTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [rects, setRects] = useState<SpotRect[]>([]);
  const directionRef = useRef<1 | -1>(1);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const step = steps[stepIndex] as TourStep | undefined;

  const advance = useCallback(
    (direction: 1 | -1) => {
      directionRef.current = direction;
      const next = stepIndex + direction;
      if (next >= steps.length) {
        onCloseRef.current(true);
        return;
      }
      setStepIndex(Math.max(0, next));
    },
    [stepIndex, steps.length],
  );

  // If a step's target is missing or hidden when it activates, silently keep
  // moving in the direction of travel; close if we run off either end.
  const skipUnavailableStep = useCallback(() => {
    let next = stepIndex + directionRef.current;
    while (next >= 0 && next < steps.length) {
      const candidate = steps[next];
      if (!candidate.target || findTargetRects(candidate.target).length > 0) {
        setStepIndex(next);
        return;
      }
      next += directionRef.current;
    }
    onCloseRef.current(directionRef.current === 1);
  }, [stepIndex, steps]);

  // Measure the active step's target. Panels animate open (340–700ms CSS
  // transitions), so measure again shortly after activation.
  useLayoutEffect(() => {
    if (!step) return;
    step.onBeforeStep?.();
    const measure = () => {
      if (!step.target) {
        setRects([]);
        return;
      }
      const measured = findTargetRects(step.target);
      if (measured.length > 0) setRects(measured);
      else skipUnavailableStep();
    };
    // rAF fires before the next paint; the 450ms pass re-measures after any
    // panel open/close CSS transitions have settled.
    const frame = requestAnimationFrame(measure);
    const settle = setTimeout(() => {
      if (!step.target) return;
      const settled = findTargetRects(step.target);
      if (settled.length > 0) setRects(settled);
    }, 450);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
    };
  }, [stepIndex, step, skipUnavailableStep]);

  // Keep the spotlight glued to the target on resize/orientation/scroll; if
  // the target disappears (e.g. crossing a breakpoint), auto-skip.
  useEffect(() => {
    if (!step?.target) return;
    const remeasure = () => {
      const measured = findTargetRects(step.target);
      if (measured.length > 0) setRects(measured);
      else skipUnavailableStep();
    };
    window.addEventListener("resize", remeasure);
    window.addEventListener("orientationchange", remeasure);
    window.addEventListener("scroll", remeasure, true);
    return () => {
      window.removeEventListener("resize", remeasure);
      window.removeEventListener("orientationchange", remeasure);
      window.removeEventListener("scroll", remeasure, true);
    };
  }, [step, skipUnavailableStep]);

  // Capture-phase keyboard handling so the editor's own shortcuts never fire
  // while the tour is open.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current(false);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        e.stopPropagation();
        advance(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopPropagation();
        advance(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [advance]);

  useEffect(() => {
    nextButtonRef.current?.focus();
  }, [stepIndex]);

  if (!step) return null;

  const isCentered = !step.target || rects.length === 0;
  const isLastStep = stepIndex === steps.length - 1;

  const paddedRects =
    step.mergeTargets && rects.length > 1 ? [pad(unionOf(rects))] : rects.map(pad);
  const anchor = paddedRects.length > 0 ? unionOf(paddedRects) : null;

  let tooltipStyle: CSSProperties;
  if (isCentered || !anchor) {
    tooltipStyle = { top: "50%", left: "50%", transform: "translate(-50%, -50%)" };
  } else {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(320, vw - EDGE_MARGIN * 2);
    const left = Math.min(
      Math.max(anchor.left + anchor.width / 2 - width / 2, EDGE_MARGIN),
      vw - width - EDGE_MARGIN,
    );
    const targetCenterY = anchor.top + anchor.height / 2;
    const placeBelow =
      step.placement === "bottom" ? true : step.placement === "top" ? false : targetCenterY < vh / 2;
    tooltipStyle = placeBelow
      ? { top: anchor.top + anchor.height + TOOLTIP_GAP, left, width }
      : { top: anchor.top - TOOLTIP_GAP, left, width, transform: "translateY(-100%)" };
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100000]"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {paddedRects.length === 1 ? (
        <div
          className="pointer-events-none absolute rounded-xl"
          style={{
            top: paddedRects[0].top,
            left: paddedRects[0].left,
            width: paddedRects[0].width,
            height: paddedRects[0].height,
            boxShadow: "0 0 0 3px rgba(255,255,255,0.35), 0 0 0 9999px rgba(0,0,0,0.6)",
            transition: MORPH_TRANSITION,
          }}
        />
      ) : paddedRects.length > 1 ? (
        <svg className="pointer-events-none absolute inset-0 h-full w-full">
          <defs>
            <mask id="spotlight-tour-mask">
              <rect x="0" y="0" width="100%" height="100%" fill="white" />
              {paddedRects.map((r, i) => (
                <rect
                  key={i}
                  x={r.left}
                  y={r.top}
                  width={r.width}
                  height={r.height}
                  rx={12}
                  fill="black"
                  style={{ transition: MORPH_TRANSITION }}
                />
              ))}
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width="100%"
            height="100%"
            fill="rgba(0,0,0,0.6)"
            mask="url(#spotlight-tour-mask)"
          />
          {paddedRects.map((r, i) => (
            <rect
              key={i}
              x={r.left}
              y={r.top}
              width={r.width}
              height={r.height}
              rx={12}
              fill="none"
              stroke="rgba(255,255,255,0.35)"
              strokeWidth={3}
              style={{ transition: MORPH_TRANSITION }}
            />
          ))}
        </svg>
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-black/60" />
      )}

      <div
        role="dialog"
        aria-modal="true"
        aria-label={step.title}
        className="animate-fadeIn fixed rounded-2xl border border-border bg-background p-4 text-foreground shadow-xl"
        style={{
          ...tooltipStyle,
          ...(isCentered ? { width: `min(340px, calc(100vw - ${EDGE_MARGIN * 2}px))` } : null),
          transition: "top 300ms cubic-bezier(0.16,1,0.3,1), left 300ms cubic-bezier(0.16,1,0.3,1)",
        }}
      >
        <button
          type="button"
          onClick={() => onClose(false)}
          className="absolute right-3 top-3 rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Skip tutorial"
        >
          <X className="h-4 w-4" />
        </button>

        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Step {stepIndex + 1} of {steps.length}
        </p>
        <h3 className="mt-1 pr-6 text-base font-semibold">{step.title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.body}</p>

        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onClose(false)}
            className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Skip
          </button>
          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <Button variant="outline" size="sm" className="h-8 px-3 text-xs" onClick={() => advance(-1)}>
                Back
              </Button>
            )}
            <Button
              ref={nextButtonRef}
              size="sm"
              className="h-8 px-4 text-xs"
              onClick={() => (isLastStep ? onClose(true) : advance(1))}
            >
              {isLastStep ? "Done" : "Next"}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default SpotlightTour;
