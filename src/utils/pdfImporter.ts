import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ImportedPdfPage {
  imageDataUrl: string;
  embeddedText: string;
  pageNumber: number;
}

/**
 * Converts an uploaded PDF file into crisp high-DPI page images (ready for filters, signatures, or OCR)
 * AND extracts any embedded selectable text immediately if the PDF already has a text layer!
 */
export async function importPdfFileToPages(
  file: File,
  onProgress?: (current: number, total: number) => void,
  maxPages = 25
): Promise<ImportedPdfPage[]> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const totalPages = Math.min(pdf.numPages, maxPages);
  const results: ImportedPdfPage[] = [];

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    onProgress?.(pageNum, totalPages);
    const page = await pdf.getPage(pageNum);

    // Render at ~2.0x scale for sharp OCR & document clarity
    const viewport = page.getViewport({ scale: 2.0 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);

    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    // Also inspect embedded text items (instant 0ms extraction when available, fallback to AI OCR when scanned)
    let embeddedText = '';
    try {
      const textContent = await page.getTextContent();
      const strings = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .filter(Boolean);
      embeddedText = strings.join(' ').replace(/\s+/g, ' ').trim();
    } catch {
      embeddedText = '';
    }

    results.push({
      imageDataUrl: canvas.toDataURL('image/jpeg', 0.92),
      embeddedText,
      pageNumber: pageNum,
    });
  }

  return results;
}
