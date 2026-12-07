/**
 * Extract evenly-spaced thumbnail frames from a local video URL
 * for CapCut / Premiere Pro style V1 timeline filmstrips.
 */
export async function extractVideoFilmstrip(
  url: string,
  frameCount = 8,
  thumbHeight = 52
): Promise<string[]> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;

    const frames: string[] = [];
    let settled = false;

    const finish = (result: string[]) => {
      if (settled) return;
      settled = true;
      video.pause();
      video.removeAttribute('src');
      video.load();
      resolve(result);
    };

    const timeout = window.setTimeout(() => finish(frames), 12000);

    video.onerror = () => {
      window.clearTimeout(timeout);
      finish([]);
    };

    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
      const vw = video.videoWidth || 160;
      const vh = video.videoHeight || 90;
      const aspect = vw / Math.max(1, vh);
      const cw = Math.max(36, Math.round(thumbHeight * aspect));
      const ch = thumbHeight;

      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        window.clearTimeout(timeout);
        finish([]);
        return;
      }

      const count = Math.max(3, Math.min(12, frameCount));
      let idx = 0;

      const captureNext = () => {
        if (settled || idx >= count) {
          window.clearTimeout(timeout);
          finish(frames);
          return;
        }
        const t = Math.min(
          Math.max(0.02, dur - 0.05),
          ((idx + 0.5) / count) * dur
        );
        try {
          video.currentTime = t;
        } catch {
          window.clearTimeout(timeout);
          finish(frames);
        }
      };

      video.onseeked = () => {
        if (settled) return;
        try {
          ctx.drawImage(video, 0, 0, cw, ch);
          frames.push(canvas.toDataURL('image/jpeg', 0.65));
        } catch {
          // ignore frame decode error
        }
        idx++;
        captureNext();
      };

      captureNext();
    };
  });
}
