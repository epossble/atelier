import React, { useMemo, useRef, useState } from 'react';
import {
  Blend,
  Copy,
  Eye,
  EyeOff,
  Magnet,
  Maximize2,
  MessageSquarePlus,
  Minus,
  MousePointer2,
  Plus,
  Redo2,
  Scissors,
  ScissorsLineDashed,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AudioClip,
  SubtitleCue,
  TimelineClip,
  TimelineTool,
} from '../types';
import { formatRulerTime } from '../utils/filters';
import { type ClipLayoutSlot, getTransitionDef } from '../utils/transitions';

interface TimelineProps {
  heightPx: number;
  clips: TimelineClip[];
  clipSlots: ClipLayoutSlot[];
  audioClips: AudioClip[];
  subtitles: SubtitleCue[];
  audioPeaksMap: Record<string, number[]>;
  videoFilmstripMap: Record<string, string[]>;
  selectedClipId: string | null;
  selectedAudioId: string | null;
  selectedSubtitleId: string | null;
  selectedTransitionClipId: string | null;
  currentTime: number;
  totalDuration: number;
  pxPerSec: number;
  activeTool: TimelineTool;
  snapEnabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  hideSubtitles: boolean;
  hideVideo: boolean;
  muteAudio: boolean;
  onToolChange: (tool: TimelineTool) => void;
  onToggleSnap: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomChange: (px: number) => void;
  onFitZoom: () => void;
  onToggleHideSubtitles: () => void;
  onToggleHideVideo: () => void;
  onToggleMuteAudio: () => void;
  onSelectClip: (id: string) => void;
  onSelectAudio: (id: string) => void;
  onSelectSubtitle: (id: string) => void;
  onSelectTransitionSeam: (clipId: string) => void;
  onAddSubtitleAtPlayhead: () => void;
  onUpdateSubtitleTiming: (id: string, start: number, end: number) => void;
  onTrimClip: (clipId: string, patch: { duration: number; trimStart?: number }) => void;
  onTrimAudio: (audioId: string, patch: { duration: number; trimStart: number }) => void;
  onReorderClip: (fromIndex: number, toIndex: number) => void;
  onSplitAtTime: (clipId: string, timeSec: number) => void;
  onSeek: (sec: number) => void;
  onSplit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export const Timeline: React.FC<TimelineProps> = ({
  heightPx,
  clips,
  clipSlots,
  audioClips,
  subtitles,
  audioPeaksMap,
  videoFilmstripMap,
  selectedClipId,
  selectedAudioId,
  selectedSubtitleId,
  selectedTransitionClipId,
  currentTime,
  totalDuration,
  pxPerSec,
  activeTool,
  snapEnabled,
  canUndo,
  canRedo,
  hideSubtitles,
  hideVideo,
  muteAudio,
  onToolChange,
  onToggleSnap,
  onUndo,
  onRedo,
  onZoomChange,
  onFitZoom,
  onToggleHideSubtitles,
  onToggleHideVideo,
  onToggleMuteAudio,
  onSelectClip,
  onSelectAudio,
  onSelectSubtitle,
  onSelectTransitionSeam,
  onAddSubtitleAtPlayhead,
  onUpdateSubtitleTiming,
  onTrimClip,
  onTrimAudio,
  onReorderClip,
  onSplitAtTime,
  onSeek,
  onSplit,
  onDuplicate,
  onDelete,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const [snapGuideSec, setSnapGuideSec] = useState<number | null>(null);
  const [razorHoverSec, setRazorHoverSec] = useState<number | null>(null);
  const [dragReorder, setDragReorder] = useState<{
    fromIdx: number;
    targetIdx: number;
    indicatorX: number;
  } | null>(null);

  const maxSubEnd = subtitles.reduce((m, s) => Math.max(m, s.end), 0);
  const maxAudEnd = audioClips.reduce((m, a) => Math.max(m, a.duration), 0);
  const trackDuration = Math.max(totalDuration + 6, maxSubEnd + 3, maxAudEnd + 2, 18);
  const trackWidth = Math.round(trackDuration * pxPerSec);

  // Collect snap anchors (playhead + clip boundaries)
  const snapAnchors = useMemo(() => {
    const pts = new Set<number>([0, currentTime]);
    for (const s of clipSlots) {
      pts.add(s.startSec);
      pts.add(s.endSec);
    }
    return Array.from(pts);
  }, [clipSlots, currentTime]);

  const snapTime = (rawSec: number, excludeSec?: number): { sec: number; snapped: number | null } => {
    if (!snapEnabled) return { sec: rawSec, snapped: null };
    const thresholdSec = Math.max(0.08, 9 / Math.max(4, pxPerSec));
    let best: number | null = null;
    let bestDist = thresholdSec;
    for (const a of snapAnchors) {
      if (excludeSec !== undefined && Math.abs(a - excludeSec) < 0.001) continue;
      const d = Math.abs(rawSec - a);
      if (d < bestDist) {
        bestDist = d;
        best = a;
      }
    }
    return best !== null ? { sec: best, snapped: best } : { sec: rawSec, snapped: null };
  };

  const handleTimelineWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 1.16 : 0.86;
      const next = Math.max(4, Math.min(120, Math.round(pxPerSec * delta)));
      onZoomChange(next);
    }
  };

