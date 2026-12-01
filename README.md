# SnapScan AI — Powered by Htech Digital Concept

**SnapScan AI** is an all-in-one commercial-grade **AI Document Scanner, PDF-to-Text OCR Suite, QR/Barcode Reader, and Digital E-Signature Progressive Web App (PWA)** engineered by **Htech Digital Concept**.

## Features
- **Htech Digital Concept Commercial Branding + Light & Dark Mode Toggle**
- **AI Auto-Edge Detection & 4-Point Perspective Warp** (`src/utils/imageProcessor.ts`)
- **Shadow-Removal Filters**: Magic Color, Sharp B&W (Bradley-Roth adaptive thresholding), Soft Doc, Photo Gray, Brightness/Contrast, and 90° Rotation
- **PDF-to-Text & PDF E-Signing Import** (`src/utils/pdfImporter.ts` powered by Mozilla `pdfjs-dist`): Upload multi-page PDFs to extract embedded or OCR text, apply filters, or sign contracts
- **Digital E-Signature Studio** (`src/components/SignatureModal.tsx`): Draw signatures in Midnight Black, Legal Royal Blue, or Stamp Crimson ink, drag & resize onto any scanned page or PDF, and export signed PDFs
- **Live QR Code & Barcode Scanner** (`src/components/QRScannerModal.tsx`): Real-time camera & image barcode/QR reader (`BarcodeDetector` + `jsQR` + `html5-qrcode`)
- **On-Device AI Image-to-Text OCR** (`src/utils/ocrEngine.ts` powered by `tesseract.js` WebAssembly): 10+ languages, smart Email/Phone/URL/Date/Amount chips, paragraph line cleaner, extractive AI bullet summarizer, and Text-to-Speech
- **Multi-Format Exports**: Searchable Multi-Page PDF, Word (`.doc`), Plain Text (`.txt`), Markdown (`.md`), and HD `.jpg`

## Development
```bash
npm install
npm run dev
```

## Production Build
```bash
npm run build
```
