import React from 'react';
import type { ColorAdjust, EffectInstance } from '../types';
import {
  computeDuotoneMatrix,
  computeSplitToneMatrix,
  hasActiveSvgShaderEffects,
} from '../utils/effects';
import {
  computeToneTableValues,
  computeWhiteBalanceMatrix,
  hasAdvancedRetouchShader,
} from '../utils/filters';

interface EffectSvgFilterProps {
  filterId: string;
  adjust?: ColorAdjust;
  effects?: EffectInstance[];
}

/**
 * Compiles Lightroom/Camera Raw retouch parameters + ordered AE EffectInstance stack
 * into a single GPU-accelerated SVG <filter> pipeline for 60fps preview & Canvas export.
 */
export const EffectSvgFilter: React.FC<EffectSvgFilterProps> = ({
  filterId,
  adjust,
  effects,
}) => {
  const useRetouch = hasAdvancedRetouchShader(adjust);
  const useFx = hasActiveSvgShaderEffects(effects);
  if (!useRetouch && !useFx) return null;

  let currentIn = 'SourceGraphic';
  const nodes: React.ReactNode[] = [];

  // ===== Stage 1: Photo Retouch Darkroom Shader =====
  if (adjust && useRetouch) {
    // 1A. Highlights / Shadows / Whites / Blacks / Dehaze / Fade smooth 17-point LUT
    const hasToneCurve =
      Math.abs(adjust.highlights ?? 0) >= 1 ||
      Math.abs(adjust.shadows ?? 0) >= 1 ||
      Math.abs(adjust.whites ?? 0) >= 1 ||
      Math.abs(adjust.blacks ?? 0) >= 1 ||
      Math.abs(adjust.dehaze ?? 0) >= 1 ||
      (adjust.fade ?? 0) >= 1;

    if (hasToneCurve) {
      const table = computeToneTableValues(adjust);
      const out = 'rt_tone';
      nodes.push(
        <feComponentTransfer key="rt-tone" in={currentIn} result={out}>
          <feFuncR type="table" tableValues={table} />
          <feFuncG type="table" tableValues={table} />
          <feFuncB type="table" tableValues={table} />
        </feComponentTransfer>
      );
      currentIn = out;
    }

    // 1B. Precision White Balance (Warmth + Green/Magenta Tint)
    if (!adjust.grayscale && (Math.abs(adjust.warmth ?? 0) >= 1 || Math.abs(adjust.tint ?? 0) >= 1)) {
      const matrix = computeWhiteBalanceMatrix(adjust.warmth ?? 0, adjust.tint ?? 0);
      const out = 'rt_wb';
      nodes.push(
        <feColorMatrix
          key="rt-wb"
          in={currentIn}
          type="matrix"
          values={matrix}
          result={out}
        />
      );
      currentIn = out;
    }

    // 1C. Clarity (negative = soft dream, positive = crisp structure) + Sharpen
    const clarity = adjust.clarity ?? 0;
    const sharpen = adjust.sharpen ?? 0;
    if (clarity < -2) {
      const out = 'rt_soft';
      nodes.push(
        <feGaussianBlur
          key="rt-soft"
          in={currentIn}
          stdDeviation={((-clarity / 50) * 1.4).toFixed(2)}
          result={out}
        />
      );
      currentIn = out;
    } else if (clarity >= 2 || sharpen >= 2) {
      const combined = Math.min(1.1, (Math.max(0, clarity) / 100) * 0.45 + (sharpen / 100) * 0.65);
      const k = Number(combined.toFixed(3));
      const center = Number((1 + 4 * k).toFixed(3));
      const kernel = `0 ${-k} 0 ${-k} ${center} ${-k} 0 ${-k} 0`;
      const out = 'rt_sharp';
      nodes.push(
        <feConvolveMatrix
          key="rt-sharp"
          in={currentIn}
          order="3"
          kernelMatrix={kernel}
          preserveAlpha="true"
          result={out}
        />
      );
      currentIn = out;
    }
  }

  // ===== Stage 2: Stackable AE Effects Rack =====
  const active = (effects || []).filter(
    (fx) =>
      fx.enabled &&
      (fx.type === 'glow' ||
        fx.type === 'halation' ||
        fx.type === 'split-tone' ||
        fx.type === 'fade-film' ||
        fx.type === 'duotone' ||
        fx.type === 'dehaze' ||
        fx.type === 'sharpen' ||
        fx.type === 'soft-blur' ||
        fx.type === 'chromatic')
  );

  active.forEach((fx, idx) => {
    const outName = `fx_step_${idx}`;

    if (fx.type === 'split-tone') {
      const matrix = computeSplitToneMatrix(
        fx.params.highlightWarmth ?? 26,
        fx.params.shadowCool ?? 24,
        fx.params.strength ?? 55
      );
      nodes.push(
        <feColorMatrix
          key={fx.id}
          in={currentIn}
          type="matrix"
          values={matrix}
          result={outName}
        />
      );
      currentIn = outName;
    } else if (fx.type === 'duotone') {
      const matrix = computeDuotoneMatrix(
        fx.params.scheme ?? 0,
        fx.params.strength ?? 70
      );
      nodes.push(
        <feColorMatrix
          key={fx.id}
          in={currentIn}
          type="matrix"
          values={matrix}
          result={outName}
        />
      );
      currentIn = outName;
    } else if (fx.type === 'fade-film') {
      const amt = Math.max(0.02, Math.min(0.45, ((fx.params.amount ?? 28) / 100) * 0.48));
      const slope = Number((1 - amt * 0.85).toFixed(3));
      const intercept = Number(amt.toFixed(3));
      nodes.push(
        <feComponentTransfer key={fx.id} in={currentIn} result={outName}>
          <feFuncR type="linear" slope={slope} intercept={intercept} />
          <feFuncG type="linear" slope={slope} intercept={intercept} />
          <feFuncB type="linear" slope={slope} intercept={intercept} />
        </feComponentTransfer>
      );
      currentIn = outName;
    } else if (fx.type === 'dehaze') {
      const amt = (fx.params.amount ?? 45) / 100;
      const slope = Number((1 + amt * 0.42).toFixed(3));
      const intercept = Number((-amt * 0.18).toFixed(3));
      nodes.push(
        <feComponentTransfer key={fx.id} in={currentIn} result={outName}>
          <feFuncR type="linear" slope={slope} intercept={intercept} />
          <feFuncG type="linear" slope={slope} intercept={intercept} />
          <feFuncB type="linear" slope={slope} intercept={intercept} />
        </feComponentTransfer>
      );
      currentIn = outName;
    } else if (fx.type === 'sharpen') {
      const amt = fx.params.amount ?? 45;
      const k = Number(((amt / 100) * 0.65).toFixed(3));
      const center = Number((1 + 4 * k).toFixed(3));
      const kernel = `0 ${-k} 0 ${-k} ${center} ${-k} 0 ${-k} 0`;
      nodes.push(
        <feConvolveMatrix
          key={fx.id}
          in={currentIn}
          order="3"
          kernelMatrix={kernel}
          preserveAlpha="true"
          result={outName}
        />
      );
      currentIn = outName;
    } else if (fx.type === 'soft-blur') {
      const r = Math.max(0.5, Math.min(24, fx.params.radius ?? 3.5));
      nodes.push(
        <feGaussianBlur
          key={fx.id}
          in={currentIn}
          stdDeviation={r.toFixed(1)}
          result={outName}
        />
      );
      currentIn = outName;
    } else if (fx.type === 'chromatic') {
      const shift = Math.max(1, Math.min(20, fx.params.shift ?? 4));
      const dx = Number((shift * 0.65).toFixed(2));
      const rOnly = `${outName}_r`;
      const rShift = `${outName}_rs`;
      const gOnly = `${outName}_g`;
      const bOnly = `${outName}_b`;
      const bShift = `${outName}_bs`;
      const rgMix = `${outName}_rg`;

      nodes.push(
        <React.Fragment key={fx.id}>
          <feColorMatrix
            in={currentIn}
            type="matrix"
            values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
            result={rOnly}
          />
          <feOffset in={rOnly} dx={-dx} dy={0} result={rShift} />
          <feColorMatrix
            in={currentIn}
            type="matrix"
            values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
            result={gOnly}
          />
          <feColorMatrix
            in={currentIn}
            type="matrix"
            values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
            result={bOnly}
          />
          <feOffset in={bOnly} dx={dx} dy={0} result={bShift} />
          <feBlend in={rShift} in2={gOnly} mode="screen" result={rgMix} />
          <feBlend in={rgMix} in2={bShift} mode="screen" result={outName} />
        </React.Fragment>
      );
      currentIn = outName;
    } else if (fx.type === 'glow') {
      const intensity = (fx.params.intensity ?? 48) / 100;
      const radius = Math.max(2, fx.params.radius ?? 18);
      const threshold = (fx.params.threshold ?? 62) / 100;
      const slope = Number((intensity * 1.45).toFixed(3));
      const intercept = Number((-threshold * slope).toFixed(3));

      const hiPass = `${outName}_hi`;
      const blurred = `${outName}_blur`;

      nodes.push(
        <React.Fragment key={fx.id}>
          <feComponentTransfer in={currentIn} result={hiPass}>
            <feFuncR type="linear" slope={slope} intercept={intercept} />
            <feFuncG type="linear" slope={slope} intercept={intercept} />
            <feFuncB type="linear" slope={slope} intercept={intercept} />
          </feComponentTransfer>
          <feGaussianBlur
            in={hiPass}
            stdDeviation={(radius * 0.42).toFixed(1)}
            result={blurred}
          />
          <feBlend in={currentIn} in2={blurred} mode="screen" result={outName} />
        </React.Fragment>
      );
      currentIn = outName;
    } else if (fx.type === 'halation') {
      // Classic red-orange film halation around bright highlights
      const intensity = (fx.params.intensity ?? 52) / 100;
      const radius = Math.max(2, fx.params.radius ?? 16);
      const threshold = (fx.params.threshold ?? 68) / 100;
      const slopeR = Number((intensity * 1.75).toFixed(3));
      const slopeG = Number((intensity * 0.45).toFixed(3));
      const slopeB = Number((intensity * 0.12).toFixed(3));

      const hiPass = `${outName}_halo_hi`;
      const blurred = `${outName}_halo_blur`;

      nodes.push(
        <React.Fragment key={fx.id}>
          <feComponentTransfer in={currentIn} result={hiPass}>
            <feFuncR type="linear" slope={slopeR} intercept={(-threshold * slopeR).toFixed(3)} />
            <feFuncG type="linear" slope={slopeG} intercept={(-threshold * slopeG).toFixed(3)} />
            <feFuncB type="linear" slope={slopeB} intercept={(-threshold * slopeB).toFixed(3)} />
          </feComponentTransfer>
          <feGaussianBlur
            in={hiPass}
            stdDeviation={(radius * 0.45).toFixed(1)}
            result={blurred}
          />
          <feBlend in={currentIn} in2={blurred} mode="screen" result={outName} />
        </React.Fragment>
      );
      currentIn = outName;
    }
  });

  return (
    <svg
      width="0"
      height="0"
      style={{ position: 'absolute', width: 0, height: 0, pointerEvents: 'none' }}
      aria-hidden="true"
    >
      <defs>
        <filter
          id={filterId}
          colorInterpolationFilters="sRGB"
          x="-6%"
          y="-6%"
          width="112%"
          height="112%"
        >
          {nodes}
        </filter>
      </defs>
    </svg>
  );
};
