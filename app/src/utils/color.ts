import type {
  ColorAdjust,
  ColorAnalysis,
  SubtitleCue,
  Swatch,
  TimelineClip,
} from '../types';
import { computeLetterboxFraction, hasActiveSvgShaderEffects } from './effects';
import {
  buildCssFilter,
  DEFAULT_TRANSFORM,
  hasAdvancedRetouchShader,
} from './filters';

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function analyzeMediaFrameColors(
  source: HTMLImageElement | HTMLVideoElement,
  adjust?: ColorAdjust,
  k = 5
): ColorAnalysis | null {
  const natW =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const natH =
    source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!natW || !natH) return null;

  const maxSide = 112;
  const scale = Math.min(1, maxSide / Math.max(natW, natH));
  const cw = Math.max(12, Math.round(natW * scale));
  const ch = Math.max(12, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  try {
    if (adjust) {
      ctx.filter = buildCssFilter(adjust);
    }
    ctx.drawImage(source, 0, 0, cw, ch);
  } catch {
    return null;
  }

  const { data } = ctx.getImageData(0, 0, cw, ch);
  const pixels: Array<[number, number, number]> = [];
  let sumWarmth = 0;
  let sumLum = 0;

  const bins = 64;
  const rHist = new Array<number>(bins).fill(0);
  const gHist = new Array<number>(bins).fill(0);
  const bHist = new Array<number>(bins).fill(0);
  const lHist = new Array<number>(bins).fill(0);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;

    rHist[Math.min(bins - 1, r >> 2)]++;
    gHist[Math.min(bins - 1, g >> 2)]++;
    bHist[Math.min(bins - 1, b >> 2)]++;
    lHist[Math.min(bins - 1, Math.floor(luma / 4))]++;

    pixels.push([r, g, b]);
    sumWarmth += (r * 0.7 + g * 0.3 - b) / 255;
    sumLum += luma / 255;
  }
  if (!pixels.length) return null;

  const maxBin = Math.max(1, ...rHist, ...gHist, ...bHist, ...lHist);
  const norm = (arr: number[]) => arr.map((v) => Math.min(1, v / maxBin));

  const centroids: Array<[number, number, number]> = [];
  const step = Math.max(1, Math.floor(pixels.length / k));
  for (let i = 0; i < k; i++) {
    const p = pixels[Math.min(pixels.length - 1, i * step)];
    centroids.push([p[0], p[1], p[2]]);
  }

  const counts = new Array<number>(k).fill(0);
  for (let iter = 0; iter < 7; iter++) {
    const sums: Array<[number, number, number]> = Array.from({ length: k }, () => [0, 0, 0]);
    counts.fill(0);
    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i];
      let best = 0;
      let bestDist = Infinity;
      for (let c = 0; c < k; c++) {
        const ctr = centroids[c];
        const dr = p[0] - ctr[0];
        const dg = p[1] - ctr[1];
        const db = p[2] - ctr[2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      sums[best][0] += p[0];
      sums[best][1] += p[1];
      sums[best][2] += p[2];
      counts[best]++;
    }
    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        centroids[c] = [
          sums[c][0] / counts[c],
          sums[c][1] / counts[c],
          sums[c][2] / counts[c],
        ];
      }
    }
  }

  const total = pixels.length;
  const swatches: Swatch[] = centroids
    .map((ctr, idx) => {
      const rgb: [number, number, number] = [
        Math.round(ctr[0]),
        Math.round(ctr[1]),
        Math.round(ctr[2]),
      ];
      return { hex: rgbToHex(rgb[0], rgb[1], rgb[2]), rgb, ratio: counts[idx] / total };
    })
    .filter((s) => s.ratio > 0.005)
    .sort((a, b) => b.ratio - a.ratio);

  const warmth = Math.max(-100, Math.min(100, Math.round((sumWarmth / total) * 140)));
  const warmthLabel = warmth >= 18 ? '暖色调' : warmth <= -18 ? '冷色调' : '中性平衡';
  const brightness = Math.round((sumLum / total) * 100);
  const brightnessLabel = brightness >= 65 ? '高调明亮' : brightness <= 35 ? '低调深沉' : '中调层次';

  return {
    swatches,
    warmth,
    warmthLabel,
    brightness,
    brightnessLabel,
    histogram: {
      r: norm(rHist),
      g: norm(gHist),
      b: norm(bHist),
      luma: norm(lHist),
    },
  };
}

