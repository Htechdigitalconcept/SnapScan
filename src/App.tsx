import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  FileText,
  Sparkles,
  Crop,
  RotateCw,
  Download,
  Trash2,
  Plus,
  Search,
  ArrowLeft,
  Sliders,
  CheckCircle2,
  ShieldCheck,
  WifiOff,
  FileSpreadsheet,
  FileDown,
  Smartphone,
  Layers,
  Eye,
} from 'lucide-react';
import type { FilterMode, Point, ScanDocument, ScanPage } from './types';
import {
  autoDetectDocumentCorners,
  processScanImage,
} from './utils/imageProcessor';
import {
  downloadSingleImage,
  exportDocumentToMarkdown,
  exportDocumentToPDF,
  exportDocumentToTXT,
  exportDocumentToWord,
} from './utils/exportUtils';
import {
  generateDemoInvoicePhoto,
  generateDemoReceiptPhoto,
  generateDemoResearchNotePhoto,
} from './utils/demoSamples';
import { loadSavedDocuments, saveAllDocuments } from './utils/storage';
import { CameraModal } from './components/CameraModal';
import { PerspectiveCropper } from './components/PerspectiveCropper';
import { OCRPanel } from './components/OCRPanel';
import { runLocalOCR } from './utils/ocrEngine';

const FILTER_OPTIONS: { id: FilterMode; label: string; desc: string }[] = [
  { id: 'magic', label: 'Magic Color', desc: 'Removes shadows & whitens paper' },
  { id: 'bw', label: 'Sharp B&W', desc: 'High-contrast ink threshold' },
  { id: 'crisp', label: 'Soft Doc', desc: 'Clean grayscale ideal for OCR' },
  { id: 'grayscale', label: 'Photo Gray', desc: 'Natural monochrome tones' },
  { id: 'original', label: 'Original', desc: 'Unfiltered cropped photo' },
];

