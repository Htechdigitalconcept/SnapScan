# SnapScan AI — $0 AI Document Scanner & Image-to-Text (OCR) PWA

SnapScan AI is a **100% free, offline-capable Progressive Web App (PWA)** that works across **Android, iOS, Windows, macOS, and Linux** with **$0.00 monthly server or API costs**.

## Key Features Included
1. **AI Document Edge Detection & 4-Point Perspective Warp**
   - Automatically finds the 4 corners of angled/tilted paper documents against desk backgrounds.
   - Interactive draggable 4-corner perspective cropper powered by a custom 3x3 homography matrix solver (`src/utils/imageProcessor.ts`).
2. **CamScanner-Grade Shadow Removal & Document Filters**
   - **Magic Color**: Uses integral-image local illumination estimation to erase phone/desk shadows while preserving colored stamps and signatures.
   - **Sharp B&W**: Adaptive Bradley-Roth binarization for crisp thermal receipts and contracts.
   - **Soft Doc / Photo Gray / Original** + fine-grained Brightness, Contrast & 90° Rotation controls.
3. **100% Free On-Device AI OCR (Image-to-Text)**
   - Powered by **Tesseract.js WebAssembly** (`src/utils/ocrEngine.ts`) — zero API keys, zero cloud usage limits, complete data privacy.
   - Supports **10+ languages** (English, French, Spanish, German, Portuguese, Italian, Arabic, Hindi, Chinese, Japanese).
   - **Smart Entity Detection**: Automatically detects and surfaces clickable Emails, Phone Numbers, URLs, Dates, and Currency Amounts.
   - **Local AI Post-Processing**: 1-click broken-line paragraph cleaner, TF-IDF extractive bullet summarizer, and Text-to-Speech reader.
4. **Multi-Page Document Library & Searchable Exports**
   - Combine multiple camera snaps or uploaded images into a single document.
   - Export to **Searchable Multi-Page PDF** (`jsPDF`), **Word (.doc)**, **Markdown (.md)**, **Plain Text (.txt)**, or **HD JPG**.
   - Local **IndexedDB** storage (`idb-keyval`) with instant full-text search across both document titles and OCR text inside pages.

---

## Run Locally
```bash
cd snapscan-ai
npm install
npm run dev
```

## Deploy Globally for $0.00 Forever (HTTPS + Mobile Installable)
Because all computer vision and AI OCR run inside the user's browser via WebAssembly & HTML5 Canvas, you never pay for backend GPUs or OCR APIs:

1. **Cloudflare Pages (Recommended — Unlimited Free Bandwidth)**
   - Push this folder to a free GitHub repo.
   - Go to [Cloudflare Pages](https://pages.cloudflare.com) → Connect GitHub repo.
   - Build command: `npm run build` | Output directory: `dist`.
2. **Vercel or Netlify ($0 Hobby Tier)**
   - Run `npx vercel` or drag-and-drop the `dist/` folder onto [Netlify Drop](https://app.netlify.com/drop).
3. **Install as a Native-Feel Mobile App**
   - Open your deployed HTTPS URL in **Chrome on Android** or **Safari on iOS** and tap **"Add to Home Screen"** (or click **Install App** in the header).
