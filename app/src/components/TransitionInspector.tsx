import React from 'react';
import { Blend, Check, Layers, Trash2 } from 'lucide-react';
import type { ClipTransition, TransitionType } from '../types';
import { TRANSITION_CATALOG } from '../utils/transitions';
import { ScrubbyValue } from './ScrubbyValue';

interface TransitionInspectorProps {
  fromClipName: string;
  toClipName: string;
  current: ClipTransition | undefined;
  seamCount: number;
  onChange: (next: ClipTransition | undefined) => void;
  onApplyToAllSeams: (next: ClipTransition) => void;
}

export const TransitionInspector: React.FC<TransitionInspectorProps> = ({
  fromClipName,
  toClipName,
  current,
  seamCount,
  onChange,
  onApplyToAllSeams,
}) => {
  const activeType: TransitionType = current?.type ?? 'none';
  const duration = current?.duration ?? 0.8;

  const pickTransition = (type: TransitionType) => {
    if (type === 'none') {
      onChange(undefined);
      return;
    }
    const def = TRANSITION_CATALOG.find((t) => t.type === type);
    onChange({
      type,
      duration: current?.type && current.type !== 'none' ? duration : def?.defaultDuration ?? 0.8,
    });
  };

  return (
    <div className="tool-section">
      <div className="tool-section-header">
        <span className="disclosure-left">
          <Blend size={12} className="accent-icon" />
          片段转场设置
        </span>
        {activeType !== 'none' && (
          <button
            className="tool-reset-link"
            onClick={() => onChange(undefined)}
            title="移除此转场"
          >
            <Trash2 size={11} />
          </button>
        )}
      </div>

      <div className="tool-section-content">
        <div className="trans-seam-banner">
          <span className="trans-clip-pill" title={fromClipName}>
            {fromClipName}
          </span>
          <span className="trans-arrow">→</span>
          <span className="trans-clip-pill" title={toClipName}>
            {toClipName}
          </span>
        </div>

        <div className="slider-row">
          <div className="slider-label">
            <span>转场时长</span>
            <ScrubbyValue
              value={duration}
              min={0.3}
              max={2.0}
              step={0.1}
              format={(v) => `${v.toFixed(1)}s`}
              onChange={(v) => {
                if (activeType === 'none') {
                  onChange({ type: 'dissolve', duration: v });
                } else {
                  onChange({ type: activeType, duration: v });
                }
              }}
              onReset={() =>
                activeType !== 'none' && onChange({ type: activeType, duration: 0.8 })
              }
            />
          </div>
          <input
            type="range"
            min={0.3}
            max={2.0}
            step={0.05}
            value={duration}
            disabled={activeType === 'none'}
            onChange={(e) =>
              activeType !== 'none' &&
              onChange({ type: activeType, duration: Number(e.target.value) })
            }
          />
        </div>

        <div className="trans-insp-grid">
          <button
            className={`trans-mini-card ${activeType === 'none' ? 'active' : ''}`}
            onClick={() => pickTransition('none')}
          >
            <div className="trans-mini-preview none-bg">硬切</div>
            <span>无转场</span>
          </button>
          {TRANSITION_CATALOG.map((t) => {
            const isSel = activeType === t.type;
            return (
              <button
                key={t.type}
                className={`trans-mini-card ${isSel ? 'active' : ''}`}
                onClick={() => pickTransition(t.type)}
                title={t.desc}
              >
                <div
                  className="trans-mini-preview"
                  style={{ background: t.previewGradient }}
                >
                  {isSel && <Check size={12} />}
                </div>
                <span>{t.name}</span>
              </button>
            );
          })}
        </div>

        {seamCount > 1 && activeType !== 'none' && (
          <button
            className="flat-btn primary full-w"
            onClick={() => onApplyToAllSeams({ type: activeType, duration })}
          >
            <Layers size={12} />
            应用到全部 {seamCount} 处接缝
          </button>
        )}
      </div>
    </div>
  );
};
