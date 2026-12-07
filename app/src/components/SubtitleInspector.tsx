import React from 'react';
import type { SubtitleCue, SubtitleStylePreset } from '../types';

const SUB_COLORS = ['#ffffff', '#facc15', '#d4d4d8', '#93c5fd', '#fca5a5'];

interface SubtitleInspectorProps {
  cue: SubtitleCue;
  totalCount: number;
  currentTime: number;
  onUpdate: (patch: Partial<SubtitleCue>) => void;
  onSyncStyleToAll: () => void;
  onDelete: () => void;
}

export const SubtitleInspector: React.FC<SubtitleInspectorProps> = ({
  cue,
  totalCount,
  currentTime,
  onUpdate,
  onSyncStyleToAll,
  onDelete,
}) => {
  const duration = Math.max(0.1, cue.end - cue.start);

  return (
    <div className="sub-inspector">
      <div className="tool-section">
        <div className="tool-section-header">
          <span className="disclosure-left">
            <span className="caret">▾</span>
            字幕文本（支持换行双语）
          </span>
          <button className="tool-reset-link" onClick={onDelete}>
            删除
          </button>
        </div>
        <div className="tool-section-content">
          <textarea
            className="sub-textarea"
            rows={3}
            placeholder="输入字幕内容，按回车可写双语第二行..."
            value={cue.text}
            onChange={(e) => onUpdate({ text: e.target.value })}
          />
        </div>
      </div>

      <div className="tool-section">
        <div className="tool-section-header">
          <span className="disclosure-left">
            <span className="caret">▾</span>
            时间轴定位
          </span>
          <span style={{ fontSize: 10, fontWeight: 400 }}>
            时长 {duration.toFixed(2)}s
          </span>
        </div>
        <div className="tool-section-content">
          <div className="sub-time-grid">
            <div className="sub-time-field">
              <div className="slider-label">
                <span>入点 (s)</span>
                <button
                  className="tool-reset-link"
                  onClick={() => {
                    const s = Number(Math.max(0, currentTime).toFixed(2));
                    onUpdate({ start: s, end: Math.max(Number((s + 0.4).toFixed(2)), cue.end) });
                  }}
                  title="将入点设为当前播放头时刻"
                >
                  [取当前]
                </button>
              </div>
              <input
                type="number"
                className="text-input"
                min={0}
                step={0.1}
                value={cue.start}
                onChange={(e) => {
                  const s = Math.max(0, Number(e.target.value) || 0);
                  onUpdate({
                    start: Number(s.toFixed(2)),
                    end: Math.max(Number((s + 0.3).toFixed(2)), cue.end),
                  });
                }}
              />
            </div>

            <div className="sub-time-field">
              <div className="slider-label">
                <span>出点 (s)</span>
                <button
                  className="tool-reset-link"
                  onClick={() => {
                    const endVal = Number(Math.max(cue.start + 0.3, currentTime).toFixed(2));
                    onUpdate({ end: endVal });
                  }}
                  title="将出点设为当前播放头时刻"
                >
                  [取当前]
                </button>
              </div>
              <input
                type="number"
                className="text-input"
                min={Number((cue.start + 0.3).toFixed(2))}
                step={0.1}
                value={cue.end}
                onChange={(e) => {
                  const endVal = Math.max(cue.start + 0.3, Number(e.target.value) || cue.start + 1);
                  onUpdate({ end: Number(endVal.toFixed(2)) });
                }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="tool-section">
        <div className="tool-section-header">
          <span className="disclosure-left">
            <span className="caret">▾</span>
            样式与排版
          </span>
          {totalCount > 1 && (
            <button
              className="tool-reset-link"
              onClick={onSyncStyleToAll}
              title="将字号、颜色、样式和位置同步至全部字幕"
            >
              同步全部
            </button>
          )}
        </div>
        <div className="tool-section-content">
          <div className="seg-row three">
            {(
              [
                ['outline', '黑边白字'],
                ['box', '黑底字幕条'],
                ['cinema-gold', '电影鹅黄'],
              ] as Array<[SubtitleStylePreset, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                className={`mini-btn ${cue.style === id ? 'active' : ''}`}
                onClick={() =>
                  onUpdate({
                    style: id,
                    color: id === 'cinema-gold' ? '#facc15' : cue.color === '#facc15' ? '#ffffff' : cue.color,
                  })
                }
              >
                {label}
              </button>
            ))}
          </div>

          <div className="slider-row">
            <div className="slider-label">
              <span>字色</span>
              <span className="slider-val">{cue.color.toUpperCase()}</span>
            </div>
            <div className="sub-color-row">
              {SUB_COLORS.map((hex) => (
                <button
                  key={hex}
                  className={`sub-color-btn ${cue.color.toLowerCase() === hex ? 'active' : ''}`}
                  style={{ background: hex }}
                  onClick={() =>
                    onUpdate({
                      color: hex,
                      style: hex === '#facc15' ? 'cinema-gold' : cue.style === 'cinema-gold' ? 'outline' : cue.style,
                    })
                  }
                  title={hex}
                />
              ))}
            </div>
          </div>

          <div className="slider-row">
            <div
              className="slider-label"
              onDoubleClick={() => onUpdate({ fontSize: 42 })}
              title="双击复位"
            >
              <span>字号 (1080p 基准)</span>
              <span className="slider-val">{cue.fontSize}px</span>
            </div>
            <input
              type="range"
              min={24}
              max={84}
              step={1}
              value={cue.fontSize}
              onDoubleClick={() => onUpdate({ fontSize: 42 })}
              onChange={(e) => onUpdate({ fontSize: Number(e.target.value) })}
            />
          </div>

          <div className="slider-row">
            <div
              className="slider-label"
              onDoubleClick={() => onUpdate({ yPercent: 88 })}
              title="双击复位至底部安全区"
            >
              <span>垂直位置</span>
              <span className="slider-val">{cue.yPercent}%</span>
            </div>
            <input
              type="range"
              min={8}
              max={94}
              step={1}
              value={cue.yPercent}
              onDoubleClick={() => onUpdate({ yPercent: 88 })}
              onChange={(e) => onUpdate({ yPercent: Number(e.target.value) })}
            />
            <div className="seg-row three">
              <button
                className={`mini-btn ${cue.yPercent <= 20 ? 'active' : ''}`}
                onClick={() => onUpdate({ yPercent: 12 })}
              >
                顶部
              </button>
              <button
                className={`mini-btn ${cue.yPercent > 40 && cue.yPercent < 60 ? 'active' : ''}`}
                onClick={() => onUpdate({ yPercent: 50 })}
              >
                居中
              </button>
              <button
                className={`mini-btn ${cue.yPercent >= 80 ? 'active' : ''}`}
                onClick={() => onUpdate({ yPercent: 88 })}
              >
                底部
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
