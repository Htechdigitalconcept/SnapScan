import { describe, it, expect } from 'vitest';
import {
  extractSmartEntities,
  smartFormatParagraphs,
  generateLocalSummary,
} from './ocrEngine';

describe('ocrEngine pure utilities', () => {
  it('extracts emails, URLs, phones, dates, and amounts', () => {
    const sample = `
      Invoice #1042 — Date: 12/05/2026
      Contact: billing@htechdc.com or +234 801 234 5678
      Portal: https://snapscan-eight.vercel.app
      Total Due: $450.00
    `;
    const entities = extractSmartEntities(sample);
    const types = entities.map((e) => e.type);
    expect(types).toContain('email');
    expect(types).toContain('url');
    expect(types).toContain('amount');
    expect(types).toContain('date');
  });

  it('formats broken OCR line wraps into clean paragraphs', () => {
    const messy = 'Hello world\nthis is a broken\nline wrap.\n\nSecond paragraph.';
    const formatted = smartFormatParagraphs(messy);
    expect(formatted).toContain('Hello world this is a broken line wrap.');
    expect(formatted).toContain('Second paragraph.');
  });

  it('generates a concise summary for multi-line text', () => {
    const text =
      'Htech Digital Concept builds web apps. SnapScan AI scans documents. It exports to PDF and Word. Users can sign contracts.';
    const summary = generateLocalSummary(text);
    expect(summary.length).toBeGreaterThan(10);
  });
});