/** Render current graded frame (with optional Leica EXIF bar / Cinema badge & text) to JPEG/PNG DataURL */
export function renderFrameToDataUrl(
  source: HTMLImageElement | HTMLVideoElement,
  clip: TimelineClip,
  outW: number,
  outH: number,
  format: 'image/jpeg' | 'image/png' = 'image/jpeg',
  activeSubtitles: SubtitleCue[] = []
): string {
  const natW =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const natH =
    source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!natW || !natH) return '';

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const isLeica = clip.watermarkStyle === 'leica-bar';
  const barH = isLeica ? Math.round(outH * 0.11) : 0;
  const contentH = outH - barH;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, outW, contentH);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, outW, contentH);
  ctx.clip();
  const baseFilter = buildCssFilter(clip.adjust);
  const svgFilterSuffix =
    (hasActiveSvgShaderEffects(clip.effects) || hasAdvancedRetouchShader(clip.adjust)) &&
    typeof document !== 'undefined' &&
    document.getElementById('atelier-active-fx-filter')
      ? ' url(#atelier-active-fx-filter)'
      : '';
  ctx.filter = `${baseFilter}${svgFilterSuffix}`;

  const tr = clip.transform ?? DEFAULT_TRANSFORM;
  const totalDeg = (tr.rotate90 || 0) + (tr.rotate || 0);
  const scaleX = (tr.flipH ? -1 : 1) * (tr.scale || 1);
  const scaleY = (tr.flipV ? -1 : 1) * (tr.scale || 1);
  const panX = ((tr.offsetX || 0) / 100) * outW;
  const panY = ((tr.offsetY || 0) / 100) * contentH;

  ctx.translate(outW / 2 + panX, contentH / 2 + panY);
  if (Math.abs(totalDeg) > 0.01) {
    ctx.rotate((totalDeg * Math.PI) / 180);
  }
  ctx.scale(scaleX, scaleY);
  ctx.translate(-outW / 2, -contentH / 2);

  const srcRatio = natW / natH;
  const dstRatio = outW / contentH;
  let drawW: number;
  let drawH: number;
  let drawX = 0;
  let drawY = 0;

  if (clip.fitMode === 'contain') {
    if (srcRatio > dstRatio) {
      drawW = outW;
      drawH = outW / srcRatio;
      drawY = (contentH - drawH) / 2;
    } else {
      drawH = contentH;
      drawW = contentH * srcRatio;
      drawX = (outW - drawW) / 2;
    }
  } else {
    if (srcRatio > dstRatio) {
      drawH = contentH;
      drawW = contentH * srcRatio;
      drawX = (outW - drawW) / 2;
    } else {
      drawW = outW;
      drawH = outW / srcRatio;
      drawY = (contentH - drawH) / 2;
    }
  }

  ctx.drawImage(source, drawX, drawY, drawW, drawH);
  ctx.restore();

  // Render retouch vignette (from Darkroom Color panel)
  const rtVig = clip.adjust.vignette ?? 0;
  if (Math.abs(rtVig) >= 2) {
    const maxR = Math.hypot(outW / 2, contentH / 2);
    const grad = ctx.createRadialGradient(
      outW / 2,
      contentH / 2,
      maxR * 0.42,
      outW / 2,
      contentH / 2,
      maxR
    );
    if (rtVig > 0) {
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${((rtVig / 100) * 0.85).toFixed(3)})`);
    } else {
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, `rgba(255,255,255,${((-rtVig / 50) * 0.35).toFixed(3)})`);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outW, contentH);
  }

  // Render overlay-level AE effects (Vignette, 35mm Grain, Cinema Letterbox) in exact stack order
  const activeEffects = (clip.effects || []).filter((fx) => fx.enabled);
  for (const fx of activeEffects) {
    const p = fx.params || {};
    if (fx.type === 'vignette') {
      const amt = Math.max(0.05, Math.min(1, (p.amount ?? 50) / 100));
      const mid = Math.max(0.2, Math.min(0.85, (p.midpoint ?? 52) / 100));
      const maxR = Math.hypot(outW / 2, contentH / 2);
      const grad = ctx.createRadialGradient(
        outW / 2,
        contentH / 2,
        maxR * mid * 0.55,
        outW / 2,
        contentH / 2,
        maxR
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${(amt * 0.88).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, outW, contentH);
    } else if (fx.type === 'grain') {
      const amt = Math.max(5, Math.min(80, p.amount ?? 26));
      const grainScale = Math.max(1, p.size ?? 1.5);
      const gw = Math.max(64, Math.round(outW / (grainScale * 2)));
      const gh = Math.max(64, Math.round(contentH / (grainScale * 2)));
      const gCanvas = document.createElement('canvas');
      gCanvas.width = gw;
      gCanvas.height = gh;
      const gCtx = gCanvas.getContext('2d');
      if (gCtx) {
        const imgData = gCtx.createImageData(gw, gh);
        const buf = imgData.data;
        let seed = 1337;
        for (let i = 0; i < buf.length; i += 4) {
          seed = (seed * 16807) % 2147483647;
          const v = (seed & 255);
          buf[i] = v;
          buf[i + 1] = v;
          buf[i + 2] = v;
          buf[i + 3] = Math.round((amt / 100) * 68);
        }
        gCtx.putImageData(imgData, 0, 0);
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        ctx.drawImage(gCanvas, 0, 0, outW, contentH);
        ctx.restore();
      }
    } else if (fx.type === 'letterbox') {
      const frac = computeLetterboxFraction(outW, contentH, p.aspect || 239);
      if (frac > 0.005) {
        const barPx = Math.round(contentH * frac);
        const op = Math.max(0.1, Math.min(1, (p.opacity ?? 100) / 100));
        ctx.fillStyle = `rgba(0,0,0,${op.toFixed(2)})`;
        ctx.fillRect(0, 0, outW, barPx);
        ctx.fillRect(0, contentH - barPx, outW, barPx);
      }
    } else if (fx.type === 'light-leak') {
      const op = Math.max(0.08, Math.min(0.85, (p.intensity ?? 42) / 100));
      const pos = p.position ?? 0;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const grad =
        pos === 1
          ? ctx.createLinearGradient(outW, 0, outW * 0.45, 0)
          : ctx.createLinearGradient(0, 0, outW * 0.55, 0);
      grad.addColorStop(0, `rgba(255,112,48,${op.toFixed(2)})`);
      grad.addColorStop(0.45, `rgba(255,180,75,${(op * 0.45).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(255,180,75,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, outW, contentH);
      if (pos === 2) {
        const gradR = ctx.createLinearGradient(outW, 0, outW * 0.65, 0);
        gradR.addColorStop(0, `rgba(255,155,60,${(op * 0.85).toFixed(2)})`);
        gradR.addColorStop(1, 'rgba(255,155,60,0)');
        ctx.fillStyle = gradR;
        ctx.fillRect(0, 0, outW, contentH);
      }
      ctx.restore();
    } else if (fx.type === 'film-border') {
      const pct = Math.max(2, Math.min(12, p.thickness ?? 5)) / 100;
      const tone = p.tone ?? 0;
      const borderPx = Math.max(8, Math.round(Math.min(outW, contentH) * pct));
      ctx.fillStyle = tone === 1 ? '#ece4d4' : tone === 2 ? '#0c0c0e' : '#f4f4f2';
      ctx.fillRect(0, 0, outW, borderPx);
      ctx.fillRect(0, contentH - borderPx, outW, borderPx);
      ctx.fillRect(0, 0, borderPx, contentH);
      ctx.fillRect(outW - borderPx, 0, borderPx, contentH);
    }
  }

  // EXIF / Technical Watermark
  const wmSummary =
    clip.customWatermark?.trim() || clip.meta?.watermarkSummary || clip.name;
  if (isLeica) {
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(0, contentH, outW, barH);
    const wmSize = Math.max(16, Math.round(outH * 0.023));
    ctx.font = `600 ${wmSize}px "Segoe UI", "Microsoft YaHei UI", sans-serif`;
    const textW = ctx.measureText(wmSummary).width;
    const dotR = Math.max(4, Math.round(wmSize * 0.24));
    const gap = Math.round(dotR * 2.2);
    const totalW = dotR * 2 + gap + textW;
    const startX = (outW - totalW) / 2;
    const midY = contentH + barH / 2;

    // Signature Leica Red Dot
    ctx.beginPath();
    ctx.arc(startX + dotR, midY, dotR, 0, Math.PI * 2);
    ctx.fillStyle = '#e12d39';
    ctx.fill();

    ctx.fillStyle = '#18181b';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(wmSummary, startX + dotR * 2 + gap, midY);
  } else if (clip.watermarkStyle === 'cinema-badge') {
    const badgeH = Math.round(outH * 0.055);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    ctx.fillRect(0, outH - badgeH, outW, badgeH);
    const wmSize = Math.max(15, Math.round(outH * 0.019));
    ctx.font = `500 ${wmSize}px Consolas, "Segoe UI", monospace`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(wmSummary, outW / 2, outH - badgeH / 2);
  }

  // Title / Subtitle
  if (clip.textOverlay.trim()) {
    const fontSize = Math.round(clip.textSize * (outH / 1080));
    ctx.save();
    ctx.font = `600 ${fontSize}px "Microsoft YaHei UI", "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#ffffff';
    const y =
      clip.textPosition === 'top'
        ? contentH * 0.14
        : clip.textPosition === 'center'
        ? contentH * 0.5
        : contentH * 0.87;
    ctx.fillText(clip.textOverlay.trim(), outW / 2, y);
    ctx.restore();
  }

  // T1 Active Timed Subtitles (supports multi-line bilingual cues)
  for (const sub of activeSubtitles) {
    if (!sub.text.trim()) continue;
    const lines = sub.text.trim().split('\n');
    const fsPx = Math.max(14, Math.round(sub.fontSize * (outH / 1080)));
    const lineH = Math.round(fsPx * 1.28);
    const totalH = lines.length * lineH;
    const centerY = (Math.max(5, Math.min(95, sub.yPercent)) / 100) * outH;
    const startY = centerY - totalH / 2 + lineH / 2;

    ctx.save();
    ctx.font = `600 ${fsPx}px "Microsoft YaHei UI", "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (sub.style === 'box') {
      const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width));
      const padX = Math.round(fsPx * 0.45);
      const padY = Math.round(fsPx * 0.24);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.fillRect(
        outW / 2 - maxLineW / 2 - padX,
        centerY - totalH / 2 - padY,
        maxLineW + padX * 2,
        totalH + padY * 2
      );
    }

    lines.forEach((line, idx) => {
      const y = startY + idx * lineH;
      if (sub.style !== 'box') {
        ctx.lineWidth = Math.max(2, Math.round(fsPx * 0.08));
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
        ctx.lineJoin = 'round';
        ctx.strokeText(line, outW / 2, y);
      }
      ctx.fillStyle = sub.style === 'cinema-gold' ? '#facc15' : sub.color || '#ffffff';
      ctx.fillText(line, outW / 2, y);
    });
    ctx.restore();
  }

  return format === 'image/png'
    ? canvas.toDataURL('image/png')
    : canvas.toDataURL('image/jpeg', 0.95);
}
