import React, { useState } from 'react';
import { X } from 'lucide-react';
import type {
  ExportFps,
  ExportQuality,
  ExportResolution,
  ProjectAspect,
} from '../types';
import { formatTime, resolveExportDimensions } from '../utils/filters';

export interface Mp4ExportOptions {
  resolution: ExportResolution;
  fps: ExportFps;
  quality: ExportQuality;
  crf: number;
  width: number;
  height: number;
}

export interface FrameExportOptions {
  resolution: ExportResolution;
  format: 'image/jpeg' | 'image/png';
  width: number;
  height: number;
}

interface ExportModalProps {
  mode: 'video' | 'frame';
  aspect: ProjectAspect;
  clipCount: number;
  subtitleCount: number;
  totalDuration: number;
  hasAudio: boolean;
  exporting: { active: boolean; percent: number };
  onClose: () => void;
  onStartMp4: (opts: Mp4ExportOptions) => void;
  onStartFrame: (opts: FrameExportOptions) => void;
  onCancelRender: () => void;
}

const QUALITY_MAP: Record<ExportQuality, { label: string; desc: string; crf: number }> = {
  share: { label: '轻量 (CRF 23)', desc: '体积优先', crf: 23 },
  high: { label: '标准高画质 (CRF 19)', desc: '推荐平衡', crf: 19 },
  master: { label: '母带级 (CRF 16)', desc: '高码率归档', crf: 16 },
};

export const ExportModal: React.FC<ExportModalProps> = ({
  mode,
  aspect,
  clipCount,
  subtitleCount,
  totalDuration,
  hasAudio,
  exporting,
  onClose,
  onStartMp4,
  onStartFrame,
  onCancelRender,
}) => {
  const [resolution, setResolution] = useState<ExportResolution>('1080p');
  const [fps, setFps] = useState<ExportFps>(30);
  const [quality, setQuality] = useState<ExportQuality>('high');
  const [frameFormat, setFrameFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');

  const dims = resolveExportDimensions(aspect, resolution);

  return (
    <div className="modal-backdrop" onClick={() => !exporting.active && onClose()}>
      <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>{mode === 'video' ? '导出视频序列 (H.264 / MP4)' : '导出当前静帧'}</span>
          {!exporting.active && (
            <button className="square-icon-btn" onClick={onClose} title="关闭">
              <X size={13} />
            </button>
          )}
        </div>

        <div className="modal-body">
          {exporting.active ? (
            <div className="export-rendering-box">
              <div className="export-spec-summary">
                <span>
                  {dims.width}×{dims.height} · {fps}fps · H.264
                </span>
                <span className="export-pct">{exporting.percent}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${exporting.percent}%` }} />
              </div>
              <div className="modal-footer">
                <span className="export-hint">FFmpeg 正在编码输出...</span>
                <button className="flat-btn" onClick={onCancelRender}>
                  中止渲染
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="export-row">
                <label className="export-row-label">分辨率</label>
                <div className="seg-row three">
                  {(
                    [
                      ['1080p', '1080P'],
                      ['2k', '2K QHD'],
                      ['4k', '4K UHD'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      className={`mini-btn ${resolution === id ? 'active' : ''}`}
                      onClick={() => setResolution(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {mode === 'video' ? (
                <>
                  <div className="export-row">
                    <label className="export-row-label">帧率</label>
                    <div className="seg-row three">
                      {([24, 30, 60] as const).map((v) => (
                        <button
                          key={v}
                          className={`mini-btn ${fps === v ? 'active' : ''}`}
                          onClick={() => setFps(v)}
                        >
                          {v} fps
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="export-row">
                    <label className="export-row-label">编码品质</label>
                    <div className="seg-row three">
                      {(['share', 'high', 'master'] as const).map((q) => (
                        <button
                          key={q}
                          className={`mini-btn ${quality === q ? 'active' : ''}`}
                          onClick={() => setQuality(q)}
                        >
                          {QUALITY_MAP[q].label.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="export-spec-table">
                    <div>
                      <span>输出像素</span>
                      <strong>
                        {dims.width} × {dims.height} ({aspect})
                      </strong>
                    </div>
                    <div>
                      <span>序列时长</span>
                      <strong>
                        {clipCount} 片段 · 00:{formatTime(totalDuration)}
                      </strong>
                    </div>
                    <div>
                      <span>音频流</span>
                      <strong>{hasAudio ? 'AAC 192 kbps 立体声' : '无音轨'}</strong>
                    </div>
                    <div>
                      <span>T1 字幕烧录</span>
                      <strong>{subtitleCount > 0 ? `${subtitleCount} 条硬字幕` : '无字幕'}</strong>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="export-row">
                    <label className="export-row-label">编码格式</label>
                    <div className="seg-row">
                      <button
                        className={`mini-btn ${frameFormat === 'image/jpeg' ? 'active' : ''}`}
                        onClick={() => setFrameFormat('image/jpeg')}
                      >
                        JPEG (95%)
                      </button>
                      <button
                        className={`mini-btn ${frameFormat === 'image/png' ? 'active' : ''}`}
                        onClick={() => setFrameFormat('image/png')}
                      >
                        PNG (无损)
                      </button>
                    </div>
                  </div>

                  <div className="export-spec-table">
                    <div>
                      <span>输出像素</span>
                      <strong>
                        {dims.width} × {dims.height} ({aspect})
                      </strong>
                    </div>
                  </div>
                </>
              )}

              <div className="modal-footer">
                <button className="flat-btn" onClick={onClose}>
                  取消
                </button>
                {mode === 'video' ? (
                  <button
                    className="flat-btn primary"
                    onClick={() =>
                      onStartMp4({
                        resolution,
                        fps,
                        quality,
                        crf: QUALITY_MAP[quality].crf,
                        width: dims.width,
                        height: dims.height,
                      })
                    }
                  >
                    导出 MP4...
                  </button>
                ) : (
                  <button
                    className="flat-btn primary"
                    onClick={() =>
                      onStartFrame({
                        resolution,
                        format: frameFormat,
                        width: dims.width,
                        height: dims.height,
                      })
                    }
                  >
                    导出图像...
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
