import { useEffect, useRef, useState } from 'react';
import { useInView } from 'motion/react';
import { formatBengaliNumber, interpolateCounterValue } from '../../utils/bengali';

interface AnimatedBengaliCounterProps {
  target: number;
  suffix?: string;
  durationMs?: number;
  useGrouping?: boolean;
  className?: string;
}

export function AnimatedBengaliCounter({
  target,
  suffix = '',
  durationMs = 1400,
  useGrouping = true,
  className = '',
}: AnimatedBengaliCounterProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true, amount: 0.2 });
  const [displayValue, setDisplayValue] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return target;
    }
    return 0;
  });

  useEffect(() => {
    if (!isInView) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion || durationMs <= 0) {
      setDisplayValue(target);
      return;
    }

    let frameId = 0;
    let startTime: number | null = null;

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      setDisplayValue(interpolateCounterValue(target, progress));
      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        setDisplayValue(target);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, [isInView, target, durationMs]);

  const finalLabel = `${formatBengaliNumber(target, useGrouping)}${suffix}`;

  return (
    <span ref={ref} className={`tabular-nums inline-block ${className}`} aria-label={finalLabel}>
      {formatBengaliNumber(displayValue, useGrouping)}
      {suffix}
    </span>
  );
}
