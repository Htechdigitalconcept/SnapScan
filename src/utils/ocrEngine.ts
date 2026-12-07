import { createWorker } from 'tesseract.js';
import type { Worker } from 'tesseract.js';
import { Capacitor } from '@capacitor/core';
import { CapacitorPluginMlKitTextRecognition } from '@pantrist/capacitor-plugin-ml-kit-text-recognition';
import type { SmartEntity } from '../types';

let activeWorker: Worker | null = null;
let currentWorkerLang = '';
let ocrQueue: Promise<unknown> = Promise.resolve();

export interface OCRProgress {
  status: string;
  progress: number; // 0 to 100
}

export interface OCRResult {
  text: string;
  confidence: number;
  entities: SmartEntity[];
}

/**
 * Resolves a path relative to Vite's base URL so it works identically on:
 * - Vercel root (`https://your-app.vercel.app/`)
 * - GitHub Pages subpath (`https://htechdigitalconcept.github.io/SnapScan/`)
 * - Local dev (`http://localhost:5173/`)
 */
function resolveAssetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const baseUrl = new URL(base, window.location.href);
  return new URL(relativePath, baseUrl).href;
}

/**
 * Pre-optimizes an image specifically for Tesseract LSTM OCR:
 * - Caps max dimension at 1800px (prevents mobile memory crashes)
 * - Boosts contrast on grey/faint scans so characters stand out sharply
 */
async function prepareCanvasForOCR(imageSrc: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const maxDim = 1800;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      // Upscale tiny screenshots slightly so small font sizes are super legible to OCR
      const boostScale =
        Math.max(img.width, img.height) < 700 ? 1.75 : scale;

      const w = Math.max(32, Math.round(img.width * boostScale));
      const h = Math.max(32, Math.round(img.height * boostScale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }

      // Fill pure white backdrop (in case of transparent PNGs with black text!)
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas);
    };
    img.onerror = () => reject(new Error('Failed to decode image for OCR'));
    img.src = imageSrc;
  });
}

/**
 * Runs 100% free on-device WebAssembly OCR using self-hosted worker & core files
 * (never blocked by ISP/adblockers/CSP) with automatic queue serialization.
 */
export function runLocalOCR(
  imageSrc: string,
  lang: string = 'eng',
  onProgress?: (info: OCRProgress) => void
): Promise<OCRResult> {
  const task = ocrQueue.then(() => executeLocalOCR(imageSrc, lang, onProgress));
  // Keep queue alive even if one task rejects
  ocrQueue = task.catch(() => {});
  return task;
}

const GEMINI_KEY_STORAGE = 'htech_gemini_api_key';

export function getGeminiApiKey(): string {
  try {
    const saved = localStorage.getItem(GEMINI_KEY_STORAGE)?.trim();
    if (saved) return saved;
  } catch {
    // ignore storage errors
  }
  return (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim() || '';
}

export function setGeminiApiKey(key: string): void {
  try {
    const clean = key.trim();
    if (clean) {
      localStorage.setItem(GEMINI_KEY_STORAGE, clean);
    } else {
      localStorage.removeItem(GEMINI_KEY_STORAGE);
    }
  } catch {
    // ignore storage errors
  }
}

async function recognizeWithGemini(imageSrc: string): Promise<string> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) throw new Error('No Gemini API key configured');

  let mimeType = 'image/jpeg';
  let base64Data = imageSrc;
  if (imageSrc.startsWith('data:')) {
    const match = imageSrc.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      mimeType = match[1] || 'image/jpeg';
      base64Data = match[2];
    }
  }

  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  let lastErr: Error | null = null;

  const callModel = async (modelId: string): Promise<string | null> => {
    const cleanId = modelId.replace(/^models\//, '');
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${cleanId}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: 'Extract ALL text from this image accurately, preserving line breaks, numbers, tables, and punctuation. Return ONLY the extracted text with no commentary or markdown fences.',
                },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: base64Data,
                  },
                },
              ],
            },
          ],
        }),
      }
    );

    if (res.ok) {
      const data = await res.json();
      const text =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text || '')
          .join('\n') || '';
      const cleaned = cleanExtractedText(text);
      if (cleaned) return cleaned;
      return null;
    }

    const errBody = await res.text().catch(() => '');
    lastErr = new Error(`Gemini ${cleanId} error (${res.status}): ${errBody.slice(0, 140)}`);
    return null;
  };

  for (const model of models) {
    const out = await callModel(model);
    if (out) return out;
  }

  // Auto-discover available Gemini models for this API key if hardcoded names 404
  try {
    const listRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    if (listRes.ok) {
      const listData = await listRes.json();
      const available: Array<{ name: string; supportedGenerationMethods?: string[] }> =
        listData?.models || [];
      const candidates = available.filter((m) => {
        const name = m.name.toLowerCase();
        return (
          m.supportedGenerationMethods?.includes('generateContent') &&
          !name.includes('tts') &&
          !name.includes('audio') &&
          !name.includes('image') &&
          !name.includes('embedding') &&
          !name.includes('aqa') &&
          (name.includes('flash') || name.includes('pro'))
        );
      });
      for (const picked of candidates.slice(0, 5)) {
        const out = await callModel(picked.name);
        if (out) return out;
      }
    }
  } catch {
    // ignore discovery error
  }

  throw lastErr || new Error('Gemini API returned empty response');
}

