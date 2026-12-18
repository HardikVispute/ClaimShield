import { useEffect, useState } from "react";
import type { PointerEvent as ReactPointerEvent, MouseEvent as ReactMouseEvent } from "react";

/**
 * Shared physics and timing tokens encoding ClaimShield's 19 interaction rules:
 * - Slow in, slow out: organic easing curves & critically damped springs.
 * - Timing: interactive UI micro-motions stay under 300ms.
 * - Frequency of use: high-frequency controls use SPRING_CRISP (<160ms).
 * - Interruptible motion: Framer Motion springs allow mid-flight reversal/cancel.
 */

export const EASE_ORGANIC = [0.22, 1, 0.36, 1] as const;
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const;

export const SPRING_CRISP = {
  type: "spring" as const,
  stiffness: 500,
  damping: 34,
  mass: 0.7,
};

export const SPRING_TACTILE = {
  type: "spring" as const,
  stiffness: 380,
  damping: 26,
  mass: 0.85,
};

export const SPRING_FOLLOW_THROUGH = {
  type: "spring" as const,
  stiffness: 280,
  damping: 22,
  mass: 0.9,
};

export const SQUASH_TAP = {
  scaleX: 1.035,
  scaleY: 0.95,
  y: 1,
};

export const ANTICIPATION_HOVER = {
  y: -1.5,
  scale: 1.015,
};

export const RUBBER_BAND_PROPS = {
  drag: "y" as const,
  dragConstraints: { top: 0, bottom: 0 },
  dragElastic: 0.16,
  dragTransition: { bounceStiffness: 520, bounceDamping: 26 },
};

export type PointerOrigin = { x: number; y: number } | null;

export function capturePointerOrigin(
  e: ReactMouseEvent<HTMLElement> | ReactPointerEvent<HTMLElement>
): PointerOrigin {
  if ("clientX" in e && (e.clientX !== 0 || e.clientY !== 0)) {
    return { x: e.clientX, y: e.clientY };
  }
  const rect = e.currentTarget.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

/**
 * Computes CSS transform-origin percentages so modals grow out from the
 * clicked/tapped trigger coordinate rather than an arbitrary center point.
 */
export function getModalTransformOrigin(origin: PointerOrigin): string {
  if (!origin || typeof window === "undefined") {
    return "50% 50%";
  }
  const vw = Math.max(window.innerWidth, 1);
  const vh = Math.max(window.innerHeight, 1);
  const pctX = Math.max(8, Math.min(92, (origin.x / vw) * 100));
  const pctY = Math.max(8, Math.min(92, (origin.y / vh) * 100));
  return `${pctX.toFixed(1)}% ${pctY.toFixed(1)}%`;
}

/**
 * Sets CSS --origin-x / --origin-y on interactive controls on pointer down
 * so radial press feedback emanates directly from the tap/click coordinate
 * well within Doherty threshold (<100ms).
 */
export function setPointerOriginVars(e: ReactPointerEvent<HTMLElement>): void {
  const rect = e.currentTarget.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  e.currentTarget.style.setProperty("--origin-x", `${x}px`);
  e.currentTarget.style.setProperty("--origin-y", `${y}px`);
}

/**
 * Smooth cubic ease-out number count-up for INR savings reveal (Peak-end rule).
 */
export function useCountUp(target: number, durationMs = 420): number {
  const [value, setValue] = useState(target);

  useEffect(() => {
    if (typeof window === "undefined") {
      setValue(target);
      return;
    }
    const prefersReduced =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced || durationMs <= 0 || target <= 0) {
      setValue(target);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / durationMs);
      // Cubic slow-out curve
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    setValue(0);
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return value;
}
