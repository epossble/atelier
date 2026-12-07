/**
 * Decode an audio URL via Web Audio API and extract normalized RMS peak bars
 * for rendering a real visual waveform on the timeline.
 */
export async function extractAudioPeaks(url: string, barCount = 120): Promise<number[]> {
  try {
    const resp = await fetch(url);
    const arrayBuffer = await resp.arrayBuffer();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
      const data = audioBuffer.getChannelData(0);
      const blockSize = Math.max(1, Math.floor(data.length / barCount));
      const peaks: number[] = [];
      let maxVal = 0.01;

      for (let i = 0; i < barCount; i++) {
        const start = i * blockSize;
        const step = Math.max(1, Math.floor(blockSize / 64));
        let sumSq = 0;
        let count = 0;
        for (let j = 0; j < blockSize && start + j < data.length; j += step) {
          const v = data[start + j];
          sumSq += v * v;
          count++;
        }
        const rms = Math.sqrt(sumSq / Math.max(1, count));
        peaks.push(rms);
        if (rms > maxVal) maxVal = rms;
      }

      return peaks.map((p) => Math.max(0.08, Math.min(1, p / maxVal)));
    } finally {
      await ctx.close();
    }
  } catch {
    // Fallback deterministic subtle waveform if codec cannot be decoded by WebAudio
    return Array.from({ length: barCount }, (_, i) =>
      Number((0.25 + 0.55 * Math.abs(Math.sin(i * 0.42) * Math.cos(i * 0.17))).toFixed(2))
    );
  }
}
