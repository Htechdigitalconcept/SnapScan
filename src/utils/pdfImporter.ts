import * as pdfjsLib from 'pdfjs-dist';

// Point PDF.js worker to our guaranteed same-origin /public/tesseract/pdf.worker.min.mjs
const base = import.meta.env.BASE_URL || './';
const resolvedWorkerUrl = new URL(
  'tesseract/pdf.worker.min.mjs',
  new URL(base, window.location.href)
).href;
pdfjsLib.GlobalWorkerOptions.workerSrc = resolvedWorkerUrl;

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
  const data = new Uint8Array(arrayBuffer);

  const loadingTask = pdfjsLib.getDocument({
    data,
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const totalPages = Math.min(pdf.numPages, maxPages);
  const results: ImportedPdfPage[] = [];

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    onProgress?.(pageNum, totalPages);
    const page = await pdf.getPage(pageNum);

    // Render at ~2.0x scale (capped safely at 2200px so mobile browsers never run out of canvas RAM)
    const rawViewport = page.getViewport({ scale: 1.0 });
    const targetScale = Math.min(
      2.0,
      2000 / Math.max(rawViewport.width || 1, rawViewport.height || 1)
    );
    const viewport = page.getViewport({ scale: Math.max(1.2, targetScale) });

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

    // Extract embedded digital text preserving line breaks by Y-coordinate!
    let embeddedText = '';
    try {
      const textContent = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';
      let lastY: number | null = null;

      for (const item of textContent.items) {
        if (!('str' in item)) continue;
        const str = item.str;
        const transform = 'transform' in item ? (item.transform as number[]) : null;
        const y = transform ? Math.round(transform[5]) : null;

        if (lastY !== null && y !== null && Math.abs(y - lastY) > 5) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = str;
        } else {
          currentLine += (currentLine && !currentLine.endsWith(' ') && str ? ' ' : '') + str;
        }
        if (y !== null) lastY = y;
      }
      if (currentLine.trim()) lines.push(currentLine.trim());

      embeddedText = lines.join('\n').trim();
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