  const startScrub = (e: React.PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas || totalDuration <= 0) return;
    e.preventDefault();

    const seekAtClientX = (clientX: number) => {
      const rect = canvas.getBoundingClientRect();
      const x = Math.max(0, clientX - rect.left);
      const raw = Math.min(totalDuration, Math.max(0, x / pxPerSec));
      const { sec, snapped } = snapTime(raw, currentTime);
      setSnapGuideSec(snapped);
      onSeek(Math.min(totalDuration, Math.max(0, sec)));
    };
    seekAtClientX(e.clientX);

    const onMove = (ev: PointerEvent) => seekAtClientX(ev.clientX);
    const onUp = () => {
      setSnapGuideSec(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startSubtitleDrag = (
    e: React.PointerEvent,
    cue: SubtitleCue,
    mode: 'move' | 'left' | 'right'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onSelectSubtitle(cue.id);
    const startX = e.clientX;
    const origStart = cue.start;
    const origEnd = cue.end;
    const dur = origEnd - origStart;

    const onMove = (ev: PointerEvent) => {
      const deltaSec = (ev.clientX - startX) / pxPerSec;
      const round2 = (v: number) => Number((Math.round(v * 20) / 20).toFixed(2));
      if (mode === 'move') {
        const rawStart = Math.max(0, origStart + deltaSec);
        const { sec, snapped } = snapTime(rawStart);
        setSnapGuideSec(snapped);
        const nextStart = round2(sec);
        onUpdateSubtitleTiming(cue.id, nextStart, round2(nextStart + dur));
      } else if (mode === 'left') {
        const rawStart = Math.max(0, Math.min(origEnd - 0.3, origStart + deltaSec));
        const { sec, snapped } = snapTime(rawStart);
        setSnapGuideSec(snapped);
        onUpdateSubtitleTiming(cue.id, round2(Math.min(origEnd - 0.3, sec)), origEnd);
      } else {
        const rawEnd = Math.max(origStart + 0.3, origEnd + deltaSec);
        const { sec, snapped } = snapTime(rawEnd);
        setSnapGuideSec(snapped);
        onUpdateSubtitleTiming(cue.id, origStart, round2(Math.max(origStart + 0.3, sec)));
      }
    };
    const onUp = () => {
      setSnapGuideSec(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startClipEdgeTrim = (
    e: React.PointerEvent,
    slot: ClipLayoutSlot,
    edge: 'left' | 'right'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onSelectClip(slot.clip.id);

    const startX = e.clientX;
    const origDur = slot.clip.duration;
    const origTrim = slot.clip.trimStart;
    const speed = slot.clip.speed || 1;
    const srcDur = slot.clip.sourceDuration ?? origDur * speed;

    const onMove = (ev: PointerEvent) => {
      const deltaSec = (ev.clientX - startX) / pxPerSec;
      if (edge === 'right') {
        const maxDur =
          slot.clip.kind === 'video'
            ? Math.max(0.4, (srcDur - origTrim) / speed)
            : 60;
        const rawEnd = slot.startSec + Math.max(0.4, Math.min(maxDur, origDur + deltaSec));
        const { sec, snapped } = snapTime(rawEnd, slot.endSec);
        setSnapGuideSec(snapped);
        const nextDur = Math.max(0.4, Math.min(maxDur, Number((sec - slot.startSec).toFixed(2))));
        onTrimClip(slot.clip.id, { duration: nextDur });
      } else {
        // Left-edge trim: adjusts trimStart & duration while keeping out-point stable
        if (slot.clip.kind === 'video') {
          const maxShift = origDur - 0.4;
          const minShift = -origTrim / speed;
          const clampedDelta = Math.max(minShift, Math.min(maxShift, deltaSec));
          const nextTrim = Number(Math.max(0, origTrim + clampedDelta * speed).toFixed(2));
          const nextDur = Number(Math.max(0.4, origDur - clampedDelta).toFixed(2));
          onTrimClip(slot.clip.id, { duration: nextDur, trimStart: nextTrim });
        } else {
          const nextDur = Number(Math.max(0.4, Math.min(60, origDur - deltaSec)).toFixed(2));
          onTrimClip(slot.clip.id, { duration: nextDur });
        }
      }
    };

    const onUp = () => {
      setSnapGuideSec(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startClipPointerDown = (e: React.PointerEvent, slot: ClipLayoutSlot) => {
    e.stopPropagation();

    // Razor tool: instant click-to-cut at exact pointer position!
    if (activeTool === 'razor') {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const clickSec = Math.max(0, (e.clientX - rect.left) / pxPerSec);
      onSplitAtTime(slot.clip.id, clickSec);
      return;
    }

    onSelectClip(slot.clip.id);
    if (clips.length <= 1) return;

    const startX = e.clientX;
    let dragging = false;
    let latestTarget = slot.index;

    const onMove = (ev: PointerEvent) => {
      if (!dragging && Math.abs(ev.clientX - startX) < 8) return;
      dragging = true;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const pointerX = ev.clientX - rect.left;

      // Find nearest insertion slot index
      let targetIdx = clipSlots.length - 1;
      let indicatorX = (clipSlots[clipSlots.length - 1]?.endSec ?? 0) * pxPerSec;
      for (let i = 0; i < clipSlots.length; i++) {
        const s = clipSlots[i];
        const midX = ((s.startSec + s.endSec) / 2) * pxPerSec;
        if (pointerX < midX) {
          targetIdx = i;
          indicatorX = s.startSec * pxPerSec;
          break;
        }
      }
      latestTarget = targetIdx;
      setDragReorder({ fromIdx: slot.index, targetIdx, indicatorX });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (dragging && latestTarget !== slot.index) {
        onReorderClip(slot.index, latestTarget);
      }
      setDragReorder(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startAudioEdgeTrim = (
    e: React.PointerEvent,
    ac: AudioClip,
    edge: 'left' | 'right'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onSelectAudio(ac.id);
    const startX = e.clientX;
    const origDur = ac.duration;
    const origTrim = ac.trimStart;
    const srcDur = ac.sourceDuration;

    const onMove = (ev: PointerEvent) => {
      const deltaSec = (ev.clientX - startX) / pxPerSec;
      if (edge === 'right') {
        const maxDur = Math.max(0.5, srcDur - origTrim);
        const rawEnd = Math.max(0.5, Math.min(maxDur, origDur + deltaSec));
        const { sec, snapped } = snapTime(rawEnd);
        setSnapGuideSec(snapped);
        onTrimAudio(ac.id, {
          trimStart: origTrim,
          duration: Number(Math.max(0.5, Math.min(maxDur, sec)).toFixed(2)),
        });
      } else {
        const maxShift = origDur - 0.5;
        const minShift = -origTrim;
        const clamped = Math.max(minShift, Math.min(maxShift, deltaSec));
        onTrimAudio(ac.id, {
          trimStart: Number(Math.max(0, origTrim + clamped).toFixed(2)),
          duration: Number(Math.max(0.5, origDur - clamped).toFixed(2)),
        });
      }
    };

    const onUp = () => {
      setSnapGuideSec(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const tickStep =
    pxPerSec >= 64
      ? 1
      : pxPerSec >= 32
      ? 2
      : pxPerSec >= 14
      ? 5
      : pxPerSec >= 7
      ? 10
      : 30;
  const ticks: Array<{ sec: number; major: boolean }> = [];
  const subStep = tickStep / 2;
  for (let s = 0; s <= Math.ceil(trackDuration); s += subStep) {
    const rounded = Number(s.toFixed(2));
    ticks.push({ sec: rounded, major: Math.abs(rounded % tickStep) < 0.01 });
  }

  const hasSelection = Boolean(selectedClipId || selectedAudioId || selectedSubtitleId);

  return (
    <footer
      className="timeline-dock"
      style={{ height: heightPx }}
      onWheel={handleTimelineWheel}
    >
      {/* CapCut / Premiere Pro High-Density Icon Toolbar */}
      <div className="timeline-toolbar">
        <div className="tl-tools-left">
          <div className="tl-tool-group" role="group" aria-label="时间线工具">
            <button
              className={`tl-icon-btn ${activeTool === 'select' ? 'active' : ''}`}
              onClick={() => onToolChange('select')}
              title="选择与拖拽工具 (V)"
            >
              <MousePointer2 size={13} />
            </button>
            <button
              className={`tl-icon-btn ${activeTool === 'razor' ? 'active razor' : ''}`}
              onClick={() => onToolChange('razor')}
              title="剃刀分割工具 (C) — 点击片段任意处即刻切断"
            >
              <Scissors size={13} />
            </button>
          </div>

          <div className="tl-sep" />

          <button
            className="tl-icon-btn"
            onClick={onUndo}
            disabled={!canUndo}
            title="撤销 (Ctrl+Z)"
          >
            <Undo2 size={13} />
          </button>
          <button
            className="tl-icon-btn"
            onClick={onRedo}
            disabled={!canRedo}
            title="重做 (Ctrl+Shift+Z)"
          >
            <Redo2 size={13} />
          </button>

          <div className="tl-sep" />

          <button
            className="tl-btn"
            onClick={onSplit}
            disabled={!selectedClipId && clips.length === 0}
            title="在播放头位置分割 (S)"
          >
            <ScissorsLineDashed size={13} />
            <span>分割</span>
          </button>
          <button
            className="tl-icon-btn"
            onClick={onDuplicate}
            disabled={!selectedClipId}
            title="复制选中片段"
          >
            <Copy size={13} />
          </button>
          <button
            className="tl-icon-btn danger"
            onClick={onDelete}
            disabled={!hasSelection}
            title="删除选中项 (Delete)"
          >
            <Trash2 size={13} />
          </button>

          <div className="tl-sep" />

          <button
            className="tl-btn accent-sub"
            onClick={onAddSubtitleAtPlayhead}
            title="在当前播放头插入字幕 (T)"
          >
            <MessageSquarePlus size={13} />
            <span>字幕</span>
          </button>
        </div>

        <div className="tl-tools-right">
          <button
            className={`tl-icon-btn ${snapEnabled ? 'active' : ''}`}
            onClick={onToggleSnap}
            title="磁吸对齐开关 (N)"
          >
            <Magnet size={13} />
          </button>
          <button
            className="tl-icon-btn"
            onClick={onFitZoom}
            disabled={totalDuration <= 0}
            title="缩放适配全部片段"
          >
            <Maximize2 size={12} />
          </button>

          <div className="tl-sep" />

          <button
            className="tl-icon-btn"
            onClick={() => onZoomChange(Math.max(4, Math.round(pxPerSec * 0.78)))}
            title="缩小时间线 (Ctrl+滚轮)"
          >
            <Minus size={12} />
          </button>
          <input
            type="range"
            min={4}
            max={120}
            value={pxPerSec}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            className="tl-zoom-slider"
            title="时间线缩放 (Ctrl+滚轮)"
          />
          <button
            className="tl-icon-btn"
            onClick={() => onZoomChange(Math.min(120, Math.round(pxPerSec * 1.28)))}
            title="放大时间线 (Ctrl+滚轮)"
          >
            <Plus size={12} />
          </button>
        </div>
      </div>

      {/* Multi-Track Area: T1 Subtitle -> V1 Video -> A1 Audio */}
      <div className="timeline-body">
        <div className="track-headers">
          <div className="track-header-spacer">TC</div>
          <div className="track-header sub-header">
            <span className="track-pill sub">T1</span>
            <button
              className={`track-ctrl-btn ${hideSubtitles ? 'off' : ''}`}
              onClick={onToggleHideSubtitles}
              title={hideSubtitles ? '显示字幕轨' : '隐藏字幕轨'}
            >
              {hideSubtitles ? <EyeOff size={11} /> : <Eye size={11} />}
            </button>
          </div>
          <div className="track-header vid-header">
            <span className="track-pill vid">V1</span>
            <button
              className={`track-ctrl-btn ${hideVideo ? 'off' : ''}`}
              onClick={onToggleHideVideo}
              title={hideVideo ? '显示视频轨' : '隐藏视频轨'}
            >
              {hideVideo ? <EyeOff size={11} /> : <Eye size={11} />}
            </button>
          </div>
          <div className="track-header aud-header">
            <span className="track-pill aud">A1</span>
            <button
              className={`track-ctrl-btn ${muteAudio ? 'off' : ''}`}
              onClick={onToggleMuteAudio}
              title={muteAudio ? '取消静音' : '静音背景音轨'}
            >
              {muteAudio ? <VolumeX size={11} /> : <Volume2 size={11} />}
            </button>
          </div>
        </div>

        <div className="timeline-scroll" ref={scrollRef}>
          <div
            className={`timeline-canvas ${activeTool === 'razor' ? 'razor-mode' : ''}`}
            ref={canvasRef}
            style={{ width: trackWidth }}
            onPointerMove={(e) => {
              if (activeTool !== 'razor' || !canvasRef.current) return;
              const rect = canvasRef.current.getBoundingClientRect();
              setRazorHoverSec(Math.max(0, (e.clientX - rect.left) / pxPerSec));
            }}
            onPointerLeave={() => setRazorHoverSec(null)}
          >
            {/* Precision Timecode Ruler */}
            <div className="time-ruler" onPointerDown={startScrub}>
              {ticks.map((t) => (
                <div
                  key={t.sec}
                  className={`ruler-tick ${t.major ? 'major' : 'minor'}`}
                  style={{ left: t.sec * pxPerSec }}
                >
                  {t.major && <span>{formatRulerTime(t.sec)}</span>}
                </div>
              ))}
            </div>

            {/* T1 Subtitle Track */}
            <div
              className={`track-lane sub-lane ${hideSubtitles ? 'track-muted' : ''}`}
              onPointerDown={startScrub}
            >
              {subtitles.length === 0 ? (
                <div className="lane-placeholder">
                  T1 字幕轨 — 按 T 插入字幕，支持磁吸拖拽与左右拉边
                </div>
              ) : (
                subtitles.map((cue) => {
                  const leftPx = cue.start * pxPerSec;
                  const widthPx = Math.max(18, (cue.end - cue.start) * pxPerSec);
                  const isSel = cue.id === selectedSubtitleId;
                  return (
                    <div
                      key={cue.id}
                      className={`sub-block ${isSel ? 'selected' : ''}`}
                      style={{ left: leftPx, width: widthPx }}
                      onPointerDown={(e) => startSubtitleDrag(e, cue, 'move')}
                      title={`${cue.text}\n${cue.start.toFixed(2)}s - ${cue.end.toFixed(2)}s`}
                    >
                      <div
                        className="edge-handle left"
                        onPointerDown={(e) => startSubtitleDrag(e, cue, 'left')}
                      />
                      <span className="sub-block-text">{cue.text.replace(/\n/g, ' / ')}</span>
                      <div
                        className="edge-handle right"
                        onPointerDown={(e) => startSubtitleDrag(e, cue, 'right')}
                      />
                    </div>
                  );
                })
              )}
            </div>

            {/* V1 Video & Photo Main Track (Filmstrip + Drag Reorder + Edge Trim + Transition Seams) */}
            <div
              className={`track-lane video-lane ${hideVideo ? 'track-muted' : ''}`}
              onPointerDown={startScrub}
            >
              {clips.length === 0 ? (
                <div className="lane-placeholder">
                  V1 主轨道 — 点击或拖入照片/视频开始剪辑
                </div>
              ) : (
                <>
                  {clipSlots.map((slot) => {
                    const { clip, index, startSec, endSec } = slot;
                    const leftPx = startSec * pxPerSec;
                    const widthPx = Math.max(8, (endSec - startSec) * pxPerSec);
                    const isSel = clip.id === selectedClipId;
                    const isDraggingThis = dragReorder?.fromIdx === index;
                    const frames =
                      clip.kind === 'video' ? videoFilmstripMap[clip.assetId] : undefined;
                    const speed = clip.speed || 1;

                    return (
                      <div
                        key={clip.id}
                        className={`clip-block ${clip.kind} ${isSel ? 'selected' : ''} ${
                          isDraggingThis ? 'dragging' : ''
                        }`}
                        style={{
                          left: leftPx,
                          width: Math.max(8, widthPx - 1),
                          zIndex: isSel ? 4 : 2,
                        }}
                        onPointerDown={(e) => startClipPointerDown(e, slot)}
                      >
                        {/* Filmstrip Background (Images tile smoothly; Videos show real extracted frames!) */}
                        {clip.kind === 'image' ? (
                          <div
                            className="clip-filmstrip-bg"
                            style={{ backgroundImage: `url("${clip.url}")` }}
                          />
                        ) : frames && frames.length > 0 ? (
                          <div className="clip-video-strip">
                            {frames.map((src, idx) => (
                              <img key={idx} src={src} alt="" draggable={false} />
                            ))}
                          </div>
                        ) : null}

                        {/* Edge Trim Handles (Select tool) */}
                        {activeTool === 'select' && (
                          <>
                            <div
                              className="edge-handle left clip-trim"
                              onPointerDown={(e) => startClipEdgeTrim(e, slot, 'left')}
                              title="拖动裁剪入点"
                            />
                            <div
                              className="edge-handle right clip-trim"
                              onPointerDown={(e) => startClipEdgeTrim(e, slot, 'right')}
                              title="拖动裁剪时长"
                            />
                          </>
                        )}

                        <div className="clip-content">
                          <div className="clip-top-bar">
                            <span className="clip-title" title={clip.name}>
                              {clip.name}
                            </span>
                            {Math.abs(speed - 1) > 0.01 && (
                              <span className="clip-flag speed">{speed.toFixed(2).replace(/\.?0+$/, '')}x</span>
                            )}
                          </div>
                          <div className="clip-bottom-row">
                            <span>{clip.duration.toFixed(1)}s</span>
                            {clip.adjust.presetId !== 'original' && (
                              <span className="clip-flag lut">LUT</span>
                            )}
                            {(clip.effects || []).some((fx) => fx.enabled) && (
                              <span className="clip-flag fx">
                                FX·{(clip.effects || []).filter((fx) => fx.enabled).length}
                              </span>
                            )}
                            {clip.watermarkStyle !== 'none' && (
                              <span className="clip-flag">WM</span>
                            )}
                            {clip.textOverlay.trim() && (
                              <span className="clip-flag">TXT</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* CapCut-style Seam Transition Badges between adjacent V1 clips */}
                  {clipSlots.slice(0, -1).map((slot) => {
                    const seamSec = slot.endSec - slot.overlapOut / 2;
                    const seamX = seamSec * pxPerSec;
                    const transDef = getTransitionDef(slot.clip.transitionOut?.type);
                    const isSelectedSeam = selectedTransitionClipId === slot.clip.id;
                    return (
                      <button
                        key={`seam-${slot.clip.id}`}
                        className={`seam-trans-btn ${transDef ? 'has-trans' : ''} ${
                          isSelectedSeam ? 'active' : ''
                        }`}
                        style={{ left: seamX }}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTransitionSeam(slot.clip.id);
                        }}
                        title={
                          transDef
                            ? `转场：${transDef.name} (${(
                                slot.clip.transitionOut?.duration ?? 0.8
                              ).toFixed(1)}s) — 点击修改`
                            : '点击添加片段转场'
                        }
                      >
                        <Blend size={10} />
                      </button>
                    );
                  })}
                </>
              )}

              {/* Reorder Drop Indicator */}
              {dragReorder && (
                <div
                  className="reorder-drop-line"
                  style={{ left: dragReorder.indicatorX }}
                />
              )}
            </div>

            {/* A1 Audio Track (Emerald Waveform + Edge Trim) */}
            <div
              className={`track-lane audio-lane ${muteAudio ? 'track-muted' : ''}`}
              onPointerDown={startScrub}
            >
              {audioClips.length === 0 ? (
                <div className="lane-placeholder">A1 音频轨 — 从左侧导入背景配乐</div>
              ) : (
                audioClips.map((a) => {
                  const peaks = audioPeaksMap[a.assetId] || [];
                  const widthPx = Math.max(48, a.duration * pxPerSec);
                  const volLinePct = Math.max(8, Math.min(92, (a.volume / 150) * 100));
                  return (
                    <div
                      key={a.id}
                      className={`audio-block ${a.id === selectedAudioId ? 'selected' : ''}`}
                      style={{ left: 0, width: widthPx }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSelectAudio(a.id);
                      }}
                    >
                      <div
                        className="edge-handle left audio-trim"
                        onPointerDown={(e) => startAudioEdgeTrim(e, a, 'left')}
                        title="拖动裁剪音频入点"
                      />
                      <div
                        className="edge-handle right audio-trim"
                        onPointerDown={(e) => startAudioEdgeTrim(e, a, 'right')}
                        title="拖动裁剪音频时长"
                      />
                      {peaks.length > 0 && (
                        <div className="audio-waveform" aria-hidden="true">
                          {peaks.map((pk, idx) => (
                            <span
                              key={idx}
                              className="wave-bar"
                              style={{ height: `${Math.max(12, Math.round(pk * 100))}%` }}
                            />
                          ))}
                        </div>
                      )}
                      <div
                        className="audio-vol-line"
                        style={{ bottom: `${volLinePct}%` }}
                        title={`音量 ${a.volume}%`}
                      />
                      <div className="audio-label-row">
                        <span className="clip-title">{a.name}</span>
                        <span className="audio-meta">
                          {a.volume}% · {a.duration.toFixed(1)}s
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Magnetic Snap Reference Line */}
            {snapGuideSec !== null && (
              <div
                className="snap-guide-line"
                style={{ left: snapGuideSec * pxPerSec }}
              />
            )}

            {/* Razor Hover Cut Line */}
            {activeTool === 'razor' && razorHoverSec !== null && (
              <div
                className="razor-guide-line"
                style={{ left: razorHoverSec * pxPerSec }}
              />
            )}

            {/* Precision Playhead */}
            <div
              className="playhead"
              style={{ left: currentTime * pxPerSec }}
              onPointerDown={startScrub}
            >
              <div className="playhead-head" />
              <div className="playhead-line" />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};
