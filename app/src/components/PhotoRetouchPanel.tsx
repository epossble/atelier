import React, { useState } from 'react';
import {
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  ImageDown,
  Layers,
  RotateCcw,
  RotateCw,
  Sliders,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { ClipTransform, ColorAdjust, ColorAnalysis } from '../types';
import { DEFAULT_ADJUST, DEFAULT_TRANSFORM } from '../utils/filters';
import { HistogramView } from './HistogramView';
import { ScrubbyValue } from './ScrubbyValue';

interface PhotoRetouchPanelProps {
  adjust: ColorAdjust;
  transform?: ClipTransform;
  colorAnalysis: ColorAnalysis | null;
  clipCount: number;
  onUpdateAdjust: (patch: Partial<ColorAdjust>) => void;
  onResetAdjust: () => void;
  onUpdateTransform: (patch: Partial<ClipTransform>) => void;
  onResetTransform: () => void;
  onAutoEnhance: () => void;
  onSyncAdjustToAll: () => void;
  onExportFrame: () => void;
  onCopyHex: (hex: string) => void;
}

export const PhotoRetouchPanel: React.FC<PhotoRetouchPanelProps> = ({
  adjust,
  transform,
  colorAnalysis,
  clipCount,
  onUpdateAdjust,
  onResetAdjust,
  onUpdateTransform,
  onResetTransform,
  onAutoEnhance,
  onSyncAdjustToAll,
  onExportFrame,
  onCopyHex,
}) => {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({
    swatches: true,
    geometry: false,
  });

  const toggle = (key: string) =>
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));

  const tr = transform ?? DEFAULT_TRANSFORM;

  const signed = (v: number) => (v > 0 ? `+${v}` : String(v));

  return (
    <>
      {/* Quick Darkroom Retouch Action Bar */}
      <div className="retouch-quickbar">
        <button
          className="flat-tool-btn active"
          onClick={onAutoEnhance}
          title="根据直方图亮度与对比度自动优化影调与去雾"
        >
          <Sparkles size={11} />
          自动优化
        </button>
        <button
          className="flat-tool-btn"
          onClick={onExportFrame}
          title="将当前精修结果导出为高清 JPG / PNG"
        >
          <ImageDown size={11} />
          存静帧
        </button>
        {clipCount > 1 && (
          <button
            className="flat-tool-btn"
            onClick={onSyncAdjustToAll}
            title="将当前修图调色参数同步到全部片段"
          >
            <Layers size={11} />
            同步全部
          </button>
        )}
        <button
          className="flat-tool-btn"
          onClick={() => {
            onResetAdjust();
            onResetTransform();
          }}
          title="重置全部修图与构图参数"
        >
          <RotateCcw size={11} />
        </button>
      </div>

      {/* Section 1: Real-time RGB Histogram */}
      <div className="tool-section">
        <div className="tool-section-header" onClick={() => toggle('hist')}>
          <span className="disclosure-left">
            <span className="caret">{collapsed.hist ? '▸' : '▾'}</span>
            RGB 直方图
          </span>
          {colorAnalysis && (
            <span style={{ fontSize: 10, fontWeight: 400 }}>
              L:{colorAnalysis.brightness}% · {colorAnalysis.warmthLabel}
            </span>
          )}
        </div>
        {!collapsed.hist && (
          <div className="tool-section-content">
            <HistogramView histogram={colorAnalysis?.histogram ?? null} />
          </div>
        )}
      </div>

      {/* Section 2: Light & Tone (Exposure, Contrast, Highlights, Shadows, Whites, Blacks) */}
      <div className="tool-section">
        <div className="tool-section-header" onClick={() => toggle('tone')}>
          <span className="disclosure-left">
            <span className="caret">{collapsed.tone ? '▸' : '▾'}</span>
            <Sun size={11} />
            光影与影调（Light）
          </span>
          <button
            className="tool-reset-link"
            onClick={(e) => {
              e.stopPropagation();
              onUpdateAdjust({
                brightness: DEFAULT_ADJUST.brightness,
                contrast: DEFAULT_ADJUST.contrast,
                highlights: 0,
                shadows: 0,
                whites: 0,
                blacks: 0,
              });
            }}
          >
            复位
          </button>
        </div>
        {!collapsed.tone && (
          <div className="tool-section-content">
            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ brightness: 100 })}
              >
                <span>曝光</span>
                <ScrubbyValue
                  value={adjust.brightness}
                  min={50}
                  max={150}
                  step={1}
                  format={(v) => signed(v - 100)}
                  onChange={(v) => onUpdateAdjust({ brightness: v })}
                  onReset={() => onUpdateAdjust({ brightness: 100 })}
                />
              </div>
              <input
                type="range"
                className="slider-exp"
                min={50}
                max={150}
                value={adjust.brightness}
                onDoubleClick={() => onUpdateAdjust({ brightness: 100 })}
                onChange={(e) => onUpdateAdjust({ brightness: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ contrast: 100 })}
              >
                <span>对比度</span>
                <ScrubbyValue
                  value={adjust.contrast}
                  min={50}
                  max={160}
                  step={1}
                  format={(v) => signed(v - 100)}
                  onChange={(v) => onUpdateAdjust({ contrast: v })}
                  onReset={() => onUpdateAdjust({ contrast: 100 })}
                />
              </div>
              <input
                type="range"
                className="slider-contrast"
                min={50}
                max={160}
                value={adjust.contrast}
                onDoubleClick={() => onUpdateAdjust({ contrast: 100 })}
                onChange={(e) => onUpdateAdjust({ contrast: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ highlights: 0 })}
              >
                <span>高光</span>
                <ScrubbyValue
                  value={adjust.highlights ?? 0}
                  min={-100}
                  max={100}
                  step={1}
                  format={signed}
                  onChange={(v) => onUpdateAdjust({ highlights: v })}
                  onReset={() => onUpdateAdjust({ highlights: 0 })}
                />
              </div>
              <input
                type="range"
                min={-100}
                max={100}
                value={adjust.highlights ?? 0}
                onDoubleClick={() => onUpdateAdjust({ highlights: 0 })}
                onChange={(e) => onUpdateAdjust({ highlights: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ shadows: 0 })}
              >
                <span>阴影</span>
                <ScrubbyValue
                  value={adjust.shadows ?? 0}
                  min={-100}
                  max={100}
                  step={1}
                  format={signed}
                  onChange={(v) => onUpdateAdjust({ shadows: v })}
                  onReset={() => onUpdateAdjust({ shadows: 0 })}
                />
              </div>
              <input
                type="range"
                min={-100}
                max={100}
                value={adjust.shadows ?? 0}
                onDoubleClick={() => onUpdateAdjust({ shadows: 0 })}
                onChange={(e) => onUpdateAdjust({ shadows: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ whites: 0 })}
              >
                <span>白色色阶</span>
                <ScrubbyValue
                  value={adjust.whites ?? 0}
                  min={-100}
                  max={100}
                  step={1}
                  format={signed}
                  onChange={(v) => onUpdateAdjust({ whites: v })}
                  onReset={() => onUpdateAdjust({ whites: 0 })}
                />
              </div>
              <input
                type="range"
                min={-100}
                max={100}
                value={adjust.whites ?? 0}
                onDoubleClick={() => onUpdateAdjust({ whites: 0 })}
                onChange={(e) => onUpdateAdjust({ whites: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ blacks: 0 })}
              >
                <span>黑色色阶</span>
                <ScrubbyValue
                  value={adjust.blacks ?? 0}
                  min={-100}
                  max={100}
                  step={1}
                  format={signed}
                  onChange={(v) => onUpdateAdjust({ blacks: v })}
                  onReset={() => onUpdateAdjust({ blacks: 0 })}
                />
              </div>
              <input
                type="range"
                min={-100}
                max={100}
                value={adjust.blacks ?? 0}
                onDoubleClick={() => onUpdateAdjust({ blacks: 0 })}
                onChange={(e) => onUpdateAdjust({ blacks: Number(e.target.value) })}
              />
            </div>
          </div>
        )}
      </div>

      {/* Section 3: Color & White Balance */}
      <div className="tool-section">
        <div className="tool-section-header" onClick={() => toggle('color')}>
          <span className="disclosure-left">
            <span className="caret">{collapsed.color ? '▸' : '▾'}</span>
            <Sliders size={11} />
            白平衡与色彩（Color）
          </span>
          <button
            className="tool-reset-link"
            onClick={(e) => {
              e.stopPropagation();
              onUpdateAdjust({
                warmth: 0,
                tint: 0,
                vibrance: 0,
                saturation: 100,
                grayscale: false,
              });
            }}
          >
            复位
          </button>
        </div>
        {!collapsed.color && (
          <div className="tool-section-content">
            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ warmth: 0 })}
              >
                <span>色温 (蓝 ↔ 黄)</span>
                <ScrubbyValue
                  value={adjust.warmth}
                  min={-50}
                  max={50}
                  step={1}
                  format={signed}
                  onChange={(v) => onUpdateAdjust({ warmth: v })}
                  onReset={() => onUpdateAdjust({ warmth: 0 })}
                />
              </div>
              <input
                type="range"
                className="slider-warmth"
                min={-50}
                max={50}
                value={adjust.warmth}
                onDoubleClick={() => onUpdateAdjust({ warmth: 0 })}
                onChange={(e) => onUpdateAdjust({ warmth: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ tint: 0 })}
              >
                <span>色调 (绿 ↔ 洋红)</span>
                <ScrubbyValue
                  value={adjust.tint ?? 0}
                  min={-50}
                  max={50}
                  step={1}
                  format={signed}
                  onChange={(v) => onUpdateAdjust({ tint: v })}
                  onReset={() => onUpdateAdjust({ tint: 0 })}
                />
              </div>
              <input
                type="range"
                className="slider-tint"
                min={-50}
                max={50}
                value={adjust.tint ?? 0}
                onDoubleClick={() => onUpdateAdjust({ tint: 0 })}
                onChange={(e) => onUpdateAdjust({ tint: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ vibrance: 0 })}
              >
                <span>自然饱和度</span>
                <ScrubbyValue
                  value={adjust.vibrance ?? 0}
                  min={-100}
                  max={100}
                  step={1}
                  format={signed}
                  onChange={(v) => onUpdateAdjust({ vibrance: v, grayscale: false })}
                  onReset={() => onUpdateAdjust({ vibrance: 0 })}
                />
              </div>
              <input
                type="range"
                min={-100}
                max={100}
                value={adjust.vibrance ?? 0}
                onDoubleClick={() => onUpdateAdjust({ vibrance: 0 })}
                onChange={(e) =>
                  onUpdateAdjust({ vibrance: Number(e.target.value), grayscale: false })
                }
              />
            </div>

            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ saturation: 100, grayscale: false })}
              >
                <span>饱和度</span>
                <ScrubbyValue
                  value={adjust.saturation}
                  min={0}
                  max={180}
                  step={1}
                  format={(v) => `${v}%`}
                  onChange={(v) => onUpdateAdjust({ saturation: v, grayscale: false })}
                  onReset={() => onUpdateAdjust({ saturation: 100, grayscale: false })}
                />
              </div>
              <input
                type="range"
                className="slider-sat"
                min={0}
                max={180}
                value={adjust.saturation}
                onDoubleClick={() => onUpdateAdjust({ saturation: 100, grayscale: false })}
                onChange={(e) =>
                  onUpdateAdjust({ saturation: Number(e.target.value), grayscale: false })
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* Section 4: Detail, Clarity, Dehaze, Vignette & Matte Fade */}
      <div className="tool-section">
        <div className="tool-section-header" onClick={() => toggle('detail')}>
          <span className="disclosure-left">
            <span className="caret">{collapsed.detail ? '▸' : '▾'}</span>
            质感与光学（Detail）
          </span>
          <button
            className="tool-reset-link"
            onClick={(e) => {
              e.stopPropagation();
              onUpdateAdjust({
                clarity: 0,
                dehaze: 0,
                sharpen: 0,
                vignette: 0,
                fade: 0,
              });
            }}
          >
            复位
          </button>
        </div>
        {!collapsed.detail && (
          <div className="tool-section-content">
            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ clarity: 0 })}
              >
                <span>清晰度 / 质感</span>
                <ScrubbyValue
                  value={adjust.clarity ?? 0}
                  min={-50}
                  max={100}
                  step={1}
                  format={signed}
                  onChange={(v) => onUpdateAdjust({ clarity: v })}
                  onReset={() => onUpdateAdjust({ clarity: 0 })}
                />
              </div>
              <input
                type="range"
                min={-50}
                max={100}
                value={adjust.clarity ?? 0}
                onDoubleClick={() => onUpdateAdjust({ clarity: 0 })}
                onChange={(e) => onUpdateAdjust({ clarity: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ dehaze: 0 })}
              >
                <span>风景去雾</span>
                <ScrubbyValue
                  value={adjust.dehaze ?? 0}
                  min={-50}
                  max={100}
                  step={1}
                  format={signed}
                  onChange={(v) => onUpdateAdjust({ dehaze: v })}
                  onReset={() => onUpdateAdjust({ dehaze: 0 })}
                />
              </div>
              <input
                type="range"
                min={-50}
                max={100}
                value={adjust.dehaze ?? 0}
                onDoubleClick={() => onUpdateAdjust({ dehaze: 0 })}
                onChange={(e) => onUpdateAdjust({ dehaze: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ sharpen: 0 })}
              >
                <span>细节锐化</span>
                <ScrubbyValue
                  value={adjust.sharpen ?? 0}
                  min={0}
                  max={100}
                  step={1}
                  format={(v) => `${v}`}
                  onChange={(v) => onUpdateAdjust({ sharpen: v })}
                  onReset={() => onUpdateAdjust({ sharpen: 0 })}
                />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={adjust.sharpen ?? 0}
                onDoubleClick={() => onUpdateAdjust({ sharpen: 0 })}
                onChange={(e) => onUpdateAdjust({ sharpen: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ vignette: 0 })}
              >
                <span>镜头暗角</span>
                <ScrubbyValue
                  value={adjust.vignette ?? 0}
                  min={-50}
                  max={100}
                  step={1}
                  format={signed}
                  onChange={(v) => onUpdateAdjust({ vignette: v })}
                  onReset={() => onUpdateAdjust({ vignette: 0 })}
                />
              </div>
              <input
                type="range"
                min={-50}
                max={100}
                value={adjust.vignette ?? 0}
                onDoubleClick={() => onUpdateAdjust({ vignette: 0 })}
                onChange={(e) => onUpdateAdjust({ vignette: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateAdjust({ fade: 0 })}
              >
                <span>胶片褪黑</span>
                <ScrubbyValue
                  value={adjust.fade ?? 0}
                  min={0}
                  max={60}
                  step={1}
                  format={(v) => `${v}`}
                  onChange={(v) => onUpdateAdjust({ fade: v })}
                  onReset={() => onUpdateAdjust({ fade: 0 })}
                />
              </div>
              <input
                type="range"
                min={0}
                max={60}
                value={adjust.fade ?? 0}
                onDoubleClick={() => onUpdateAdjust({ fade: 0 })}
                onChange={(e) => onUpdateAdjust({ fade: Number(e.target.value) })}
              />
            </div>
          </div>
        )}
      </div>

      {/* Section 5: Geometry, Horizon Straighten, Rotate, Flip & Secondary Framing */}
      <div className="tool-section">
        <div className="tool-section-header" onClick={() => toggle('geometry')}>
          <span className="disclosure-left">
            <span className="caret">{collapsed.geometry ? '▸' : '▾'}</span>
            <Crop size={11} />
            旋转校正与二次构图
          </span>
          <button
            className="tool-reset-link"
            onClick={(e) => {
              e.stopPropagation();
              onResetTransform();
            }}
          >
            复位
          </button>
        </div>
        {!collapsed.geometry && (
          <div className="tool-section-content">
            <div className="geo-btn-row">
              <button
                className="mini-btn geo-btn"
                onClick={() =>
                  onUpdateTransform({
                    rotate90: (((tr.rotate90 || 0) + 270) % 360) as 0 | 90 | 180 | 270,
                  })
                }
                title="向左旋转 90°"
              >
                <RotateCcw size={11} />
                左90°
              </button>
              <button
                className="mini-btn geo-btn"
                onClick={() =>
                  onUpdateTransform({
                    rotate90: (((tr.rotate90 || 0) + 90) % 360) as 0 | 90 | 180 | 270,
                  })
                }
                title="向右旋转 90°"
              >
                <RotateCw size={11} />
                右90°
              </button>
              <button
                className={`mini-btn geo-btn ${tr.flipH ? 'active' : ''}`}
                onClick={() => onUpdateTransform({ flipH: !tr.flipH })}
                title="水平镜像翻转"
              >
                <FlipHorizontal2 size={11} />
                镜像
              </button>
              <button
                className={`mini-btn geo-btn ${tr.flipV ? 'active' : ''}`}
                onClick={() => onUpdateTransform({ flipV: !tr.flipV })}
                title="垂直上下翻转"
              >
                <FlipVertical2 size={11} />
                翻转
              </button>
            </div>

            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateTransform({ rotate: 0 })}
              >
                <span>地平线微调</span>
                <ScrubbyValue
                  value={tr.rotate}
                  min={-45}
                  max={45}
                  step={0.5}
                  format={(v) => `${v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)}°`}
                  onChange={(v) => onUpdateTransform({ rotate: v })}
                  onReset={() => onUpdateTransform({ rotate: 0 })}
                />
              </div>
              <input
                type="range"
                min={-45}
                max={45}
                step={0.5}
                value={tr.rotate}
                onDoubleClick={() => onUpdateTransform({ rotate: 0 })}
                onChange={(e) => onUpdateTransform({ rotate: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div
                className="slider-label"
                onDoubleClick={() => onUpdateTransform({ scale: 1 })}
              >
                <span>画面缩放</span>
                <ScrubbyValue
                  value={Math.round((tr.scale || 1) * 100)}
                  min={100}
                  max={250}
                  step={1}
                  format={(v) => `${v}%`}
                  onChange={(v) => onUpdateTransform({ scale: Number((v / 100).toFixed(2)) })}
                  onReset={() => onUpdateTransform({ scale: 1 })}
                />
              </div>
              <input
                type="range"
                min={1}
                max={2.5}
                step={0.02}
                value={tr.scale || 1}
                onDoubleClick={() => onUpdateTransform({ scale: 1 })}
                onChange={(e) => onUpdateTransform({ scale: Number(e.target.value) })}
              />
            </div>

            <div className="geo-pan-grid">
              <div className="slider-row">
                <div
                  className="slider-label"
                  onDoubleClick={() => onUpdateTransform({ offsetX: 0 })}
                >
                  <span>水平 X</span>
                  <ScrubbyValue
                    value={tr.offsetX}
                    min={-50}
                    max={50}
                    step={1}
                    format={(v) => `${signed(v)}%`}
                    onChange={(v) => onUpdateTransform({ offsetX: v })}
                    onReset={() => onUpdateTransform({ offsetX: 0 })}
                  />
                </div>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={tr.offsetX}
                  onDoubleClick={() => onUpdateTransform({ offsetX: 0 })}
                  onChange={(e) => onUpdateTransform({ offsetX: Number(e.target.value) })}
                />
              </div>
              <div className="slider-row">
                <div
                  className="slider-label"
                  onDoubleClick={() => onUpdateTransform({ offsetY: 0 })}
                >
                  <span>垂直 Y</span>
                  <ScrubbyValue
                    value={tr.offsetY}
                    min={-50}
                    max={50}
                    step={1}
                    format={(v) => `${signed(v)}%`}
                    onChange={(v) => onUpdateTransform({ offsetY: v })}
                    onReset={() => onUpdateTransform({ offsetY: 0 })}
                  />
                </div>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={tr.offsetY}
                  onDoubleClick={() => onUpdateTransform({ offsetY: 0 })}
                  onChange={(e) => onUpdateTransform({ offsetY: Number(e.target.value) })}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Section 6: Dominant Color Swatches */}
      {colorAnalysis && (
        <div className="tool-section">
          <div className="tool-section-header" onClick={() => toggle('swatches')}>
            <span className="disclosure-left">
              <span className="caret">{collapsed.swatches ? '▸' : '▾'}</span>
              画面主色取样
            </span>
          </div>
          {!collapsed.swatches && (
            <div className="tool-section-content">
              <div className="swatch-strip">
                {colorAnalysis.swatches.map((s) => (
                  <div
                    key={s.hex}
                    className="swatch-cell"
                    onClick={() => onCopyHex(s.hex)}
                    title={`点击复制 ${s.hex}`}
                  >
                    <div className="swatch-bar" style={{ background: s.hex }} />
                    <span className="swatch-hex">{s.hex.slice(1)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
};
