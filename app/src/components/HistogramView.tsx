import React, { useEffect, useRef } from 'react';
import type { HistogramData } from '../types';

interface HistogramViewProps {
  histogram: HistogramData | null;
}

export const HistogramView: React.FC<HistogramViewProps> = ({ histogram }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle darkroom reference grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const x = Math.round((w / 4) * i) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, Math.round(h / 2) + 0.5);
    ctx.lineTo(w, Math.round(h / 2) + 0.5);
    ctx.stroke();

    if (!histogram) return;

    const drawChannel = (bins: number[], fillStyle: string, strokeStyle?: string) => {
      const n = bins.length;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * w;
        const y = h - bins[i] * (h - 6);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = fillStyle;
      ctx.fill();
      if (strokeStyle) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    };

    ctx.globalCompositeOperation = 'screen';
    drawChannel(histogram.r, 'rgba(239, 68, 68, 0.38)');
    drawChannel(histogram.g, 'rgba(34, 197, 94, 0.34)');
    drawChannel(histogram.b, 'rgba(59, 130, 246, 0.42)');
    ctx.globalCompositeOperation = 'source-over';
    drawChannel(histogram.luma, 'rgba(255, 255, 255, 0.08)', 'rgba(241, 245, 249, 0.55)');
  }, [histogram]);

  return (
    <div className="histogram-box">
      <canvas ref={canvasRef} width={256} height={82} className="histogram-canvas" />
      <div className="histogram-axis">
        <span>暗部 Shadows</span>
        <span>中间调 Midtones</span>
        <span>高光 Highlights</span>
      </div>
    </div>
  );
};
