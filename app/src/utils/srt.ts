import type { SubtitleCue, SubtitleStylePreset } from '../types';

export const DEFAULT_SUBTITLE_STYLE: {
  fontSize: number;
  color: string;
  style: SubtitleStylePreset;
  yPercent: number;
} = {
  fontSize: 42,
  color: '#ffffff',
  style: 'outline',
  yPercent: 88,
};

function makeCueId(): string {
  return `sub-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createSubtitleCue(
  start: number,
  duration = 2.5,
  text = '输入字幕内容'
): SubtitleCue {
  const s = Math.max(0, Number(start.toFixed(2)));
  const e = Number((s + Math.max(0.4, duration)).toFixed(2));
  return {
    id: makeCueId(),
    start: s,
    end: e,
    text,
    ...DEFAULT_SUBTITLE_STYLE,
  };
}

function parseSrtTimestamp(ts: string): number | null {
  const m = ts.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const ms = Number(m[4].padEnd(3, '0'));
  return Number((h * 3600 + min * 60 + sec + ms / 1000).toFixed(2));
}

function formatSrtTimestamp(sec: number): string {
  const safe = Math.max(0, sec);
  const totalMs = Math.round(safe * 1000);
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(
    2,
    '0'
  )},${String(ms).padStart(3, '0')}`;
}

/** Parse standard .srt content into SubtitleCue[] */
export function parseSrt(raw: string): SubtitleCue[] {
  const clean = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = clean.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.length > 0);
    if (lines.length < 2) continue;

    const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx === -1) continue;
    const parts = lines[timeLineIdx].split('-->');
    if (parts.length < 2) continue;

    const start = parseSrtTimestamp(parts[0]);
    const end = parseSrtTimestamp(parts[1].split(/\s+/)[0]);
    if (start === null || end === null || end <= start) continue;

    const text = lines.slice(timeLineIdx + 1).join('\n').trim();
    if (!text) continue;

    cues.push({
      id: makeCueId(),
      start,
      end,
      text,
      ...DEFAULT_SUBTITLE_STYLE,
    });
  }

  return cues.sort((a, b) => a.start - b.start);
}

/** Serialize SubtitleCue[] into standard UTF-8 .srt text */
export function serializeSrt(cues: SubtitleCue[]): string {
  const sorted = [...cues].sort((a, b) => a.start - b.start);
  return sorted
    .map(
      (c, i) =>
        `${i + 1}\n${formatSrtTimestamp(c.start)} --> ${formatSrtTimestamp(c.end)}\n${c.text.trim()}`
    )
    .join('\n\n');
}

/** Convert pasted multi-line script into sequential timeline cues starting at startAt */
export function generateCuesFromScript(
  script: string,
  startAt: number,
  secPerLine = 2.5
): SubtitleCue[] {
  const lines = script
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let cursor = Math.max(0, startAt);
  const dur = Math.max(0.5, secPerLine);
  return lines.map((line) => {
    const cue = createSubtitleCue(cursor, dur, line);
    cursor = Number((cursor + dur).toFixed(2));
    return cue;
  });
}