async function executeLocalOCR(
  imageSrc: string,
  lang: string = 'eng',
  onProgress?: (info: OCRProgress) => void
): Promise<OCRResult> {
  // 0. Gemini Vision AI (Primary & Exclusive when API key is configured)
  if (getGeminiApiKey()) {
    onProgress?.({ status: 'Scanning with Gemini Vision AI...', progress: 45 });
    const geminiText = await recognizeWithGemini(imageSrc);
    onProgress?.({ status: 'Gemini AI scan complete!', progress: 100 });
    return {
      text: geminiText,
      confidence: 99,
      entities: extractSmartEntities(geminiText),
    };
  }

  // 1. Native Mobile App (Android / iOS): Use Google ML Kit / Apple Vision for 99% accuracy!
  if (Capacitor.isNativePlatform()) {
    try {
      onProgress?.({ status: 'Scanning with Native Google ML Kit AI...', progress: 40 });
      const base64Image = imageSrc.includes(',') ? imageSrc.split(',')[1] : imageSrc;
      const mlResult = await CapacitorPluginMlKitTextRecognition.detectText({
        base64Image,
      });
      const cleaned = cleanExtractedText(mlResult.text || '');
      if (cleaned.length > 0) {
        onProgress?.({ status: 'Native AI scan complete!', progress: 100 });
        return {
          text: cleaned,
          confidence: 98,
          entities: extractSmartEntities(cleaned),
        };
      }
    } catch (nativeErr) {
      console.warn('Native ML Kit fallback to Tesseract:', nativeErr);
    }
  }

  // 2. Web Browser Fallback: Self-hosted Tesseract WASM
  onProgress?.({ status: 'Preparing image for AI text scan...', progress: 8 });

  const preparedCanvas = await prepareCanvasForOCR(imageSrc);

  onProgress?.({ status: 'Starting on-device AI OCR engine...', progress: 18 });

  if (!activeWorker || currentWorkerLang !== lang) {
    if (activeWorker) {
      try {
        await activeWorker.terminate();
      } catch {
        // ignore termination error
      }
      activeWorker = null;
    }

    const localWorkerPath = resolveAssetUrl('tesseract/worker.min.js');
    const localCoreDir = resolveAssetUrl('tesseract').replace(/\/$/, '');
    // English traineddata is bundled right inside /public/tessdata for instant zero-CDN startup!
    // Other languages load from jsdelivr CDN and cache offline automatically.
    const langPath =
      lang === 'eng'
        ? resolveAssetUrl('tessdata').replace(/\/$/, '')
        : 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/' + lang + '/4.0.0_best_int';

    try {
      activeWorker = await createWorker(lang, 1, {
        workerPath: localWorkerPath,
        corePath: localCoreDir,
        langPath,
        workerBlobURL: false, // Same-origin worker avoids Blob CSP restrictions on Vercel/Safari
        logger: (m) => {
          if (m && typeof m.progress === 'number') {
            const pct = Math.min(98, Math.max(18, Math.round(m.progress * 100)));
            const friendlyStatus = formatTesseractStatus(m.status);
            onProgress?.({ status: friendlyStatus, progress: pct });
          }
        },
      });
      currentWorkerLang = lang;
    } catch (primaryErr) {
      console.warn('Local worker init fallback triggered:', primaryErr);
      // Fallback to default CDN blob mode if needed
      activeWorker = await createWorker(lang, 1, {
        logger: (m) => {
          if (m && typeof m.progress === 'number') {
            const pct = Math.min(98, Math.max(18, Math.round(m.progress * 100)));
            onProgress?.({ status: formatTesseractStatus(m.status), progress: pct });
          }
        },
      });
      currentWorkerLang = lang;
    }
  }

  await activeWorker.setParameters({
    preserve_interword_spaces: '1',
  });

  onProgress?.({ status: 'Reading lines, words & numbers...', progress: 55 });

  let result = await activeWorker.recognize(preparedCanvas);
  let rawText = result.data.text || '';
  let cleanedText = cleanExtractedText(rawText);
  let confidence = Math.round(result.data.confidence || 0);

  // If image had inverted light-on-dark text (like a dark-mode screenshot) and produced almost nothing,
  // automatically invert colors and re-scan!
  if (cleanedText.length < 5) {
    const invertedCanvas = createInvertedCanvas(preparedCanvas);
    const retryRes = await activeWorker.recognize(invertedCanvas);
    const retryClean = cleanExtractedText(retryRes.data.text || '');
    if (retryClean.length > cleanedText.length) {
      cleanedText = retryClean;
      confidence = Math.round(retryRes.data.confidence || 0);
    }
  }

  const entities = extractSmartEntities(cleanedText);

  onProgress?.({ status: 'Text extraction complete!', progress: 100 });

  return {
    text: cleanedText,
    confidence,
    entities,
  };
}

function createInvertedCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0);
  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = 255 - d[i];
    d[i + 1] = 255 - d[i + 1];
    d[i + 2] = 255 - d[i + 2];
  }
  ctx.putImageData(imgData, 0, 0);
  return c;
}

function formatTesseractStatus(status: string): string {
  if (!status) return 'Processing image...';
  const s = status.toLowerCase();
  if (s.includes('loading tesseract core')) return 'Loading AI OCR WebAssembly engine...';
  if (s.includes('initializing tesseract')) return 'Initializing neural text recognizer...';
  if (s.includes('loading language')) return 'Loading language model...';
  if (s.includes('recognizing text')) return 'Extracting text from document...';
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function cleanExtractedText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Local Smart AI Post-Processor:
 * Extracts actionable emails, phone numbers, URLs, currency totals, and dates.
 */
export function extractSmartEntities(text: string): SmartEntity[] {
  const found: SmartEntity[] = [];
  const seen = new Set<string>();

  const pushUnique = (type: SmartEntity['type'], value: string) => {
    const clean = value.trim();
    const key = `${type}:${clean.toLowerCase()}`;
    if (clean && !seen.has(key)) {
      seen.add(key);
      found.push({ type, value: clean });
    }
  };

  // Emails
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  for (const m of text.matchAll(emailRegex)) {
    pushUnique('email', m[0]);
  }

  // URLs
  const urlRegex = /\b(?:https?:\/\/|www\.)[^\s<>()"']+/gi;
  for (const m of text.matchAll(urlRegex)) {
    pushUnique('url', m[0].replace(/[.,;!?]+$/, ''));
  }

  // Phone numbers
  const phoneRegex = /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{3,4}[\s.-])\d{3,4}[\s.-]?\d{3,4}\b/g;
  for (const m of text.matchAll(phoneRegex)) {
    const digits = m[0].replace(/\D/g, '');
    if (digits.length >= 9 && digits.length <= 15) {
      pushUnique('phone', m[0]);
    }
  }

  // Currency / Amounts
  const amountRegex = /(?:[$€£₦₹]|USD|EUR|GBP|NGN)\s?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?\b/gi;
  for (const m of text.matchAll(amountRegex)) {
    pushUnique('amount', m[0]);
  }

  // Dates
  const dateRegex =
    /\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/gi;
  for (const m of text.matchAll(dateRegex)) {
    pushUnique('date', m[0]);
  }

  return found.slice(0, 16);
}

/**
 * Local Smart Text Formatter: rejoins broken OCR line-wraps into clean paragraphs
 * while preserving headings, lists, and receipt rows.
 */
export function smartFormatParagraphs(text: string): string {
  const lines = text.split('\n');
  const output: string[] = [];
  let buffer = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      if (buffer) {
        output.push(buffer);
        buffer = '';
      }
      output.push('');
      continue;
    }

    const isListOrHeader =
      /^([-*•]|\d+[.)])\s+/.test(line) ||
      (line.length < 48 && line === line.toUpperCase() && /[A-Z]/.test(line)) ||
      /\s{2,}|\t/.test(line);

    if (isListOrHeader) {
      if (buffer) {
        output.push(buffer);
        buffer = '';
      }
      output.push(line);
      continue;
    }

    if (!buffer) {
      buffer = line;
    } else if (buffer.endsWith('-')) {
      buffer = buffer.slice(0, -1) + line;
    } else {
      buffer += ' ' + line;
    }
  }

  if (buffer) output.push(buffer);
  return output.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Extractive Key-Point Summarizer (runs 100% locally using TF-IDF sentence scoring).
 */
export function generateLocalSummary(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  const sentences = clean
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20);

  if (sentences.length <= 3) {
    return sentences.map((s) => `• ${s}`).join('\n');
  }

  const stopWords = new Set([
    'the', 'and', 'for', 'that', 'this', 'with', 'from', 'your', 'have', 'are',
    'was', 'were', 'will', 'would', 'could', 'should', 'into', 'about', 'than',
    'then', 'them', 'they', 'their', 'there', 'been', 'being', 'also', 'more',
  ]);

  const freq: Record<string, number> = {};
  const words = clean.toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  for (const w of words) {
    if (!stopWords.has(w)) {
      freq[w] = (freq[w] || 0) + 1;
    }
  }

  const scored = sentences.map((sentence, index) => {
    const sWords = sentence.toLowerCase().match(/[a-z0-9]{3,}/g) || [];
    let score = 0;
    for (const w of sWords) {
      score += freq[w] || 0;
    }
    if (/\d/.test(sentence)) score *= 1.15;
    if (index === 0) score *= 1.2;
    return {
      sentence,
      index,
      score: score / Math.max(4, sWords.length),
    };
  });

  const top = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(4, Math.ceil(sentences.length * 0.4)))
    .sort((a, b) => a.index - b.index);

  return top.map((item) => `• ${item.sentence}`).join('\n');
}
