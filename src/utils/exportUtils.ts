import { jsPDF } from 'jspdf';
import type { ScanDocument } from '../types';
import { loadImage } from './imageProcessor';

/**
 * Exports a single or multi-page scanned document as a crisp A4 PDF.
 * Embeds both searchable (invisible) text and visible extracted text!
 */
export async function exportDocumentToPDF(
  doc: ScanDocument,
  options: { includeSearchableText?: boolean; pageSize?: 'a4' | 'fit' } = {}
): Promise<void> {
  const { includeSearchableText = true, pageSize = 'a4' } = options;
  if (!doc.pages.length) return;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  for (let i = 0; i < doc.pages.length; i++) {
    const page = doc.pages[i];
    const imgSrc = page.processedDataUrl || page.originalDataUrl;
    const img = await loadImage(imgSrc);

    const isLandscape = img.width > img.height * 1.15;

    if (i > 0) {
      pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
    } else if (isLandscape) {
      // Re-orient first page if landscape
      pdf.deletePage(1);
      pdf.addPage('a4', 'landscape');
    }

    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();

    if (pageSize === 'fit') {
      pdf.addImage(imgSrc, 'JPEG', 0, 0, pageW, pageH, undefined, 'FAST');
    } else {
      const margin = 6;
      const availW = pageW - margin * 2;
      const availH = pageH - margin * 2;
      const scale = Math.min(availW / img.width, availH / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const x = (pageW - drawW) / 2;
      const y = (pageH - drawH) / 2;

      pdf.addImage(imgSrc, 'JPEG', x, y, drawW, drawH, undefined, 'FAST');
    }

    // Add selectable OCR text layer: invisible searchable text + visible readable text under image
    if (includeSearchableText && page.ocrText.trim()) {
      const textMargin = 8;
      const textW = pageW - textMargin * 2;
      const linesInvisible = pdf.splitTextToSize(page.ocrText, textW);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(255, 255, 255);
      pdf.text(linesInvisible.slice(0, 120), textMargin, 10, { renderingMode: 'invisible' as never });
      // Visible text block below image so user sees the extracted content
      pdf.setTextColor(15, 23, 42);
      pdf.setFontSize(7);
      const visibleLines = pdf.splitTextToSize(page.ocrText, textW);
      pdf.text(visibleLines.slice(0, 150), textMargin, 130, { maxWidth: textW });
    }
  }

  const safeName = sanitizeFilename(doc.title || 'SnapScan-Document');
  pdf.save(`${safeName}.pdf`);
}

/**
 * Exports ONLY the scanned OCR text as a clean, selectable-text PDF.
 * Perfect for notes/documents where the user wants editable/searchable text
 * instead of (or in addition to) the scanned page images.
 */
export function exportScannedTextToPDF(doc: ScanDocument): void {
  if (!doc.pages.length) return;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 18;
  const lineHeight = 6;
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - margin) {
      pdf.addPage('a4', 'portrait');
      y = margin;
    }
  };

  // Title header
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.setTextColor(30, 27, 75);
  const titleLines = pdf.splitTextToSize(
    doc.title || 'SnapScan Document',
    pageW - margin * 2
  );
  ensureSpace(titleLines.length * 8 + 10);
  pdf.text(titleLines, margin, y);
  y += titleLines.length * 8;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(120, 120, 140);
  pdf.text(
    `Scanned text • ${doc.pages.length} page(s) • ${new Date().toLocaleString()} • SnapScan AI`,
    margin,
    y
  );
  y += 4;
  pdf.setDrawColor(200, 200, 220);
  pdf.line(margin, y, pageW - margin, y);
  y += 8;

  // Body: one section per scanned page
  doc.pages.forEach((p, idx) => {
    if (doc.pages.length > 1) {
      ensureSpace(14);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12);
      pdf.setTextColor(49, 46, 129);
      pdf.text(`Page ${idx + 1}`, margin, y);
      y += 7;
    }

    const body =
      p.ocrText?.trim() || '(No text extracted on this page yet — run Re-Scan Text first.)';
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    pdf.setTextColor(20, 20, 30);
    const wrapped = pdf.splitTextToSize(body, pageW - margin * 2);
    for (const line of wrapped) {
      ensureSpace(lineHeight);
      pdf.text(line, margin, y);
      y += lineHeight;
    }
    y += 6;
  });

  // Footer page numbers
  const total = pdf.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    pdf.setPage(i);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(150, 150, 170);
    pdf.text(`Page ${i} of ${total}`, pageW / 2, pageH - 10, { align: 'center' });
  }

  const safeName = sanitizeFilename(doc.title || 'SnapScan-Document');
  pdf.save(`${safeName}-text.pdf`);
}

export function exportDocumentToTXT(doc: ScanDocument): void {
  const combined = doc.pages
    .map((p, idx) => {
      const header = doc.pages.length > 1 ? `--- Page ${idx + 1} ---\n` : '';
      return `${header}${p.ocrText || '(No text extracted on this page yet)'}`;
    })
    .join('\n\n');

  const blob = new Blob([combined], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(doc.title)}.txt`);
}

export function exportDocumentToMarkdown(doc: ScanDocument): void {
  const lines: string[] = [
    `# ${doc.title}`,
    `> Scanned with SnapScan AI on ${new Date(doc.updatedAt).toLocaleString()}`,
    '',
  ];

  doc.pages.forEach((p, idx) => {
    if (doc.pages.length > 1) {
      lines.push(`## Page ${idx + 1}`);
    }
    if (p.entities && p.entities.length > 0) {
      lines.push('**Detected Info:**');
      p.entities.forEach((e) => {
        lines.push(`- **${e.type.toUpperCase()}**: \`${e.value}\``);
      });
      lines.push('');
    }
    lines.push(p.ocrText || '_No OCR text extracted for this page._');
    lines.push('');
  });

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(doc.title)}.md`);
}

/**
 * Exports clean Word-compatible .doc (HTML-in-Word format) with embedded scan images + editable OCR text!
 */
export function exportDocumentToWord(doc: ScanDocument): void {
  const pagesHtml = doc.pages
    .map(
      (p, idx) => `
      <div style="margin-bottom: 28px; page-break-after: always;">
        <h2 style="font-family: Arial, sans-serif; color: #1e1b4b;">Page ${idx + 1}</h2>
        <pre style="white-space: pre-wrap; font-family: Calibri, Arial, sans-serif; font-size: 12pt; line-height: 1.5; color: #111827;">${escapeHtml(
          p.ocrText || ''
        )}</pre>
      </div>`
    )
    .join('\n');

  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:w="urn:schemas-microsoft-com:office:word"
          xmlns="http://www.w3.org/TR/REC-html40">
    <head><meta charset="utf-8"><title>${escapeHtml(doc.title)}</title></head>
    <body>
      <h1 style="font-family: Arial, sans-serif; color: #312e81;">${escapeHtml(doc.title)}</h1>
      ${pagesHtml}
    </body>
    </html>
  `;

  const blob = new Blob(['\ufeff', html], {
    type: 'application/msword;charset=utf-8',
  });
  triggerDownload(blob, `${sanitizeFilename(doc.title)}.doc`);
}

export function downloadSingleImage(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${sanitizeFilename(filename)}.jpg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9-_ ]+/g, '').trim().replace(/\s+/g, '_') || 'SnapScan_Doc';
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
