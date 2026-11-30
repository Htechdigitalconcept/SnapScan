import { createWorker } from 'tesseract.js';
import type { Worker } from 'tesseract.js';
import type { SmartEntity } from '../types';

let activeWorker: Worker | null = null;
let currentWorkerLang = '';

export interface OCRProgress {
  status: string;
  progress: number; // 0 to 100
}

export interface OCRResult {
  text: string;
  confidence: number;
  entities: SmartEntity[];
}

export async function runLocalOCR(
  imageSrc: string,
  lang: string = 'eng',
  onProgress?: (info: OCRProgress) => void
): Promise<OCRResult> {
  onProgress?.({ status: 'Initializing on-device AI engine...', progress: 5 });

  if (!activeWorker || currentWorkerLang !== lang) {
    if (activeWorker) {
      try {
        await activeWorker.terminate();
      } catch {
        // ignore termination error
      }
      activeWorker = null;
    }

    activeWorker = await createWorker(lang, 1, {
      logger: (m) => {
        if (m && typeof m.progress === 'number') {
          const pct = Math.min(99, Math.max(5, Math.round(m.progress * 100)));
          const friendlyStatus = formatTesseractStatus(m.status);
          onProgress?.({ status: friendlyStatus, progress: pct });
        }
      },
    });
    currentWorkerLang = lang;
  }

  onProgress?.({ status: 'Scanning text lines & characters...', progress: 45 });

  const result = await activeWorker.recognize(imageSrc);
  const rawText = result.data.text || '';
  const cleanedText = cleanExtractedText(rawText);
  const confidence = Math.round(result.data.confidence || 0);
  const entities = extractSmartEntities(cleanedText);

  onProgress?.({ status: 'Completed!', progress: 100 });

  return {
    text: cleanedText,
    confidence,
    entities,
  };
}

function formatTesseractStatus(status: string): string {
  if (!status) return 'Processing image...';
  const s = status.toLowerCase();
  if (s.includes('loading tesseract core')) return 'Loading WebAssembly OCR core...';
  if (s.includes('initializing tesseract')) return 'Initializing neural network...';
  if (s.includes('loading language')) return 'Loading language dictionary (cached offline)...';
  if (s.includes('recognizing text')) return 'Extracting text with AI OCR...';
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
 * Local Smart AI Post-Processor ($0 rule + pattern intelligence):
 * Extracts actionable emails, phone numbers, URLs, currency totals, and dates,
 * and powers smart formatting & bullet summaries.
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

  // Phone numbers (international & local formats)
  const phoneRegex = /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{3,4}[\s.-])\d{3,4}[\s.-]?\d{3,4}\b/g;
  for (const m of text.matchAll(phoneRegex)) {
    const digits = m[0].replace(/\D/g, '');
    if (digits.length >= 9 && digits.length <= 15) {
      pushUnique('phone', m[0]);
    }
  }

  // Currency / Amounts ($, €, £, ₦, ₹, USD, NGN, etc.)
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

    // Keep bullet points, numbered lists, or short uppercase headers on their own lines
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
      // De-hyphenate word split across lines
      buffer = buffer.slice(0, -1) + line;
    } else if (/[.!?:]$/.test(buffer)) {
      buffer += ' ' + line;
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
    // Slight boost for numbers/amounts and early position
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
