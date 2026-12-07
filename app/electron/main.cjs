const { app, BrowserWindow, ipcMain, dialog, protocol } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Readable } = require('stream');
const { spawn } = require('child_process');
const ffmpegStatic = require('ffmpeg-static');
const exifr = require('exifr');

const MIME_MAP = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
};

function getMimeType(filePath) {
  return MIME_MAP[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

function createSafeWebStream(filePath, options) {
  const nodeStream = fs.createReadStream(filePath, options);
  nodeStream.on('error', () => {
    try {
      nodeStream.destroy();
    } catch {
      // ignore
    }
  });
  return Readable.toWeb(nodeStream);
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'local-photo',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      bypassCSP: true,
      stream: true,
    },
  },
]);

const STORE_FILE = () => path.join(app.getPath('userData'), 'studio-state-v3.json');

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp']);
const VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm', '.mkv', '.avi', '.m4v']);
const AUDIO_EXTS = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac']);

function getMediaKind(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (IMAGE_EXTS.has(ext)) return 'image';
  if (VIDEO_EXTS.has(ext)) return 'video';
  if (AUDIO_EXTS.has(ext)) return 'audio';
  return null;
}

function getFfmpegBinary() {
  if (!ffmpegStatic) return 'ffmpeg';
  return ffmpegStatic.replace('app.asar', 'app.asar.unpacked');
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatShutter(expTime) {
  if (!expTime || typeof expTime !== 'number' || expTime <= 0) return undefined;
  if (expTime >= 1) return `${expTime.toFixed(1)}s`;
  const denom = Math.round(1 / expTime);
  return `1/${denom}s`;
}

function formatDate(d) {
  if (!d) return undefined;
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return undefined;
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(
    dt.getHours()
  )}:${pad(dt.getMinutes())}`;
}

function computeAspectLabel(w, h) {
  if (!w || !h) return undefined;
  const r = w / h;
  const presets = [
    ['16:9', 16 / 9],
    ['3:2', 3 / 2],
    ['4:3', 4 / 3],
    ['1:1', 1],
    ['9:16', 9 / 16],
    ['4:5', 4 / 5],
    ['21:9', 21 / 9],
  ];
  for (const [label, val] of presets) {
    if (Math.abs(r - val) < 0.05) return label;
  }
  return `${r.toFixed(2)}:1`;
}

function probeWithFfmpeg(filePath) {
  return new Promise((resolve) => {
    const proc = spawn(getFfmpegBinary(), ['-hide_banner', '-i', filePath], {
      windowsHide: true,
    });
    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('error', () => resolve({}));
    proc.on('close', () => {
      const info = {};
      const durMatch = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
      if (durMatch) {
        info.duration = Number(
          (Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3])).toFixed(2)
        );
      }
      const brMatch = stderr.match(/bitrate:\s*(\d+)\s*kb\/s/);
      if (brMatch) info.bitrateKbps = Number(brMatch[1]);

      const vLine = stderr.split('\n').find((l) => l.includes('Video:'));
      if (vLine) {
        const codecMatch = vLine.match(/Video:\s*([a-zA-Z0-9_]+)/);
        if (codecMatch) info.videoCodec = codecMatch[1].toUpperCase();
        const dimMatch = vLine.match(/,\s*(\d{2,5})x(\d{2,5})(?:[\s,\[]|$)/);
        if (dimMatch) {
          info.width = Number(dimMatch[1]);
          info.height = Number(dimMatch[2]);
        }
        const fpsMatch = vLine.match(/(\d+(?:\.\d+)?)\s*fps/);
        if (fpsMatch) info.fps = Number(Number(fpsMatch[1]).toFixed(2));
      }

      const aLine = stderr.split('\n').find((l) => l.includes('Audio:'));
      if (aLine) {
        const acMatch = aLine.match(/Audio:\s*([a-zA-Z0-9_]+)/);
        if (acMatch) info.audioCodec = acMatch[1].toUpperCase();
        const srMatch = aLine.match(/(\d+)\s*Hz/);
        if (srMatch) info.sampleRate = Number(srMatch[1]);
        if (aLine.includes('stereo')) info.channels = '立体声';
        else if (aLine.includes('mono')) info.channels = '单声道';
      }
      resolve(info);
    });
  });
}

async function probeFileMetadata(filePath, kind) {
  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).replace('.', '').toUpperCase();
  const base = {
    fileSizeBytes: stat.size,
    fileSizeLabel: formatBytes(stat.size),
    format: ext,
    watermarkSummary: path.basename(filePath, path.extname(filePath)),
  };

  if (kind === 'image') {
    try {
      const exif = await exifr.parse(filePath, {
        pick: [
          'Make',
          'Model',
          'LensModel',
          'FocalLength',
          'FocalLengthIn35mmFormat',
          'FNumber',
          'ExposureTime',
          'ISO',
          'DateTimeOriginal',
          'CreateDate',
          'ExifImageWidth',
          'ExifImageHeight',
          'ImageWidth',
          'ImageHeight',
        ],
      });
      if (exif) {
        const width = exif.ExifImageWidth || exif.ImageWidth;
        const height = exif.ExifImageHeight || exif.ImageHeight;
        const focal = exif.FocalLengthIn35mmFormat || exif.FocalLength;
        const cameraMake = exif.Make ? String(exif.Make).trim() : undefined;
        const cameraModel = exif.Model ? String(exif.Model).trim() : undefined;
        const lensModel = exif.LensModel ? String(exif.LensModel).trim() : undefined;
        const focalLength = focal ? `${Math.round(Number(focal))}mm` : undefined;
        const aperture = exif.FNumber ? `f/${Number(exif.FNumber).toFixed(1).replace(/\.0$/, '')}` : undefined;
        const shutterSpeed = formatShutter(exif.ExposureTime);
        const iso = exif.ISO ? Number(exif.ISO) : undefined;
        const dateTaken = formatDate(exif.DateTimeOriginal || exif.CreateDate);

        const parts = [];
        if (cameraModel) parts.push(cameraModel);
        else if (cameraMake) parts.push(cameraMake);
        if (focalLength) parts.push(focalLength);
        if (aperture) parts.push(aperture);
        if (shutterSpeed) parts.push(shutterSpeed);
        if (iso) parts.push(`ISO ${iso}`);

        return {
          ...base,
          width,
          height,
          aspectLabel: computeAspectLabel(width, height),
          cameraMake,
          cameraModel,
          lensModel,
          focalLength,
          aperture,
          shutterSpeed,
          iso,
          dateTaken,
          watermarkSummary:
            parts.length > 0
              ? parts.join('  ·  ')
              : `${ext}  ·  ${formatBytes(stat.size)}`,
        };
      }
    } catch {
      // Fall back to basic file metadata if image has no EXIF
    }
    return {
      ...base,
      watermarkSummary: `${path.basename(filePath, path.extname(filePath))}  ·  ${ext}`,
    };
  }

  // Video or Audio: probe with built-in FFmpeg
  const ff = await probeWithFfmpeg(filePath);
  const parts = [];
  if (ff.width && ff.height) {
    parts.push(ff.width >= 3800 ? '4K UHD' : `${ff.width}×${ff.height}`);
  }
  if (ff.fps) parts.push(`${ff.fps}fps`);
  if (ff.videoCodec) parts.push(ff.videoCodec);
  if (ff.bitrateKbps) {
    parts.push(
      ff.bitrateKbps >= 1000
        ? `${(ff.bitrateKbps / 1000).toFixed(1)} Mbps`
        : `${ff.bitrateKbps} kbps`
    );
  }

  return {
    ...base,
    ...ff,
    aspectLabel: computeAspectLabel(ff.width, ff.height),
    watermarkSummary:
      parts.length > 0
        ? parts.join('  ·  ')
        : `${path.basename(filePath, path.extname(filePath))}  ·  ${ext}`,
  };
}

function escapeDrawtext(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
    .replace(/\r?\n/g, ' ');
}

function parseFfmpegTime(line) {
  const m = line.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

let activeFfmpegProc = null;

function createWindow() {
  const iconPath = path.join(__dirname, 'icon.png');
  const win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1120,
    minHeight: 720,
    title: 'ATELIER · 风光影剪暗房',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#0d0d0e',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#1b1b1e',
      symbolColor: '#a1a1aa',
      height: 36,
    },
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  // Standard HTTP Range (206 Partial Content) streaming handler so <video>/<audio> seeking works reliably
  protocol.handle('local-photo', (request) => {
    try {
      const url = new URL(request.url);
      const filePath = url.searchParams.get('path');
      if (!filePath || !fs.existsSync(filePath)) {
        return new Response('File not found', { status: 404 });
      }

      const stat = fs.statSync(filePath);
      const fileSize = stat.size;
      const contentType = getMimeType(filePath);
      const rangeHeader = request.headers.get('range');

      if (rangeHeader) {
        const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
        if (!match) {
          return new Response(null, {
            status: 416,
            headers: { 'Content-Range': `bytes */${fileSize}` },
          });
        }

        let start = match[1] ? parseInt(match[1], 10) : 0;
        let end = match[2] ? parseInt(match[2], 10) : fileSize - 1;

        if (!match[1] && match[2]) {
          // Suffix range: bytes=-500
          const suffixLen = parseInt(match[2], 10);
          start = Math.max(0, fileSize - suffixLen);
          end = fileSize - 1;
        }

        if (Number.isNaN(start) || Number.isNaN(end) || start >= fileSize || start > end) {
          return new Response(null, {
            status: 416,
            headers: { 'Content-Range': `bytes */${fileSize}` },
          });
        }

        end = Math.min(end, fileSize - 1);
        const chunkSize = end - start + 1;
        const stream = createSafeWebStream(filePath, { start, end });

        return new Response(stream, {
          status: 206,
          headers: {
            'Content-Type': contentType,
            'Content-Length': String(chunkSize),
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'no-store',
          },
        });
      }

      const stream = createSafeWebStream(filePath);
      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(fileSize),
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-store',
        },
      });
    } catch (err) {
      return new Response(`Media load error: ${String(err)}`, { status: 500 });
    }
  });

  ipcMain.handle('dialog:openMedia', async (_event, kindFilter = 'all') => {
    const filters =
      kindFilter === 'audio'
        ? [{ name: '音频文件', extensions: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'] }]
        : [
            {
              name: '图片、视频与音频',
              extensions: [
                'jpg', 'jpeg', 'png', 'webp', 'bmp',
                'mp4', 'mov', 'webm', 'mkv', 'm4v',
                'mp3', 'wav', 'm4a', 'aac', 'ogg',
              ],
            },
            { name: '图片文件', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp'] },
            { name: '视频文件', extensions: ['mp4', 'mov', 'webm', 'mkv', 'm4v'] },
            { name: '音频文件', extensions: ['mp3', 'wav', 'm4a', 'aac', 'ogg'] },
          ];

    const result = await dialog.showOpenDialog({
      title: kindFilter === 'audio' ? '导入背景音乐' : '导入图片 / 视频 / 音乐素材',
      properties: ['openFile', 'multiSelections'],
      filters,
    });
    if (result.canceled || result.filePaths.length === 0) return [];

    const items = [];
    for (const fp of result.filePaths) {
      const kind = getMediaKind(fp);
      if (!kind) continue;
      const meta = await probeFileMetadata(fp, kind);
      items.push({
        filePath: fp,
        name: path.basename(fp),
        kind,
        url: `local-photo://load?path=${encodeURIComponent(fp)}`,
        meta,
      });
    }
    return items;
  });

  ipcMain.handle('file:toMediaInfo', async (_event, filePath) => {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const kind = getMediaKind(filePath);
    if (!kind) return null;
    const meta = await probeFileMetadata(filePath, kind);
    return {
      filePath,
      name: path.basename(filePath),
      kind,
      url: `local-photo://load?path=${encodeURIComponent(filePath)}`,
      meta,
    };
  });

  ipcMain.handle('dialog:importSrt', async () => {
    const result = await dialog.showOpenDialog({
      title: '导入 SRT 字幕文件',
      properties: ['openFile'],
      filters: [{ name: 'SRT 字幕文件', extensions: ['srt', 'txt'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return { canceled: true };
    const fp = result.filePaths[0];
    const content = fs.readFileSync(fp, 'utf-8');
    return { canceled: false, content, name: path.basename(fp) };
  });

  ipcMain.handle('dialog:exportSrt', async (_event, { content, defaultName = '字幕.srt' }) => {
    const result = await dialog.showSaveDialog({
      title: '导出标准 SRT 字幕',
      defaultPath: defaultName,
      filters: [{ name: 'SRT 字幕文件', extensions: ['srt'] }],
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    fs.writeFileSync(result.filePath, '\uFEFF' + String(content || ''), 'utf-8');
    return { canceled: false, filePath: result.filePath };
  });

  ipcMain.handle('dialog:exportImage', async (_event, { dataUrl, defaultName }) => {
    const ext = defaultName.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
    const result = await dialog.showSaveDialog({
      title: '导出高清静帧作品',
      defaultPath: defaultName,
      filters:
        ext === 'png'
          ? [{ name: 'PNG 图片', extensions: ['png'] }]
          : [{ name: 'JPEG 图片', extensions: ['jpg', 'jpeg'] }],
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
    fs.writeFileSync(result.filePath, Buffer.from(base64, 'base64'));
    return { canceled: false, filePath: result.filePath };
  });

  ipcMain.handle('video:cancelExport', async () => {
    if (activeFfmpegProc) {
      activeFfmpegProc.kill('SIGKILL');
      activeFfmpegProc = null;
      return { canceled: true };
    }
    return { canceled: false };
  });

  ipcMain.handle('video:exportMp4', async (event, payload) => {
    const {
      clips,
      audioClips,
      subtitles = [],
      width,
      height,
      fps = 30,
      crf = 19,
      defaultName = 'ATELIER_风光作品.mp4',
    } = payload;
    if (!Array.isArray(clips) || clips.length === 0) {
      return { ok: false, error: '时间轴上没有视频或图片片段' };
    }

    const saveRes = await dialog.showSaveDialog({
      title: '导出高清 MP4 视频',
      defaultPath: defaultName,
      filters: [{ name: 'MP4 视频', extensions: ['mp4'] }],
    });
    if (saveRes.canceled || !saveRes.filePath) {
      return { ok: false, canceled: true };
    }

    const outputPath = saveRes.filePath;
    const ffmpegBin = getFfmpegBinary();

    const inputs = [];
    const filterParts = [];
    const clipDurs = [];
    const ffmpegTransMap = {
      dissolve: 'fade',
      fadeblack: 'fadeblack',
      fadewhite: 'fadewhite',
      slideleft: 'slideleft',
      slideright: 'slideright',
      slideup: 'slideup',
      slidedown: 'slidedown',
      smoothleft: 'smoothleft',
      wipeleft: 'wipeleft',
      wiperight: 'wiperight',
      wipeup: 'wipeup',
      circleopen: 'circleopen',
      circleclose: 'circleclose',
      radial: 'radial',
      pixelize: 'pixelize',
      zoomin: 'zoomin',
    };

    const fontCandidate = 'C:/Windows/Fonts/msyh.ttc';
    const hasFont = fs.existsSync(fontCandidate);
    const fontArg = hasFont ? `:fontfile='C\\:/Windows/Fonts/msyh.ttc'` : '';

    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      if (!clip.filePath || !fs.existsSync(clip.filePath)) {
        return { ok: false, error: `找不到素材文件：${clip.name}` };
      }
      const dur = Math.max(0.4, Number(clip.duration) || 3);
      const speed = Math.max(0.25, Math.min(4, Number(clip.speed) || 1));
      clipDurs.push(dur);

      const even = (n) => Math.max(2, Math.round(n / 2) * 2);
      const isLeica = clip.watermarkStyle === 'leica-bar';
      const barH = isLeica ? even(height * 0.11) : 0;
      const contentH = even(height - barH);

      const chain = [];

      if (clip.kind === 'image') {
        if (clip.motion === 'zoom-in' || clip.motion === 'zoom-out') {
          inputs.push('-i', clip.filePath);
          const frames = Math.max(10, Math.round(dur * fps));
          const zExpr =
            clip.motion === 'zoom-in'
              ? `1+0.12*on/${frames}`
              : `1.12-0.12*on/${frames}`;
          const preW = even(width * 1.25);
          const preH = even(contentH * 1.25);
          chain.push(
            `scale=${preW}:${preH}:force_original_aspect_ratio=increase`,
            `crop=${preW}:${preH}`,
            `zoompan=z='${zExpr}':d=${frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${width}x${contentH}:fps=${fps}`
          );
        } else {
          inputs.push('-loop', '1', '-t', dur.toFixed(3), '-i', clip.filePath);
          if (clip.fitMode === 'contain') {
            chain.push(
              `scale=${width}:${contentH}:force_original_aspect_ratio=decrease`,
              `pad=${width}:${contentH}:(ow-iw)/2:(oh-ih)/2:color=black`
            );
          } else {
            chain.push(
              `scale=${width}:${contentH}:force_original_aspect_ratio=increase`,
              `crop=${width}:${contentH}`
            );
          }
        }
      } else {
        const trimStart = Math.max(0, Number(clip.trimStart) || 0);
        const sourceReadDur = Math.max(0.2, dur * speed);
        inputs.push('-ss', trimStart.toFixed(3), '-t', sourceReadDur.toFixed(3), '-i', clip.filePath);
        if (Math.abs(speed - 1) > 0.01) {
          chain.push(`setpts=(PTS-STARTPTS)/${speed.toFixed(4)}`);
        }
        if (clip.fitMode === 'contain') {
          chain.push(
            `scale=${width}:${contentH}:force_original_aspect_ratio=decrease`,
            `pad=${width}:${contentH}:(ow-iw)/2:(oh-ih)/2:color=black`
          );
        } else {
          chain.push(
            `scale=${width}:${contentH}:force_original_aspect_ratio=increase`,
            `crop=${width}:${contentH}`
          );
        }
      }

      // Geometric transform (flip, 90° turn, fine horizon rotate, zoom & pan)
      const tr = clip.transform || {};
      if (tr.flipH) chain.push('hflip');
      if (tr.flipV) chain.push('vflip');
      const totalDeg = (Number(tr.rotate90) || 0) + (Number(tr.rotate) || 0);
      if (Math.abs(totalDeg) > 0.05) {
        const rad = ((totalDeg * Math.PI) / 180).toFixed(5);
        chain.push(`rotate=${rad}:fillcolor=black`);
      }
      const zoomScale = Math.max(1, Math.min(2.5, Number(tr.scale) || 1));
      const panX = Number(tr.offsetX) || 0;
      const panY = Number(tr.offsetY) || 0;
      if (zoomScale > 1.01 || Math.abs(panX) > 0.2 || Math.abs(panY) > 0.2) {
        const sw = even(width * zoomScale);
        const sh = even(contentH * zoomScale);
        const cx = Math.max(0, Math.min(sw - width, Math.round((sw - width) / 2 - (panX / 100) * width)));
        const cy = Math.max(0, Math.min(sh - contentH, Math.round((sh - contentH) / 2 - (panY / 100) * contentH)));
        chain.push(`scale=${sw}:${sh}`, `crop=${width}:${contentH}:${cx}:${cy}`);
      }

      // Color grading + full Lightroom/Darkroom retouch parameters
      const adj = clip.adjust || {};
      const vib = Number(adj.vibrance) || 0;
      const dehaze = Number(adj.dehaze) || 0;
      const clarity = Number(adj.clarity) || 0;
      const hi = Number(adj.highlights) || 0;
      const sh = Number(adj.shadows) || 0;
      const wh = Number(adj.whites) || 0;
      const bl = Number(adj.blacks) || 0;
      const fadeVal = Math.max(0, Math.min(60, Number(adj.fade) || 0));

      const bright =
        ((adj.brightness ?? 100) - 100) / 150 +
        (sh * 0.0008 + hi * 0.0006 + wh * 0.0007 + bl * 0.0007 - dehaze * 0.0005);
      const contrast = Math.max(
        0.4,
        (adj.contrast ?? 100) / 100 + clarity * 0.0016 + dehaze * 0.0022
      );
      const sat = adj.grayscale
        ? 0
        : Math.max(0, (adj.saturation ?? 100) / 100 + vib * 0.0045 + dehaze * 0.0018);
      chain.push(
        `eq=brightness=${Math.max(-0.5, Math.min(0.5, bright)).toFixed(3)}:contrast=${contrast.toFixed(
          3
        )}:saturation=${sat.toFixed(3)}`
      );

      // Tone curve approximation for Highlights / Shadows / Blacks / Whites / Fade
      if (
        Math.abs(hi) >= 2 ||
        Math.abs(sh) >= 2 ||
        Math.abs(bl) >= 2 ||
        Math.abs(wh) >= 2 ||
        fadeVal >= 2
      ) {
        const y0 = Math.max(0, Math.min(0.32, (fadeVal / 100) * 0.3 + Math.max(0, bl) * 0.0006)).toFixed(3);
        const y25 = Math.max(0.05, Math.min(0.48, 0.25 + (sh / 100) * 0.14 + (bl / 100) * 0.06 + (fadeVal / 100) * 0.18)).toFixed(3);
        const y75 = Math.max(0.52, Math.min(0.95, 0.75 + (hi / 100) * 0.14 + (wh / 100) * 0.06)).toFixed(3);
        const y1 = Math.max(0.75, Math.min(1.0, 1.0 + Math.min(0, wh) * 0.0012)).toFixed(3);
        chain.push(`curves=master='0/${y0} 0.25/${y25} 0.5/0.5 0.75/${y75} 1/${y1}'`);
      }

      const warmth = adj.warmth ?? 0;
      const tint = adj.tint ?? 0;
      if (!adj.grayscale && (Math.abs(warmth) >= 2 || Math.abs(tint) >= 2)) {
        const wNorm = Math.max(-0.5, Math.min(0.5, warmth / 120));
        const tNorm = Math.max(-0.4, Math.min(0.4, tint / 130));
        chain.push(
          `colorbalance=rs=${(wNorm + tNorm * 0.5).toFixed(3)}:gs=${(-tNorm * 0.75).toFixed(
            3
          )}:bs=${(-wNorm + tNorm * 0.5).toFixed(3)}:rm=${(wNorm * 0.7 + tNorm * 0.35).toFixed(
            3
          )}:gm=${(-tNorm * 0.6).toFixed(3)}:bm=${(-wNorm * 0.7 + tNorm * 0.35).toFixed(3)}`
        );
      }

      const rtSharp = Math.max(0, Number(adj.sharpen) || 0) + Math.max(0, clarity) * 0.55;
      if (clarity < -3) {
        chain.push(`gblur=sigma=${((-clarity / 50) * 1.4).toFixed(2)}`);
      } else if (rtSharp >= 3) {
        const amt = Math.min(1.8, (rtSharp / 100) * 1.4);
        chain.push(`unsharp=5:5:${amt.toFixed(2)}:5:5:0.0`);
      }

      const rtVig = Number(adj.vignette) || 0;
      if (rtVig >= 3) {
        const angle = (0.16 + (rtVig / 100) * 0.55).toFixed(3);
        chain.push(`vignette=a=${angle}`);
      }

      // Compile stackable AE Effects Rack (clip.effects) in exact user order
      let currentPad = `${i}:v`;
      let subStepIdx = 0;
      const flushChainToPad = (nextPad) => {
        if (chain.length === 0) return currentPad;
        filterParts.push(`[${currentPad}]${chain.join(',')}[${nextPad}]`);
        chain.length = 0;
        currentPad = nextPad;
        return currentPad;
      };

      const activeEffects = Array.isArray(clip.effects)
        ? clip.effects.filter((fx) => fx && fx.enabled)
        : [];

      for (const fx of activeEffects) {
        const p = fx.params || {};
        if (fx.type === 'split-tone') {
          const hw = (p.highlightWarmth ?? 26) / 50;
          const sc = (p.shadowCool ?? 24) / 50;
          const s = ((p.strength ?? 55) / 100) * 0.42;
          const rs = (-sc * s * 0.7).toFixed(3);
          const gs = (sc * s * 0.12).toFixed(3);
          const bs = (sc * s * 0.85).toFixed(3);
          const rh = (hw * s * 0.85).toFixed(3);
          const gh = (hw * s * 0.18).toFixed(3);
          const bh = (-hw * s * 0.85).toFixed(3);
          chain.push(`colorbalance=rs=${rs}:gs=${gs}:bs=${bs}:rh=${rh}:gh=${gh}:bh=${bh}`);
        } else if (fx.type === 'sharpen') {
          const amt = Math.max(0.1, ((p.amount ?? 45) / 100) * 1.6);
          chain.push(`unsharp=5:5:${amt.toFixed(2)}:5:5:0.0`);
        } else if (fx.type === 'chromatic') {
          const shift = Math.max(1, Math.round((p.shift ?? 4) * (width / 1280)));
          chain.push(`format=gbrp,rgbashift=rh=${-shift}:bh=${shift}:edge=smear,format=yuv420p`);
        } else if (fx.type === 'vignette') {
          const amt = Math.max(0.05, Math.min(1, (p.amount ?? 50) / 100));
          const angle = (0.18 + amt * 0.58).toFixed(3);
          chain.push(`vignette=a=${angle}`);
        } else if (fx.type === 'grain') {
          const amt = Math.max(2, Math.round((p.amount ?? 26) * 0.42));
          chain.push(`format=yuv420p,noise=c0s=${amt}:c0f=t+u`);
        } else if (fx.type === 'letterbox') {
          const targetRatio = (p.aspect || 239) / 100;
          const currentRatio = width / Math.max(1, contentH);
          if (targetRatio > currentRatio + 0.01) {
            const barPx = even((contentH - width / targetRatio) / 2);
            const op = Math.max(0.1, Math.min(1, (p.opacity ?? 100) / 100)).toFixed(2);
            if (barPx >= 2 && barPx * 2 < contentH) {
              chain.push(
                `drawbox=x=0:y=0:w=iw:h=${barPx}:color=black@${op}:t=fill`,
                `drawbox=x=0:y=${contentH - barPx}:w=iw:h=${barPx}:color=black@${op}:t=fill`
              );
            }
          }
        } else if (fx.type === 'soft-blur') {
          const sigma = Math.max(0.5, Math.min(20, Number(p.radius) || 3.5)).toFixed(1);
          chain.push(`gblur=sigma=${sigma}`);
        } else if (fx.type === 'fade-film') {
          const lift = Math.max(0.02, Math.min(0.32, ((p.amount ?? 28) / 100) * 0.34)).toFixed(3);
          chain.push(`curves=master='0/${lift} 0.5/0.54 1/0.97'`);
        } else if (fx.type === 'dehaze') {
          const amt = (p.amount ?? 45) / 100;
          chain.push(`eq=contrast=${(1 + amt * 0.32).toFixed(3)}:brightness=${(-amt * 0.04).toFixed(3)}:saturation=${(1 + amt * 0.16).toFixed(3)}`);
        } else if (fx.type === 'duotone') {
          const scheme = Number(p.scheme) || 0;
          const s = Math.max(0.15, Math.min(1, (p.strength ?? 70) / 100));
          const cb =
            scheme === 1
              ? `colorbalance=rs=${(0.18 * s).toFixed(3)}:gs=${(0.05 * s).toFixed(3)}:bs=${(-0.22 * s).toFixed(3)}:rh=${(0.24 * s).toFixed(3)}:bh=${(-0.22 * s).toFixed(3)}`
              : scheme === 2
              ? `colorbalance=rs=${(-0.18 * s).toFixed(3)}:bs=${(0.28 * s).toFixed(3)}:rh=${(0.3 * s).toFixed(3)}:gh=${(-0.12 * s).toFixed(3)}`
              : `colorbalance=rs=${(-0.22 * s).toFixed(3)}:bs=${(0.26 * s).toFixed(3)}:rh=${(0.28 * s).toFixed(3)}:gh=${(0.08 * s).toFixed(3)}:bh=${(-0.22 * s).toFixed(3)}`;
          chain.push(`eq=saturation=${(1 - s * 0.55).toFixed(2)}`, cb);
        } else if (fx.type === 'light-leak') {
          const op = Math.max(0.08, Math.min(0.55, ((p.intensity ?? 42) / 100) * 0.5)).toFixed(2);
          const pos = Number(p.position) || 0;
          const bandW = even(width * 0.24);
          if (pos === 1) {
            chain.push(`drawbox=x=${width - bandW}:y=0:w=${bandW}:h=ih:color=#ff7830@${op}:t=fill`);
          } else if (pos === 2) {
            chain.push(
              `drawbox=x=0:y=0:w=${bandW}:h=ih:color=#ff7830@${op}:t=fill`,
              `drawbox=x=${width - bandW}:y=0:w=${bandW}:h=ih:color=#ff9838@${op}:t=fill`
            );
          } else {
            chain.push(`drawbox=x=0:y=0:w=${bandW}:h=ih:color=#ff7830@${op}:t=fill`);
          }
        } else if (fx.type === 'film-border') {
          const pct = Math.max(2, Math.min(12, Number(p.thickness) || 5)) / 100;
          const tone = Number(p.tone) || 0;
          const col = tone === 1 ? '#ece4d4' : tone === 2 ? '#0c0c0e' : '#f4f4f2';
          const bPx = even(Math.min(width, contentH) * pct);
          chain.push(
            `drawbox=x=0:y=0:w=iw:h=${bPx}:color=${col}:t=fill`,
            `drawbox=x=0:y=${contentH - bPx}:w=iw:h=${bPx}:color=${col}:t=fill`,
            `drawbox=x=0:y=0:w=${bPx}:h=${contentH}:color=${col}:t=fill`,
            `drawbox=x=${width - bPx}:y=0:w=${bPx}:h=${contentH}:color=${col}:t=fill`
          );
        } else if (fx.type === 'glow' || fx.type === 'halation') {
          subStepIdx++;
          const prePad = `fxpre_${i}_${subStepIdx}`;
          const postPad = `fxpost_${i}_${subStepIdx}`;
          const gbPad = `fxgb_${i}_${subStepIdx}`;
          const ghPad = `fxgh_${i}_${subStepIdx}`;
          const gblurPad = `fxgblur_${i}_${subStepIdx}`;
          const gbasePad = `fxgbase_${i}_${subStepIdx}`;

          chain.push('format=yuv420p');
          flushChainToPad(prePad);

          const isHalo = fx.type === 'halation';
          const thresh = Math.max(
            40,
            Math.min(235, Math.round(((p.threshold ?? (isHalo ? 68 : 62)) / 100) * 255))
          );
          const gain = (255 / Math.max(20, 255 - thresh)).toFixed(2);
          const sigma = Math.max(2, (p.radius ?? 18) * (width / 1920) * 0.85).toFixed(1);
          const op = Math.max(0.08, Math.min(0.95, ((p.intensity ?? 48) / 100) * 0.85)).toFixed(2);
          const haloTint = isHalo ? ',colorbalance=rh=0.65:gh=-0.15:bh=-0.55' : '';

          filterParts.push(
            `[${currentPad}]split[${gbPad}][${ghPad}]`,
            `[${ghPad}]lutyuv=y='gt(val\\,${thresh})*(val-${thresh})*${gain}':u=128:v=128,gblur=sigma=${sigma}${haloTint},format=gbrp[${gblurPad}]`,
            `[${gbPad}]format=gbrp[${gbasePad}]`,
            `[${gbasePad}][${gblurPad}]blend=all_mode=screen:all_opacity=${op},format=yuv420p[${postPad}]`
          );
          currentPad = postPad;
        }
      }

      // Leica White EXIF Bar OR Cinema Semi-Transparent Badge
      const wmText = escapeDrawtext(
        (clip.customWatermark && clip.customWatermark.trim()) ||
          clip.meta?.watermarkSummary ||
          clip.name
      );
      if (isLeica) {
        chain.push(`pad=${width}:${height}:0:0:color=#f5f5f5`);
        const wmSize = Math.max(16, Math.round(height * 0.024));
        chain.push(
          `drawtext=text='${wmText}'${fontArg}:fontsize=${wmSize}:fontcolor=#18181b:x=(w-text_w)/2:y=${contentH}+(${barH}-text_h)/2`
        );
      } else if (clip.watermarkStyle === 'cinema-badge') {
        const badgeH = Math.round(height * 0.055);
        const wmSize = Math.max(15, Math.round(height * 0.02));
        chain.push(`drawbox=x=0:y=ih-${badgeH}:w=iw:h=${badgeH}:color=black@0.55:t=fill`);
        chain.push(
          `drawtext=text='${wmText}'${fontArg}:fontsize=${wmSize}:fontcolor=white@0.92:x=(w-text_w)/2:y=ih-${badgeH}+(${badgeH}-text_h)/2`
        );
      }

      // Optional title / subtitle overlay
      if (clip.textOverlay && clip.textOverlay.trim()) {
        const safeText = escapeDrawtext(clip.textOverlay.trim());
        const fontSize = Math.round((clip.textSize || 44) * (height / 1080));
        const yExpr =
          clip.textPosition === 'top'
            ? 'h*0.11'
            : clip.textPosition === 'center'
            ? `(${contentH}-text_h)/2`
            : `${contentH}-text_h-h*0.09`;
        chain.push(
          `drawtext=text='${safeText}'${fontArg}:fontsize=${fontSize}:fontcolor=white:shadowcolor=black@0.75:shadowx=2:shadowy=2:x=(w-text_w)/2:y=${yExpr}`
        );
      }

      // Optional Fade In / Fade Out
      const fadeDur = Math.min(0.6, dur / 3);
      if (clip.fadeIn) {
        chain.push(`fade=t=in:st=0:d=${fadeDur.toFixed(2)}`);
      }
      if (clip.fadeOut) {
        const outStart = Math.max(0, dur - fadeDur);
        chain.push(`fade=t=out:st=${outStart.toFixed(2)}:d=${fadeDur.toFixed(2)}`);
      }

      chain.push(
        `fps=${fps}`,
        'setsar=1',
        'format=yuv420p',
        `trim=duration=${dur.toFixed(3)}`,
        'setpts=PTS-STARTPTS',
        'settb=AVTB'
      );
      filterParts.push(`[${currentPad}]${chain.join(',')}[v${i}]`);
    }

    // Join clips with FFmpeg xfade transitions or hard cuts (exact parity with computeTimelineLayout)
    let joinedPad = 'v0';
    let totalDuration = clipDurs[0] || 0;

    if (clips.length > 1) {
      for (let i = 1; i < clips.length; i++) {
        const prevClip = clips[i - 1];
        const prevDur = clipDurs[i - 1];
        const curDur = clipDurs[i];
        const outPad = `vjoin_${i}`;

        const trans = prevClip.transitionOut;
        const ffTrans = trans && trans.type && ffmpegTransMap[trans.type];
        let overlap = 0;
        if (ffTrans) {
          const maxOv = Math.min(prevDur * 0.45, curDur * 0.45);
          const clamped = Math.max(0.2, Math.min(2.0, Number(trans.duration) || 0.8, maxOv));
          if (clamped >= 0.2) overlap = Number(clamped.toFixed(3));
        }

        if (overlap > 0) {
          const offset = Math.max(0, totalDuration - overlap);
          filterParts.push(
            `[${joinedPad}][v${i}]xfade=transition=${ffTrans}:duration=${overlap.toFixed(
              3
            )}:offset=${offset.toFixed(3)},settb=AVTB[${outPad}]`
          );
          totalDuration = totalDuration + curDur - overlap;
        } else {
          filterParts.push(
            `[${joinedPad}][v${i}]concat=n=2:v=1:a=0,settb=AVTB[${outPad}]`
          );
          totalDuration = totalDuration + curDur;
        }
        joinedPad = outPad;
      }
    }

    const validSubtitles = Array.isArray(subtitles)
      ? subtitles.filter((s) => s && typeof s.text === 'string' && s.text.trim() && s.end > s.start)
      : [];

    const tempSubFiles = [];
    const cleanupTempSubs = () => {
      for (const f of tempSubFiles) {
        try {
          if (fs.existsSync(f)) fs.unlinkSync(f);
        } catch {
          // ignore
        }
      }
    };

    if (validSubtitles.length > 0) {
      const runId = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const subChain = [];

      validSubtitles.forEach((sub, idx) => {
        const tmpFile = path.join(os.tmpdir(), `atelier_sub_${runId}_${idx}.txt`);
        fs.writeFileSync(tmpFile, sub.text.trim(), 'utf-8');
        tempSubFiles.push(tmpFile);

        const escFile = tmpFile.replace(/\\/g, '/').replace(/:/g, '\\:');
        const fsPx = Math.max(14, Math.round((sub.fontSize || 42) * (height / 1080)));
        const yPct = Math.max(5, Math.min(95, Number(sub.yPercent ?? 88))) / 100;
        const startStr = Math.max(0, Number(sub.start) || 0).toFixed(2);
        const endStr = Math.max(Number(sub.start) + 0.1, Number(sub.end) || 1).toFixed(2);
        const color =
          sub.style === 'cinema-gold'
            ? '#facc15'
            : /^#[0-9a-fA-F]{6}$/.test(sub.color || '')
            ? sub.color
            : '#ffffff';

        const styleExtra =
          sub.style === 'box'
            ? `:box=1:boxcolor=black@0.62:boxborderw=${Math.max(6, Math.round(fsPx * 0.25))}`
            : `:borderw=${Math.max(1, Math.round(fsPx * 0.055))}:bordercolor=black@0.9:shadowcolor=black@0.75:shadowx=2:shadowy=2`;

        subChain.push(
          `drawtext=textfile='${escFile}'${fontArg}:fontsize=${fsPx}:fontcolor=${color}${styleExtra}:line_spacing=${Math.round(
            fsPx * 0.22
          )}:x=(w-text_w)/2:y=h*${yPct.toFixed(3)}-text_h/2:enable='between(t\\,${startStr}\\,${endStr})'`
        );
      });

      filterParts.push(`[${joinedPad}]${subChain.join(',')}[vout]`);
    } else {
      filterParts.push(`[${joinedPad}]null[vout]`);
    }

    const validAudio = Array.isArray(audioClips)
      ? audioClips.find((a) => a.filePath && fs.existsSync(a.filePath))
      : null;

    const mapArgs = ['-map', '[vout]'];
    if (validAudio) {
      const audioIdx = clips.length;
      const aTrim = Math.max(0, Number(validAudio.trimStart) || 0);
      inputs.push('-ss', aTrim.toFixed(3), '-t', totalDuration.toFixed(3), '-i', validAudio.filePath);
      const vol = Math.max(0, Math.min(2, (validAudio.volume ?? 100) / 100));
      filterParts.push(`[${audioIdx}:a]volume=${vol.toFixed(2)},apad=whole_dur=${totalDuration.toFixed(3)}[aout]`);
      mapArgs.push('-map', '[aout]', '-c:a', 'aac', '-b:a', '192k', '-shortest');
    }

    const args = [
      '-y',
      ...inputs,
      '-filter_complex',
      filterParts.join(';'),
      ...mapArgs,
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      String(Math.max(14, Math.min(28, Number(crf) || 19))),
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      outputPath,
    ];

    return new Promise((resolve) => {
      const proc = spawn(ffmpegBin, args, { windowsHide: true });
      activeFfmpegProc = proc;
      let errTail = '';

      proc.stderr.on('data', (chunk) => {
        const text = chunk.toString();
        errTail = (errTail + text).slice(-2000);
        const curSec = parseFfmpegTime(text);
        if (curSec !== null && totalDuration > 0) {
          const pct = Math.min(99, Math.max(1, Math.round((curSec / totalDuration) * 100)));
          event.sender.send('video:exportProgress', { percent: pct });
        }
      });

      proc.on('error', (err) => {
        activeFfmpegProc = null;
        cleanupTempSubs();
        resolve({ ok: false, error: `启动 FFmpeg 失败：${err.message}` });
      });

      proc.on('close', (code) => {
        activeFfmpegProc = null;
        cleanupTempSubs();
        if (code === 0) {
          event.sender.send('video:exportProgress', { percent: 100 });
          resolve({ ok: true, filePath: outputPath });
        } else {
          resolve({
            ok: false,
            error: `导出中断或失败 (code ${code})：${errTail.slice(-300)}`,
          });
        }
      });
    });
  });

  ipcMain.handle('store:load', async () => {
    try {
      const p = STORE_FILE();
      if (!fs.existsSync(p)) return null;
      const data = JSON.parse(fs.readFileSync(p, 'utf-8'));
      if (Array.isArray(data?.media)) {
        data.media = data.media.filter((m) => !m.filePath || fs.existsSync(m.filePath));
      }
      if (Array.isArray(data?.clips)) {
        data.clips = data.clips.filter((c) => !c.filePath || fs.existsSync(c.filePath));
      }
      if (Array.isArray(data?.audioClips)) {
        data.audioClips = data.audioClips.filter(
          (a) => !a.filePath || fs.existsSync(a.filePath)
        );
      }
      return data;
    } catch {
      return null;
    }
  });

  ipcMain.handle('store:save', async (_event, state) => {
    try {
      fs.writeFileSync(STORE_FILE(), JSON.stringify(state, null, 2), 'utf-8');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (activeFfmpegProc) {
    activeFfmpegProc.kill('SIGKILL');
    activeFfmpegProc = null;
  }
  if (process.platform !== 'darwin') app.quit();
});
