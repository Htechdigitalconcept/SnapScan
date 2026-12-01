import type { FilterMode, Point, SignaturePlacement } from '../types';

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Automatically detects the 4 corners of a bright/rectangular document against a background.
 * Uses downsampled luminance & gradient thresholding + corner extreme projection.
 * Falls back cleanly to a smart padded rectangle if the image has uniform background.
 */
export async function autoDetectDocumentCorners(
  imageSrc: string
): Promise<[Point, Point, Point, Point]> {
  try {
    const img = await loadImage(imageSrc);
    const maxDim = 260;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(32, Math.round(img.width * scale));
    const h = Math.max(32, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return defaultCorners(0);

    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    // Compute grayscale & border average brightness
    const gray = new Float32Array(w * h);
    let borderSum = 0;
    let borderCount = 0;
    let totalSum = 0;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        gray[y * w + x] = lum;
        totalSum += lum;
        if (x < 4 || x >= w - 4 || y < 4 || y >= h - 4) {
          borderSum += lum;
          borderCount++;
        }
      }
    }

    const borderMean = borderSum / Math.max(1, borderCount);
    const totalMean = totalSum / (w * h);

    // Check if there is a distinct brighter paper sheet against a darker desk/backdrop
    const contrastDiff = totalMean - borderMean;
    if (contrastDiff < 10) {
      // Probably already a full-bleed digital screenshot or white background document
      return [
        { x: 0.0, y: 0.0 },
        { x: 1.0, y: 0.0 },
        { x: 1.0, y: 1.0 },
        { x: 0.0, y: 1.0 },
      ];
    }

    // Otsu-inspired threshold between border and bright interior
    const threshold = borderMean + Math.max(18, contrastDiff * 0.65);

    // Collect foreground candidate points that pass a neighborhood density check (noise rejection)
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      if (gray[i] >= threshold) mask[i] = 1;
    }

    const fgPoints: { x: number; y: number }[] = [];
    for (let y = 3; y < h - 3; y++) {
      for (let x = 3; x < w - 3; x++) {
        if (!mask[y * w + x]) continue;
        // 5x5 density check
        let count = 0;
        for (let dy = -2; dy <= 2; dy++) {
          const row = (y + dy) * w;
          for (let dx = -2; dx <= 2; dx++) {
            count += mask[row + x + dx];
          }
        }
        if (count >= 18) {
          fgPoints.push({ x, y });
        }
      }
    }

    // Need enough area (at least 12% of frame and at most 96%)
    const areaRatio = fgPoints.length / (w * h);
    if (areaRatio < 0.12 || areaRatio > 0.96) {
      return [
        { x: 0.0, y: 0.0 },
        { x: 1.0, y: 0.0 },
        { x: 1.0, y: 1.0 },
        { x: 0.0, y: 1.0 },
      ];
    }

    // Project onto 4 diagonal axes to find extreme corners of the quadrilateral:
    // TL minimizes (x + y), BR maximizes (x + y)
    // TR maximizes (x - y), BL minimizes (x - y)
    let minSum = Infinity,
      maxSum = -Infinity,
      maxDiff = -Infinity,
      minDiff = Infinity;

    let tl = { x: 0, y: 0 };
    let tr = { x: w - 1, y: 0 };
    let br = { x: w - 1, y: h - 1 };
    let bl = { x: 0, y: h - 1 };

    // Normalize x and y so aspect ratio doesn't skew diagonal projections
    for (const p of fgPoints) {
      const nx = p.x / w;
      const ny = p.y / h;
      const sum = nx + ny;
      const diff = nx - ny;

      if (sum < minSum) {
        minSum = sum;
        tl = p;
      }
      if (sum > maxSum) {
        maxSum = sum;
        br = p;
      }
      if (diff > maxDiff) {
        maxDiff = diff;
        tr = p;
      }
      if (diff < minDiff) {
        minDiff = diff;
        bl = p;
      }
    }

    const corners: [Point, Point, Point, Point] = [
      { x: clamp01(tl.x / w), y: clamp01(tl.y / h) },
      { x: clamp01(tr.x / w), y: clamp01(tr.y / h) },
      { x: clamp01(br.x / w), y: clamp01(br.y / h) },
      { x: clamp01(bl.x / w), y: clamp01(bl.y / h) },
    ];

    // Validate convex non-degenerate quad
    const polyArea = polygonArea(corners);
    if (polyArea < 0.1) {
      return defaultCorners(0);
    }

    return corners;
  } catch {
    return defaultCorners(0);
  }
}