export function App() {
  const [documents, setDocuments] = useState<ScanDocument[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [activePageIndex, setActivePageIndex] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [showCamera, setShowCamera] = useState(false);
  const [showCropper, setShowCropper] = useState(false);
  const [isProcessingImg, setIsProcessingImg] = useState(false);
  const [showOriginalHold, setShowOriginalHold] = useState(false);
  const [mobileTab, setMobileTab] = useState<'scan' | 'ocr'>('scan');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [batchOcrRunning, setBatchOcrRunning] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState<Event | null>(null);
  const [showDeployGuide, setShowDeployGuide] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const addPageInputRef = useRef<HTMLInputElement | null>(null);

  // Load saved scans from IndexedDB on mount
  useEffect(() => {
    loadSavedDocuments().then((saved) => {
      setDocuments(saved);
      setIsLoaded(true);
    });
  }, []);

  // Persist whenever documents change
  useEffect(() => {
    if (isLoaded) {
      saveAllDocuments(documents);
    }
  }, [documents, isLoaded]);

  // Listen for PWA install prompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const activeDoc = documents.find((d) => d.id === activeDocId) || null;
  const activePage: ScanPage | null =
    activeDoc && activeDoc.pages[activePageIndex]
      ? activeDoc.pages[activePageIndex]
      : activeDoc?.pages[0] || null;

  /**
   * Creates a processed ScanPage from a raw dataURL (auto-detects corners + applies Magic Color filter)
   */
  const buildScanPageFromDataUrl = async (
    rawDataUrl: string,
    defaultFilter: FilterMode = 'magic'
  ): Promise<ScanPage> => {
    const corners = await autoDetectDocumentCorners(rawDataUrl);
    const processedDataUrl = await processScanImage(rawDataUrl, {
      corners,
      filter: defaultFilter,
      rotation: 0,
      brightness: 0,
      contrast: 0,
    });

    return {
      id: `page_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      originalDataUrl: rawDataUrl,
      processedDataUrl,
      corners,
      filter: defaultFilter,
      rotation: 0,
      brightness: 0,
      contrast: 0,
      ocrText: '',
      ocrLang: 'eng',
      entities: [],
      createdAt: Date.now(),
    };
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const handleNewFilesSelected = async (
    files: FileList,
    appendToDocId?: string | null
  ) => {
    if (!files.length) return;
    setIsProcessingImg(true);

    try {
      const newPages: ScanPage[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.type.startsWith('image/')) continue;
        const rawUrl = await readFileAsDataUrl(file);
        const page = await buildScanPageFromDataUrl(rawUrl, 'magic');
        newPages.push(page);
      }

      if (!newPages.length) return;

      if (appendToDocId) {
        setDocuments((prev) =>
          prev.map((d) => {
            if (d.id !== appendToDocId) return d;
            const updatedPages = [...d.pages, ...newPages];
            setActivePageIndex(updatedPages.length - 1);
            return {
              ...d,
              pages: updatedPages,
              updatedAt: Date.now(),
            };
          })
        );
      } else {
        const firstFileName = files[0].name.replace(/\.[^/.]+$/, '');
        const newDoc: ScanDocument = {
          id: `doc_${Date.now()}`,
          title:
            firstFileName && firstFileName.length > 2
              ? firstFileName
              : `Scan ${new Date().toLocaleDateString()}`,
          pages: newPages,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          tags: ['Document'],
        };
        setDocuments((prev) => [newDoc, ...prev]);
        setActiveDocId(newDoc.id);
        setActivePageIndex(0);
      }
    } finally {
      setIsProcessingImg(false);
    }
  };

  const handleCameraCapture = async (dataUrl: string) => {
    setShowCamera(false);
    setIsProcessingImg(true);
    try {
      const page = await buildScanPageFromDataUrl(dataUrl, 'magic');
      if (activeDocId) {
        setDocuments((prev) =>
          prev.map((d) => {
            if (d.id !== activeDocId) return d;
            const nextPages = [...d.pages, page];
            setActivePageIndex(nextPages.length - 1);
            return { ...d, pages: nextPages, updatedAt: Date.now() };
          })
        );
      } else {
        const newDoc: ScanDocument = {
          id: `doc_${Date.now()}`,
          title: `Camera Scan ${new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}`,
          pages: [page],
          createdAt: Date.now(),
          updatedAt: Date.now(),
          tags: ['Camera'],
        };
        setDocuments((prev) => [newDoc, ...prev]);
        setActiveDocId(newDoc.id);
        setActivePageIndex(0);
      }
    } finally {
      setIsProcessingImg(false);
    }
  };

  const handleLoadDemoSample = async (
    kind: 'invoice' | 'note' | 'receipt'
  ) => {
    setIsProcessingImg(true);
    try {
      let rawUrl = '';
      let title = '';
      let filter: FilterMode = 'magic';

      if (kind === 'invoice') {
        rawUrl = generateDemoInvoicePhoto();
        title = 'Apex Cloud Studio — Invoice #084';
        filter = 'magic';
      } else if (kind === 'note') {
        rawUrl = generateDemoResearchNotePhoto();
        title = 'Executive Brief — Edge AI 2026';
        filter = 'crisp';
      } else {
        rawUrl = generateDemoReceiptPhoto();
        title = 'Fresh Mart Grocery Receipt';
        filter = 'bw';
      }

      const page = await buildScanPageFromDataUrl(rawUrl, filter);
      // Automatically run OCR on the demo so user sees both Document Scan + Image-to-Text in action!
      const newDoc: ScanDocument = {
        id: `doc_${Date.now()}`,
        title,
        pages: [page],
        createdAt: Date.now(),
        updatedAt: Date.now(),
        tags: ['Demo Sample'],
      };

      setDocuments((prev) => [newDoc, ...prev]);
      setActiveDocId(newDoc.id);
      setActivePageIndex(0);

      // Kick off instant background OCR so text is ready right away
      runLocalOCR(page.processedDataUrl, 'eng')
        .then((ocr) => {
          setDocuments((prev) =>
            prev.map((d) => {
              if (d.id !== newDoc.id) return d;
              return {
                ...d,
                pages: d.pages.map((p) =>
                  p.id === page.id
                    ? {
                        ...p,
                        ocrText: ocr.text,
                        ocrConfidence: ocr.confidence,
                        entities: ocr.entities,
                      }
                    : p
                ),
              };
            })
          );
        })
        .catch(() => {
          // User can trigger OCR manually from panel if offline before first cache
        });
    } finally {
      setIsProcessingImg(false);
    }
  };

  const updateActivePage = (updates: Partial<ScanPage>) => {
    if (!activeDoc || !activePage) return;
    setDocuments((prev) =>
      prev.map((doc) => {
        if (doc.id !== activeDoc.id) return doc;
        const updatedPages = doc.pages.map((p, idx) =>
          idx === activePageIndex ? { ...p, ...updates } : p
        );
        return { ...doc, pages: updatedPages, updatedAt: Date.now() };
      })
    );
  };

  const reprocessActivePageVisuals = async (
    overrides: Partial<
      Pick<ScanPage, 'corners' | 'filter' | 'rotation' | 'brightness' | 'contrast'>
    >
  ) => {
    if (!activePage) return;
    setIsProcessingImg(true);
    try {
      const merged = {
        corners: overrides.corners ?? activePage.corners,
        filter: overrides.filter ?? activePage.filter,
        rotation: overrides.rotation ?? activePage.rotation,
        brightness: overrides.brightness ?? activePage.brightness,
        contrast: overrides.contrast ?? activePage.contrast,
      };

      const processedDataUrl = await processScanImage(
        activePage.originalDataUrl,
        merged
      );
      updateActivePage({
        ...merged,
        processedDataUrl,
      });
    } finally {
      setIsProcessingImg(false);
    }
  };

  const handleBatchExtractAllPages = async () => {
    if (!activeDoc || batchOcrRunning) return;
    setBatchOcrRunning(true);
    try {
      for (let i = 0; i < activeDoc.pages.length; i++) {
        const pg = activeDoc.pages[i];
        const res = await runLocalOCR(
          pg.processedDataUrl || pg.originalDataUrl,
          pg.ocrLang || 'eng'
        );
        setDocuments((prev) =>
          prev.map((d) => {
            if (d.id !== activeDoc.id) return d;
            return {
              ...d,
              pages: d.pages.map((p) =>
                p.id === pg.id
                  ? {
                      ...p,
                      ocrText: res.text,
                      ocrConfidence: res.confidence,
                      entities: res.entities,
                    }
                  : p
              ),
              updatedAt: Date.now(),
            };
          })
        );
      }
      setMobileTab('ocr');
    } finally {
      setBatchOcrRunning(false);
    }
  };

  const handleDeleteDocument = (docId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
    if (activeDocId === docId) {
      setActiveDocId(null);
      setActivePageIndex(0);
    }
  };

  const handleDeleteCurrentPage = () => {
    if (!activeDoc || !activePage) return;
    if (activeDoc.pages.length <= 1) {
      handleDeleteDocument(activeDoc.id);
      return;
    }
    const nextIdx = Math.max(0, activePageIndex - 1);
    setDocuments((prev) =>
      prev.map((d) => {
        if (d.id !== activeDoc.id) return d;
        return {
          ...d,
          pages: d.pages.filter((_, idx) => idx !== activePageIndex),
          updatedAt: Date.now(),
        };
      })
    );
    setActivePageIndex(nextIdx);
  };

  // Search across document titles AND extracted OCR text!
  const filteredDocs = documents.filter((d) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    if (d.title.toLowerCase().includes(q)) return true;
    return d.pages.some((p) => p.ocrText.toLowerCase().includes(q));
  });

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      {/* Global Top Navbar */}
      <header className="sticky top-0 z-30 bg-slate-950/85 backdrop-blur-xl border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {activeDoc ? (
              <button
                onClick={() => {
                  setActiveDocId(null);
                  setExportMenuOpen(false);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-sm font-medium text-slate-200 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Library</span>
              </button>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-500/25">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
            )}

            {activeDoc ? (
              <input
                type="text"
                value={activeDoc.title}
                onChange={(e) => {
                  const val = e.target.value;
                  setDocuments((prev) =>
                    prev.map((d) =>
                      d.id === activeDoc.id
                        ? { ...d, title: val, updatedAt: Date.now() }
                        : d
                    )
                  );
                }}
                className="bg-transparent border-b border-transparent hover:border-slate-700 focus:border-indigo-500 focus:outline-none text-sm sm:text-base font-semibold text-white px-1 py-0.5 max-w-[180px] sm:max-w-xs md:max-w-md"
              />
            ) : (
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-base sm:text-lg tracking-tight text-white">
                    SnapScan AI
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    $0 Offline AI
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 hidden sm:block">
                  Document Scanner • Perspective Warp • Image-to-Text OCR
                </p>
              </div>
            )}
          </div>

          {/* Right Header Actions */}
          <div className="flex items-center gap-2">
            {!activeDoc && (
              <button
                onClick={() => setShowDeployGuide((v) => !v)}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 transition cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5 text-cyan-400" />
                $0 Hosting & Mobile Guide
              </button>
            )}

            {installPromptEvent && !activeDoc && (
              <button
                onClick={async () => {
                  const promptEvt = installPromptEvent as unknown as {
                    prompt: () => Promise<void>;
                  };
                  await promptEvt.prompt();
                  setInstallPromptEvent(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 text-xs font-semibold hover:bg-indigo-600/30 transition cursor-pointer"
              >
                Install App
              </button>
            )}

            {activeDoc ? (
              <div className="relative">
                <button
                  onClick={() => setExportMenuOpen((o) => !o)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold shadow-lg shadow-indigo-600/25 transition cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Export
                </button>

                {exportMenuOpen && (
                  <div
                    onMouseLeave={() => setExportMenuOpen(false)}
                    className="absolute right-0 mt-2 w-64 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-2 z-50 space-y-1"
                  >
                    <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Export {activeDoc.pages.length} Page(s) — $0 Free
                    </div>
                    <button
                      onClick={() => {
                        exportDocumentToPDF(activeDoc, {
                          includeSearchableText: true,
                        });
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-800 text-left text-xs sm:text-sm text-slate-100 transition cursor-pointer"
                    >
                      <FileDown className="w-4 h-4 text-rose-400 shrink-0" />
                      <div>
                        <div className="font-semibold">Searchable PDF (.pdf)</div>
                        <div className="text-[11px] text-slate-400">
                          Multi-page A4 + OCR text layer
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        if (activePage) {
                          downloadSingleImage(
                            activePage.processedDataUrl,
                            `${activeDoc.title}_page${activePageIndex + 1}`
                          );
                        }
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-800 text-left text-xs sm:text-sm text-slate-100 transition cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-cyan-400 shrink-0" />
                      <div>
                        <div className="font-semibold">HD Scanned Image (.jpg)</div>
                        <div className="text-[11px] text-slate-400">
                          Save enhanced current page
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        exportDocumentToWord(activeDoc);
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-800 text-left text-xs sm:text-sm text-slate-100 transition cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-blue-400 shrink-0" />
                      <div>
                        <div className="font-semibold">Word Document (.doc)</div>
                        <div className="text-[11px] text-slate-400">
                          Editable text for MS Word / Docs
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        exportDocumentToTXT(activeDoc);
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-800 text-left text-xs sm:text-sm text-slate-100 transition cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div>
                        <div className="font-semibold">Plain Text (.txt)</div>
                        <div className="text-[11px] text-slate-400">
                          All extracted OCR text
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        exportDocumentToMarkdown(activeDoc);
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-800 text-left text-xs sm:text-sm text-slate-100 transition cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                      <div>
                        <div className="font-semibold">Markdown + Entities (.md)</div>
                        <div className="text-[11px] text-slate-400">
                          Great for Notion / Obsidian
                        </div>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs sm:text-sm font-medium text-slate-100 transition cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-cyan-400" />
                  <span>Upload</span>
                </button>
                <button
                  onClick={() => setShowCamera(true)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Scan Now</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* $0 Hosting & Mobile PWA Info Drawer */}
      {showDeployGuide && !activeDoc && (
        <div className="bg-indigo-950/40 border-b border-indigo-500/30">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-indigo-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                How this runs at $0.00 Forever (Zero API Keys, Zero Server Bills)
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed max-w-4xl">
                <strong>1. On-Device AI OCR:</strong> Powered by WebAssembly (Tesseract.js) + custom Canvas Homography & Bradley-Roth adaptive thresholding — every scan runs on the user&apos;s own phone/laptop CPU.{' '}
                <strong>2. Free Global Hosting:</strong> Deploy the <code className="px-1.5 py-0.5 rounded bg-slate-900 text-cyan-300">dist/</code> build folder to <strong>Cloudflare Pages, Vercel, Netlify, or GitHub Pages</strong> for $0/month with automatic HTTPS.{' '}
                <strong>3. Mobile Install:</strong> Open on Android Chrome or iOS Safari and tap <em>&quot;Add to Home Screen&quot;</em> for a full-screen offline mobile scanner app!
              </p>
            </div>
            <button
              onClick={() => setShowDeployGuide(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs text-slate-300 shrink-0 cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Global Processing Banner */}
      {isProcessingImg && (
        <div className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl px-6 py-5 shadow-2xl flex items-center gap-4">
            <div className="w-8 h-8 rounded-full border-3 border-indigo-500 border-t-transparent animate-spin" />
            <div>
              <div className="text-sm font-semibold text-white">
                AI Enhancing Document...
              </div>
              <div className="text-xs text-slate-400">
                Detecting edges, straightening perspective & removing shadows
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT: Either Home Library OR Active Document Studio */}
      {!activeDoc ? (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
          {/* Hero Action Cards */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950/90 via-slate-900 to-slate-900 border border-indigo-500/30 p-6 sm:p-8 flex flex-col justify-between">
              <div className="space-y-3 max-w-xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-xs font-medium text-indigo-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                  100% Private On-Device Processing • Works Offline
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight leading-tight">
                  Scan Documents, Remove Shadows & Extract Text Instantly.
                </h1>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Point your phone or webcam at receipts, contracts, notes, ID cards, or books — or drop any image. SnapScan AI automatically straightens perspective, whitens paper, and extracts editable text & PDFs for free.
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  onClick={() => setShowCamera(true)}
                  className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm shadow-xl shadow-indigo-600/30 transition cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  Open Camera Scanner
                </button>

                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-sm transition cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-cyan-400" />
                  Upload Images / Photos
                </button>
              </div>

              {/* Feature Pills */}
              <div className="mt-6 pt-5 border-t border-white/10 grid grid-cols-3 gap-3 text-xs text-slate-300">
                <div className="flex items-center gap-1.5">
                  <Crop className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>4-Corner Auto Warp</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span>10+ Language OCR</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <WifiOff className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Zero Cloud Fees</span>
                </div>
              </div>
            </div>

            {/* Instant 1-Click Demo Samples Card */}
            <div className="lg:col-span-5 rounded-3xl bg-slate-900/80 border border-slate-800 p-6 flex flex-col justify-between space-y-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-cyan-400 mb-1">
                  Try It Right Now (1-Click Test)
                </div>
                <h2 className="text-lg font-bold text-white">
                  Don&apos;t have a document handy?
                </h2>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Load a realistic angled desk photo below to watch AI edge-crop, shadow whitening, and live OCR text extraction in seconds:
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  onClick={() => handleLoadDemoSample('invoice')}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-950/70 hover:bg-indigo-950/40 border border-slate-800 hover:border-indigo-500/40 transition group cursor-pointer text-left"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-100 group-hover:text-indigo-300">
                      Tilted Business Invoice + Stamp
                    </div>
                    <div className="text-xs text-slate-400">
                      Tests Magic Color filter + Email/Phone/Total extraction
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-300 text-xs font-semibold">
                    Try →
                  </span>
                </button>

                <button
                  onClick={() => handleLoadDemoSample('receipt')}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-950/70 hover:bg-indigo-950/40 border border-slate-800 hover:border-indigo-500/40 transition group cursor-pointer text-left"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-100 group-hover:text-indigo-300">
                      Grocery Thermal Receipt
                    </div>
                    <div className="text-xs text-slate-400">
                      Tests Sharp B&W binarization + price item OCR
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-xs font-semibold">
                    Try →
                  </span>
                </button>

                <button
                  onClick={() => handleLoadDemoSample('note')}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-950/70 hover:bg-indigo-950/40 border border-slate-800 hover:border-indigo-500/40 transition group cursor-pointer text-left"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-100 group-hover:text-indigo-300">
                      Printed Research Brief
                    </div>
                    <div className="text-xs text-slate-400">
                      Tests paragraph OCR + AI bullet summarization
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-300 text-xs font-semibold">
                    Try →
                  </span>
                </button>
              </div>
            </div>
          </section>

          {/* Saved Scans Library & Full-Text OCR Search */}
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Layers className="w-5 h-5 text-indigo-400" />
                  Your Scanned Documents ({documents.length})
                </h2>
                <p className="text-xs text-slate-400">
                  Stored locally in your browser&apos;s IndexedDB — search by title or any word inside your scans
                </p>
              </div>

              {documents.length > 0 && (
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search titles or OCR text inside scans..."
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}
            </div>

            {documents.length === 0 ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.length) {
                    handleNewFilesSelected(e.dataTransfer.files);
                  }
                }}
                className="rounded-3xl border-2 border-dashed border-slate-800 bg-slate-900/30 p-10 text-center space-y-3"
              >
                <div className="w-12 h-12 rounded-2xl bg-slate-800/80 flex items-center justify-center mx-auto">
                  <FileText className="w-6 h-6 text-slate-400" />
                </div>
                <div className="text-sm font-semibold text-slate-200">
                  No documents scanned yet
                </div>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Drag and drop images anywhere here, click <strong>Scan Now</strong> to use your camera, or pick one of the 1-click demo documents above.
                </p>
              </div>
            ) : filteredDocs.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
                No scans matched &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredDocs.map((doc) => {
                  const cover =
                    doc.pages[0]?.processedDataUrl ||
                    doc.pages[0]?.originalDataUrl;
                  const totalWords = doc.pages.reduce(
                    (acc, p) =>
                      acc +
                      (p.ocrText.trim()
                        ? p.ocrText.trim().split(/\s+/).length
                        : 0),
                    0
                  );

                  return (
                    <div
                      key={doc.id}
                      onClick={() => {
                        setActiveDocId(doc.id);
                        setActivePageIndex(0);
                      }}
                      className="group rounded-2xl bg-slate-900/70 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/50 overflow-hidden flex flex-col cursor-pointer transition shadow-sm hover:shadow-xl hover:shadow-indigo-950/30"
                    >
                      <div className="relative h-48 bg-slate-950 flex items-center justify-center p-3 overflow-hidden">
                        {cover && (
                          <img
                            src={cover}
                            alt={doc.title}
                            className="max-h-full max-w-full object-contain rounded shadow-md group-hover:scale-105 transition duration-300"
                          />
                        )}
                        <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-slate-950/80 backdrop-blur-sm border border-white/10 text-[11px] font-medium text-slate-200">
                          {doc.pages.length}{' '}
                          {doc.pages.length === 1 ? 'Page' : 'Pages'}
                        </div>
                        <button
                          onClick={(e) => handleDeleteDocument(doc.id, e)}
                          title="Delete document"
                          className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-slate-950/80 hover:bg-rose-600 text-slate-300 hover:text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="p-4 flex-1 flex flex-col justify-between space-y-2">
                        <div>
                          <h3 className="font-semibold text-sm text-slate-100 line-clamp-1 group-hover:text-indigo-300 transition">
                            {doc.title}
                          </h3>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {new Date(doc.updatedAt).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>

                        {doc.pages[0]?.ocrText ? (
                          <p className="text-xs text-slate-400 line-clamp-2 bg-slate-950/60 rounded-lg p-2 border border-slate-800/80">
                            {doc.pages[0].ocrText}
                          </p>
                        ) : (
                          <div className="text-[11px] text-slate-500 italic">
                            Open to run AI OCR text extraction
                          </div>
                        )}

                        <div className="pt-1 flex items-center justify-between text-[11px] text-slate-400">
                          <span className="text-indigo-400 font-medium">
                            {totalWords > 0
                              ? `${totalWords} words extracted`
                              : 'Scan ready'}
                          </span>
                          <span className="group-hover:translate-x-0.5 transition">
                            Open →
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      ) : (
        /* DOCUMENT STUDIO WORKSPACE (Split View: Document Scanner Left + AI Image-to-Text Right) */
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 flex flex-col gap-4">
          {/* Mobile View Switcher */}
          <div className="flex lg:hidden rounded-xl bg-slate-900 p-1 border border-slate-800">
            <button
              onClick={() => setMobileTab('scan')}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
                mobileTab === 'scan'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Document Scanner ({activeDoc.pages.length})
            </button>
            <button
              onClick={() => setMobileTab('ocr')}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
                mobileTab === 'ocr'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Image-to-Text (AI OCR)
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
            {/* LEFT COLUMN: Document Preview, Multi-Page Strip, Perspective Crop & Filters */}
            <div
              className={`lg:col-span-7 flex flex-col gap-4 ${
                mobileTab === 'ocr' ? 'hidden lg:flex' : 'flex'
              }`}
            >
              {/* Main Scanned Page Canvas Viewer */}
              <div className="relative rounded-2xl bg-slate-900/70 border border-slate-800 p-4 sm:p-6 flex items-center justify-center min-h-[380px] sm:min-h-[460px] overflow-hidden">
                {activePage && (
                  <img
                    src={
                      showOriginalHold
                        ? activePage.originalDataUrl
                        : activePage.processedDataUrl
                    }
                    alt="Scanned page"
                    className="max-h-[58vh] max-w-full object-contain rounded shadow-2xl transition"
                  />
                )}

                {/* Top Floating Pill Controls */}
                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-950/80 backdrop-blur-md border border-white/10 text-xs font-medium text-slate-200">
                    Page {activePageIndex + 1} of {activeDoc.pages.length}
                  </span>
                  {showOriginalHold && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-xs font-semibold text-amber-300">
                      Showing Raw Original
                    </span>
                  )}
                </div>

                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  <button
                    onPointerDown={() => setShowOriginalHold(true)}
                    onPointerUp={() => setShowOriginalHold(false)}
                    onPointerLeave={() => setShowOriginalHold(false)}
                    title="Hold to compare raw uncropped photo"
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-white/10 text-xs text-slate-200 select-none cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-cyan-400" />
                    Hold: Original
                  </button>

                  <button
                    onClick={handleDeleteCurrentPage}
                    title="Delete this page"
                    className="p-1.5 rounded-lg bg-slate-950/80 hover:bg-rose-600 border border-white/10 text-slate-300 hover:text-white transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scanner Enhancement Toolbar */}
              {activePage && (
                <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 space-y-4">
                  {/* Action Row: Crop, Rotate, Add Page */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => setShowCropper(true)}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 text-xs font-semibold transition cursor-pointer"
                      >
                        <Crop className="w-4 h-4 text-cyan-400" />
                        Perspective Crop
                      </button>

                      <button
                        onClick={() =>
                          reprocessActivePageVisuals({
                            rotation: (activePage.rotation + 90) % 360,
                          })
                        }
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
                      >
                        <RotateCw className="w-4 h-4" />
                        Rotate 90°
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setShowCamera(true)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 text-indigo-400" />
                        + Camera Page
                      </button>
                      <button
                        onClick={() => addPageInputRef.current?.click()}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-cyan-400" />
                        + Add Image
                      </button>
                    </div>
                  </div>

                  {/* Filter Presets */}
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                      Document Scan Filters
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {FILTER_OPTIONS.map((f) => {
                        const selected = activePage.filter === f.id;
                        return (
                          <button
                            key={f.id}
                            onClick={() =>
                              reprocessActivePageVisuals({ filter: f.id })
                            }
                            className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                              selected
                                ? 'bg-indigo-600/25 border-indigo-500 text-white shadow-sm'
                                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 text-slate-300'
                            }`}
                          >
                            <div className="text-xs font-semibold">{f.label}</div>
                            <div className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                              {f.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Fine-Tune Brightness & Contrast Sliders */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-400">
                        <span className="flex items-center gap-1">
                          <Sliders className="w-3 h-3" /> Brightness
                        </span>
                        <span>{activePage.brightness}</span>
                      </div>
                      <input
                        type="range"
                        min={-40}
                        max={40}
                        step={5}
                        value={activePage.brightness}
                        onChange={(e) =>
                          reprocessActivePageVisuals({
                            brightness: Number(e.target.value),
                          })
                        }
                        className="w-full accent-indigo-500 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-400">
                        <span className="flex items-center gap-1">
                          <Sliders className="w-3 h-3" /> Contrast
                        </span>
                        <span>{activePage.contrast}</span>
                      </div>
                      <input
                        type="range"
                        min={-40}
                        max={40}
                        step={5}
                        value={activePage.contrast}
                        onChange={(e) =>
                          reprocessActivePageVisuals({
                            contrast: Number(e.target.value),
                          })
                        }
                        className="w-full accent-cyan-500 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Multi-Page Thumbnails Strip */}
                  {activeDoc.pages.length > 1 && (
                    <div className="pt-2 border-t border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-300">
                          Pages ({activeDoc.pages.length})
                        </span>
                        <button
                          onClick={handleBatchExtractAllPages}
                          disabled={batchOcrRunning}
                          className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                        >
                          {batchOcrRunning
                            ? 'Extracting All Pages...'
                            : 'Run OCR on All Pages'}
                        </button>
                      </div>
                      <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                        {activeDoc.pages.map((pg, idx) => (
                          <button
                            key={pg.id}
                            onClick={() => setActivePageIndex(idx)}
                            className={`relative w-16 h-20 rounded-xl overflow-hidden border-2 shrink-0 transition cursor-pointer ${
                              idx === activePageIndex
                                ? 'border-indigo-500 ring-2 ring-indigo-500/40'
                                : 'border-slate-800 opacity-70 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={pg.processedDataUrl}
                              alt={`Page ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/75 text-[10px] text-white">
                              {idx + 1}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: AI Image-to-Text OCR Studio */}
            <div
              className={`lg:col-span-5 flex flex-col ${
                mobileTab === 'scan' ? 'hidden lg:flex' : 'flex'
              }`}
            >
              {activePage && (
                <OCRPanel
                  page={activePage}
                  onUpdatePage={(updates) => updateActivePage(updates)}
                />
              )}
            </div>
          </div>
        </main>
      )}

      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            handleNewFilesSelected(e.target.files, null);
            e.target.value = '';
          }
        }}
      />

      <input
        ref={addPageInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && activeDoc) {
            handleNewFilesSelected(e.target.files, activeDoc.id);
            e.target.value = '';
          }
        }}
      />

      {/* Camera Capture Modal */}
      {showCamera && (
        <CameraModal
          onCapture={handleCameraCapture}
          onClose={() => setShowCamera(false)}
          onPickFiles={(files) =>
            handleNewFilesSelected(files, activeDoc ? activeDoc.id : null)
          }
        />
      )}

      {/* Interactive 4-Point Perspective Cropper Modal */}
      {showCropper && activePage && (
        <PerspectiveCropper
          imageSrc={activePage.originalDataUrl}
          initialCorners={activePage.corners}
          onCancel={() => setShowCropper(false)}
          onApply={(newCorners: [Point, Point, Point, Point]) => {
            setShowCropper(false);
            reprocessActivePageVisuals({ corners: newCorners });
          }}
        />
      )}
    </div>
  );
}

export default App;
