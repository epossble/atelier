import React, { useState } from 'react';

interface ScrubbyValueProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
  onChange: (next: number) => void;
  onReset?: () => void;
  sensitivity?: number; // px per step
  title?: string;
}

/**
 * Premiere Pro / After Effects style scrubby numeric readout:
 * - Drag left/right on the cyan number to scrub smoothly
 * - Double-click to type an exact number
 * - Alt+click (or double-click label) to reset
 */
export const ScrubbyValue: React.FC<ScrubbyValueProps> = ({
  value,
  min,
  max,
  step = 1,
  format,
  onChange,
  onReset,
  sensitivity = 3,
  title = '左右拖拽微调 · 双击精确输入',
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const clampAndRound = (v: number) => {
    const clamped = Math.max(min, Math.min(max, v));
    const inv = 1 / step;
    return Number((Math.round(clamped * inv) / inv).toFixed(3));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (editing) return;
    if (e.altKey && onReset) {
      e.preventDefault();
      e.stopPropagation();
      onReset();
      return;
    }
    e.stopPropagation();
    const startX = e.clientX;
    const startVal = value;
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (Math.abs(dx) > 2) moved = true;
      if (!moved) return;
      const multiplier = ev.shiftKey ? 0.25 : 1;
      const delta = (dx / sensitivity) * step * multiplier;
      onChange(clampAndRound(startVal + delta));
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const commitDraft = () => {
    const parsed = Number(draft.replace(/[^\d.-]/g, ''));
    if (Number.isFinite(parsed)) {
      onChange(clampAndRound(parsed));
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        className="scrubby-input"
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commitDraft();
          if (e.key === 'Escape') setEditing(false);
        }}
        onClick={(e) => e.stopPropagation()}
      />
    );
  }

  return (
    <span
      className="scrubby-val"
      onPointerDown={handlePointerDown}
      onDoubleClick={(e) => {
        e.stopPropagation();
        setDraft(String(value));
        setEditing(true);
      }}
      title={title}
    >
      {format ? format(value) : String(value)}
    </span>
  );
};