export function defaultCorners(margin = 0): [Point, Point, Point, Point] {
  return [
    { x: margin, y: margin },
    { x: 1 - margin, y: margin },
    { x: 1 - margin, y: 1 - margin },
    { x: margin, y: 1 - margin },
  ];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function polygonArea(pts: [Point, Point, Point, Point]): number {
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    area += pts[i].x * pts[j].y;
    area -= pts[j].x * pts[i].y;
  }
  return Math.abs(area) / 2;
}

/**
 * Solves an 8x8 linear system using Gaussian elimination with partial pivoting
 * to compute a 3x3 homography matrix mapping destination rectangle (u, v) -> source quad (x, y).
 */
function computeHomographyInverse(
  dstW: number,
  dstH: number,
  srcPts: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number }]
): number[] {
  const dstPts = [
    { x: 0, y: 0 },
    { x: dstW - 1, y: 0 },
    { x: dstW - 1, y: dstH - 1 },
    { x: 0, y: dstH - 1 },
  ];

  // Map dst (x,y) -> src (X,Y)
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const x = dstPts[i].x;
    const y = dstPts[i].y;
    const X = srcPts[i].x;
    const Y = srcPts[i].y;

    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]);
    b.push(X);
    A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]);
    b.push(Y);
  }

  const h = solveLinearSystem(A, b);
  return [...h, 1];
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, idx) => [...row, b[idx]]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[maxRow][col])) {
        maxRow = row;
      }
    }
    [M[col], M[maxRow]] = [M[maxRow], M[col]];

    const pivot = M[col][col] || 1e-12;
    for (let j = col; j <= n; j++) {
      M[col][j] /= pivot;
    }

    for (let i = 0; i < n; i++) {
      if (i !== col) {
        const factor = M[i][col];
        for (let j = col; j <= n; j++) {
          M[i][j] -= factor * M[col][j];
        }
      }
    }
  }

  return M.map((row) => row[n]);
}

function isFullFrameCorners(corners: [Point, Point, Point, Point]): boolean {
  return (
    Math.abs(corners[0].x) < 0.005 &&
    Math.abs(corners[0].y) < 0.005 &&
    Math.abs(corners[1].x - 1) < 0.005 &&
    Math.abs(corners[1].y) < 0.005 &&
    Math.abs(corners[2].x - 1) < 0.005 &&
    Math.abs(corners[2].y - 1) < 0.005 &&
    Math.abs(corners[3].x) < 0.005 &&
    Math.abs(corners[3].y - 1) < 0.005
  );
}

/**
 * Applies 4-point perspective warp (homography), rotation, brightness/contrast,
 * and CamScanner-grade document enhancement filters entirely on-device.
 */
