import { useEffect, useRef, useState } from 'react';
import type { SwipeOutcome } from '../../domain/types';

const SWIPE_DISTANCE_PX = 88;
const SWIPE_VELOCITY_PX_MS = 0.55;

export interface SwipeFeedback {
  direction: 'left' | 'right' | 'none';
  intensity: number;
}

export function useSwipeGesture({
  resetKey,
  onSwipe,
  onFlipToggle,
  onDragFeedback,
}: {
  resetKey: string;
  onSwipe: (outcome: SwipeOutcome) => void;
  onFlipToggle: () => void;
  onDragFeedback?: (feedback: SwipeFeedback) => void;
}) {
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false });
  const [exiting, setExiting] = useState<'left' | 'right' | null>(null);

  const pointerStartRef = useRef<{
    id: number;
    x: number;
    y: number;
    time: number;
    moved: boolean;
    axis: 'pending' | 'horizontal' | 'vertical';
  } | null>(null);
  const suppressNextClickRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setDrag({ x: 0, y: 0, active: false });
    setExiting(null);
    onDragFeedback?.({ direction: 'none', intensity: 0 });
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [resetKey, onDragFeedback]);

  const commitSwipe = (outcome: SwipeOutcome) => {
    if (exiting) return;
    const dir = outcome === 'got_it' ? 'right' : 'left';
    setExiting(dir);
    onDragFeedback?.({ direction: dir, intensity: 1 });
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(10);
      } catch {
        // Ignore haptic errors
      }
    }
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      onSwipe(outcome);
    }, 170);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, a')) return;
    suppressNextClickRef.current = false;
    pointerStartRef.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      time: Date.now(),
      moved: false,
      axis: 'pending',
    };
    setDrag({ x: 0, y: 0, active: true });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (start.axis === 'pending' && (absX > 8 || absY > 8)) {
      if (absY > absX * 1.25) {
        start.axis = 'vertical';
        setDrag({ x: 0, y: 0, active: false });
        onDragFeedback?.({ direction: 'none', intensity: 0 });
        return;
      }
      start.axis = 'horizontal';
      start.moved = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }

    if (start.axis === 'vertical') return;

    if (absX > 8 || absY > 8) {
      start.moved = true;
    }
    setDrag({ x: dx, y: dy * 0.2, active: true });

    const intensity = Math.min(absX / SWIPE_DISTANCE_PX, 1);
    const direction = dx > 4 ? 'right' : dx < -4 ? 'left' : 'none';
    onDragFeedback?.({ direction, intensity });
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;
    pointerStartRef.current = null;

    if (start.axis === 'vertical') {
      setDrag({ x: 0, y: 0, active: false });
      onDragFeedback?.({ direction: 'none', intensity: 0 });
      return;
    }

    const dx = e.clientX - start.x;
    const elapsed = Math.max(Date.now() - start.time, 1);
    const velocity = Math.abs(dx) / elapsed;

    if (start.moved) {
      suppressNextClickRef.current = true;
    }

    if (
      Math.abs(dx) >= SWIPE_DISTANCE_PX ||
      (Math.abs(dx) >= 42 && velocity >= SWIPE_VELOCITY_PX_MS)
    ) {
      commitSwipe(dx > 0 ? 'got_it' : 'again');
      return;
    }

    setDrag({ x: 0, y: 0, active: false });
    onDragFeedback?.({ direction: 'none', intensity: 0 });
  };

  const handleSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, a')) return;
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    onFlipToggle();
  };

  const swipeProgress = Math.min(Math.abs(drag.x) / SWIPE_DISTANCE_PX, 1);
  const rightProgress = exiting === 'right' ? 1 : drag.x > 0 ? swipeProgress : 0;
  const leftProgress = exiting === 'left' ? 1 : drag.x < 0 ? swipeProgress : 0;

  return {
    drag,
    exiting,
    rightProgress,
    leftProgress,
    activeProgress: Math.max(rightProgress, leftProgress),
    rightLocked: rightProgress >= 0.85,
    leftLocked: leftProgress >= 0.85,
    translateX: exiting === 'right' ? 420 : exiting === 'left' ? -420 : drag.x,
    rotateDeg: exiting === 'right' ? 14 : exiting === 'left' ? -14 : drag.x * 0.045,
    handlers: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerEnd,
      onPointerCancel: handlePointerEnd,
      onClick: handleSurfaceClick,
    },
  };
}