export async function processScanImage(
  originalSrc: string,
  options: {
    corners: [Point, Point, Point, Point];
    filter: FilterMode;
    rotation: number;
    brightness: number;
    contrast: number;
    signature?: SignaturePlacement;
    maxDimension?: number;
  }
): Promise<string> {
  const img = await loadImage(originalSrc);
  const maxDim = options.maxDimension ?? 1800;

  // Source pixel coordinates
  const srcW = img.width;
  const srcH = img.height;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
  srcCtx.drawImage(img, 0, 0);

  let warpedCanvas: HTMLCanvasElement;

  if (isFullFrameCorners(options.corners)) {
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));
    warpedCanvas = document.createElement('canvas');
    warpedCanvas.width = targetW;
    warpedCanvas.height = targetH;
    const wCtx = warpedCanvas.getContext('2d', { willReadFrequently: true })!;
    wCtx.drawImage(img, 0, 0, targetW, targetH);
  } else {
    const pts = options.corners.map((p) => ({
      x: p.x * (srcW - 1),
      y: p.y * (srcH - 1),
    })) as [
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
    ];

    const topWidth = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    const bottomWidth = Math.hypot(pts[2].x - pts[3].x, pts[2].y - pts[3].y);
    const leftHeight = Math.hypot(pts[3].x - pts[0].x, pts[3].y - pts[0].y);
    const rightHeight = Math.hypot(pts[2].x - pts[1].x, pts[2].y - pts[1].y);

    let dstW = Math.max(10, Math.round(Math.max(topWidth, bottomWidth)));
    let dstH = Math.max(10, Math.round(Math.max(leftHeight, rightHeight)));

    const outScale = Math.min(1, maxDim / Math.max(dstW, dstH));
    dstW = Math.max(10, Math.round(dstW * outScale));
    dstH = Math.max(10, Math.round(dstH * outScale));

    const H = computeHomographyInverse(dstW, dstH, pts);
    const srcImageData = srcCtx.getImageData(0, 0, srcW, srcH);
    const sData = srcImageData.data;

    warpedCanvas = document.createElement('canvas');
    warpedCanvas.width = dstW;
    warpedCanvas.height = dstH;
    const wCtx = warpedCanvas.getContext('2d', { willReadFrequently: true })!;
    const dstImageData = wCtx.createImageData(dstW, dstH);
    const dData = dstImageData.data;

    const [h0, h1, h2, h3, h4, h5, h6, h7] = H;

    for (let y = 0; y < dstH; y++) {
      const hy1 = h1 * y + h2;
      const hy4 = h4 * y + h5;
      const hy7 = h7 * y + 1;
      for (let x = 0; x < dstW; x++) {
        const denom = h6 * x + hy7;
        const sx = (h0 * x + hy1) / denom;
        const sy = (h3 * x + hy4) / denom;

        const outIdx = (y * dstW + x) * 4;
        if (sx >= 0 && sx < srcW - 1 && sy >= 0 && sy < srcH - 1) {
          // Bilinear interpolation for crisp text edges
          const x0 = sx | 0;
          const y0 = sy | 0;
          const dx = sx - x0;
          const dy = sy - y0;
          const w00 = (1 - dx) * (1 - dy);
          const w10 = dx * (1 - dy);
          const w01 = (1 - dx) * dy;
          const w11 = dx * dy;

          const idx00 = (y0 * srcW + x0) * 4;
          const idx10 = idx00 + 4;
          const idx01 = idx00 + srcW * 4;
          const idx11 = idx01 + 4;

          dData[outIdx] =
            sData[idx00] * w00 + sData[idx10] * w10 + sData[idx01] * w01 + sData[idx11] * w11;
          dData[outIdx + 1] =
            sData[idx00 + 1] * w00 +
            sData[idx10 + 1] * w10 +
            sData[idx01 + 1] * w01 +
            sData[idx11 + 1] * w11;
          dData[outIdx + 2] =
            sData[idx00 + 2] * w00 +
            sData[idx10 + 2] * w10 +
            sData[idx01 + 2] * w01 +
            sData[idx11 + 2] * w11;
          dData[outIdx + 3] = 255;
        } else {
          dData[outIdx] = 255;
          dData[outIdx + 1] = 255;
          dData[outIdx + 2] = 255;
          dData[outIdx + 3] = 255;
        }
      }
    }
    wCtx.putImageData(dstImageData, 0, 0);
  }

  // Apply rotation if needed
  const rot = ((options.rotation % 360) + 360) % 360;
  let finalCanvas = warpedCanvas;
  if (rot !== 0) {
    const rCanvas = document.createElement('canvas');
    if (rot === 90 || rot === 270) {
      rCanvas.width = warpedCanvas.height;
      rCanvas.height = warpedCanvas.width;
    } else {
      rCanvas.width = warpedCanvas.width;
      rCanvas.height = warpedCanvas.height;
    }
    const rCtx = rCanvas.getContext('2d', { willReadFrequently: true })!;
    rCtx.translate(rCanvas.width / 2, rCanvas.height / 2);
    rCtx.rotate((rot * Math.PI) / 180);
    rCtx.drawImage(warpedCanvas, -warpedCanvas.width / 2, -warpedCanvas.height / 2);
    finalCanvas = rCanvas;
  }

  // Apply Document Filters + Brightness/Contrast
  if (
    options.filter !== 'original' ||
    options.brightness !== 0 ||
    options.contrast !== 0
  ) {
    applyDocumentFilter(finalCanvas, options.filter, options.brightness, options.contrast);
  }

  // Composite Digital Signature if placed on this page
  if (options.signature && options.signature.dataUrl) {
    try {
      const sigImg = await loadImage(options.signature.dataUrl);
      const fCtx = finalCanvas.getContext('2d');
      if (fCtx && sigImg.width > 0 && sigImg.height > 0) {
        const sigW = finalCanvas.width * options.signature.scale;
        const sigH = sigW * (sigImg.height / sigImg.width);
        const drawX = options.signature.x * finalCanvas.width - sigW / 2;
        const drawY = options.signature.y * finalCanvas.height - sigH / 2;
        fCtx.drawImage(sigImg, drawX, drawY, sigW, sigH);
      }
    } catch {
      // ignore signature draw failure
    }
  }

  return finalCanvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Implements shadow-removal, integral-image adaptive thresholding (Bradley-Roth),
 * Magic Color whitening, and crisp document contrast.
 */
function applyDocumentFilter(
  canvas: HTMLCanvasElement,
  filter: FilterMode,
  brightness: number,
  contrast: number
) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const len = w * h;

  const bOffset = brightness * 2.2;
  const cFactor = (259 * (contrast * 2 + 255)) / (255 * (259 - contrast * 2));

  if (filter === 'original' || filter === 'grayscale') {
    for (let i = 0; i < len; i++) {
      const idx = i * 4;
      let r = cFactor * (data[idx] - 128) + 128 + bOffset;
      let g = cFactor * (data[idx + 1] - 128) + 128 + bOffset;
      let b = cFactor * (data[idx + 2] - 128) + 128 + bOffset;
      r = clamp255(r);
      g = clamp255(g);
      b = clamp255(b);

      if (filter === 'grayscale') {
        const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
        data[idx] = lum;
        data[idx + 1] = lum;
        data[idx + 2] = lum;
      } else {
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return;
  }

  // Build luminance & integral image for fast local background illumination estimation (removes uneven desk shadows!)
  const lum = new Uint8Array(len);
  const integral = new Float64Array((w + 1) * (h + 1));

  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    const intRow = (y + 1) * (w + 1);
    const prevIntRow = y * (w + 1);
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const l = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
      lum[y * w + x] = l;
      rowSum += l;
      integral[intRow + x + 1] = integral[prevIntRow + x + 1] + rowSum;
    }
  }

  const radius = Math.max(12, Math.round(Math.min(w, h) / 24));

  for (let y = 0; y < h; y++) {
    const y1 = Math.max(0, y - radius);
    const y2 = Math.min(h - 1, y + radius);
    const r1 = y1 * (w + 1);
    const r2 = (y2 + 1) * (w + 1);

    for (let x = 0; x < w; x++) {
      const x1 = Math.max(0, x - radius);
      const x2 = Math.min(w - 1, x + radius);
      const count = (x2 - x1 + 1) * (y2 - y1 + 1);

      const sum =
        integral[r2 + x2 + 1] -
        integral[r1 + x2 + 1] -
        integral[r2 + x1] +
        integral[r1 + x1];

      const localMean = sum / count;
      const pIdx = y * w + x;
      const idx = pIdx * 4;
      const pixelLum = lum[pIdx];

      if (filter === 'bw') {
        // Adaptive Bradley-Roth binarization — ultra sharp black ink on pure white paper
        const threshOffset = 11 - brightness * 0.2;
        const isInk = pixelLum < localMean - threshOffset;
        const v = isInk ? 12 : 255;
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
      } else if (filter === 'magic') {
        // Magic Color: divide by local illumination background to erase shadows while keeping ink/stamps colorful!
        const bg = Math.max(45, localMean);
        let r = (data[idx] / bg) * 246;
        let g = (data[idx + 1] / bg) * 246;
        let b = (data[idx + 2] / bg) * 246;

        // Boost contrast so paper becomes crisp white and ink deepens
        r = (r - 190) * 1.42 + 205 + bOffset;
        g = (g - 190) * 1.42 + 205 + bOffset;
        b = (b - 190) * 1.42 + 205 + bOffset;

        // User contrast tweak
        if (contrast !== 0) {
          r = cFactor * (r - 128) + 128;
          g = cFactor * (g - 128) + 128;
          b = cFactor * (b - 128) + 128;
        }

        data[idx] = clamp255(r);
        data[idx + 1] = clamp255(g);
        data[idx + 2] = clamp255(b);
      } else if (filter === 'crisp') {
        // Soft Grayscale Document (anti-aliased text on clean white background, best for OCR)
        const bg = Math.max(45, localMean);
        let normalized = (pixelLum / bg) * 248;
        normalized = (normalized - 188) * 1.65 + 205 + bOffset;
        if (contrast !== 0) {
          normalized = cFactor * (normalized - 128) + 128;
        }
        const v = clamp255(normalized);
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}
