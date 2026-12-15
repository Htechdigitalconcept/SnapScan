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
  ShieldCheck,
  FileSpreadsheet,
  FileDown,
  Layers,
  Eye,
  Sun,
  Settings,
  Moon,
  QrCode,
  PenTool,
  FileUp,
  Menu,
  X,
} from 'lucide-react';
import type {
  FilterMode,
  Point,
  ScanDocument,
  ScanPage,
  SignaturePlacement,
  ThemeMode,
} from './types';
import {
  autoDetectDocumentCorners,
  defaultCorners,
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
import { QRScannerModal } from './components/QRScannerModal';
import { SignatureModal } from './components/SignatureModal';
import { LandingPage } from './components/LandingPage';
import { PdfEditorModal } from './components/PdfEditorModal';
import {
  extractSmartEntities,
  getGeminiApiKey,
  runLocalOCR,
  setGeminiApiKey,
} from './utils/ocrEngine';
import { importPdfFileToPages } from './utils/pdfImporter';

const FILTER_OPTIONS: { id: FilterMode; label: string; desc: string }[] = [
  { id: 'magic', label: 'Magic Color', desc: 'Removes shadows & whitens paper' },
  { id: 'bw', label: 'Sharp B&W', desc: 'High-contrast ink threshold' },
  { id: 'crisp', label: 'Soft Doc', desc: 'Clean grayscale ideal for OCR' },
  { id: 'grayscale', label: 'Photo Gray', desc: 'Natural monochrome tones' },
  { id: 'original', label: 'Original', desc: 'Unfiltered cropped photo' },
];

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('htech_snapscan_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [documents, setDocuments] = useState<ScanDocument[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [activePageIndex, setActivePageIndex] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [showCamera, setShowCamera] = useState(false);
  const [showCropper, setShowCropper] = useState(false);
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [showSignatureModal, setShowSignatureModal] = useState(false);
  const [showAiSettings, setShowAiSettings] = useState(false);
  const [geminiKeyInput, setGeminiKeyInput] = useState(() => getGeminiApiKey());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showAboutPage, setShowAboutPage] = useState(false);
  const [showPdfEditor, setShowPdfEditor] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 80);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const [processingStatus, setProcessingStatus] = useState<string | null>(null);
  const [showOriginalHold, setShowOriginalHold] = useState(false);
  const [mobileTab, setMobileTab] = useState<'scan' | 'ocr'>('scan');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [batchOcrRunning, setBatchOcrRunning] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState<Event | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const pdfToWordInputRef = useRef<HTMLInputElement | null>(null);
  const addPageInputRef = useRef<HTMLInputElement | null>(null);

  // Sync Light/Dark mode class onto <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('htech_snapscan_theme', theme);
  }, [theme]);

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
    defaultFilter: FilterMode = 'magic',
    preExtractedText = ''
  ): Promise<ScanPage> => {
    const corners = preExtractedText
      ? defaultCorners(0)
      : await autoDetectDocumentCorners(rawDataUrl);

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
      ocrText: preExtractedText,
      ocrConfidence: preExtractedText ? 99 : undefined,
      ocrLang: 'eng',
      entities: preExtractedText ? extractSmartEntities(preExtractedText) : [],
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

  /**
   * Automatically runs AI OCR on any newly added pages that don't yet have extracted text,
   * updating each page live as soon as its text is ready!
   */
  const autoExtractTextForPages = (docId: string, pagesToScan: ScanPage[]) => {
    pagesToScan.forEach((pg) => {
      if (pg.ocrText && pg.ocrText.trim().length > 0) return;

      const markPage = (patch: Partial<ScanPage>) => {
        setDocuments((prev) =>
          prev.map((d) =>
            d.id !== docId
              ? d
              : {
                  ...d,
                  pages: d.pages.map((p) => (p.id === pg.id ? { ...p, ...patch } : p)),
                  updatedAt: Date.now(),
                }
          )
        );
      };

      markPage({
        isOcrRunning: true,
        ocrStatusText: 'Starting AI Image-to-Text scan...',
        ocrProgressPct: 10,
      });

      runLocalOCR(
        pg.originalDataUrl || pg.processedDataUrl,
        pg.ocrLang || 'eng',
        (info) => {
          markPage({
            isOcrRunning: true,
            ocrStatusText: info.status,
            ocrProgressPct: info.progress,
          });
        }
      )
        .then(async (ocr) => {
          let finalOcr = ocr;
          // If original photo was dim/low-contrast, also try the enhanced processed image and keep the higher-confidence result
          if (
            (finalOcr.confidence < 60 || finalOcr.text.trim().length < 10) &&
            pg.processedDataUrl &&
            pg.processedDataUrl !== pg.originalDataUrl
          ) {
            const enhancedOcr = await runLocalOCR(
              pg.processedDataUrl,
              pg.ocrLang || 'eng',
              (info) => {
                markPage({
                  isOcrRunning: true,
                  ocrStatusText: `Enhancing & re-scanning... (${info.progress}%)`,
                  ocrProgressPct: info.progress,
                });
              }
            );
            if (
              enhancedOcr.confidence > finalOcr.confidence &&
              enhancedOcr.text.trim().length >= finalOcr.text.trim().length
            ) {
              finalOcr = enhancedOcr;
            }
          }

          markPage({
            isOcrRunning: false,
            ocrStatusText: undefined,
            ocrProgressPct: 100,
            ocrText: finalOcr.text,
            ocrConfidence: finalOcr.confidence,
            entities: finalOcr.entities,
          });
        })
        .catch((err) => {
          console.warn('Auto OCR error:', err);
          markPage({
            isOcrRunning: false,
            ocrStatusText: undefined,
          });
        });
    });
  };

  /**
   * Handles both Images (JPG/PNG/WebP) AND multi-page PDFs seamlessly,
   * and immediately extracts text automatically!
   */
  const handleFilesSelected = async (
    files: FileList | File[],
    appendToDocId?: string | null
  ) => {
    const fileList = Array.from(files);
    if (!fileList.length) return;
    setProcessingStatus('Detecting edges & enhancing pages...');

    try {
      const newPages: ScanPage[] = [];

      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        if (!file) continue;
        const lowerName = (file.name || '').toLowerCase();
        const isPdf =
          file.type === 'application/pdf' || lowerName.endsWith('.pdf');
        const isImage =
          file.type.startsWith('image/') ||
          /\.(jpg|jpeg|png|webp|bmp|gif)$/i.test(lowerName);

        if (isPdf) {
          setProcessingStatus(`Importing PDF "${file.name}"...`);
          const pdfPages = await importPdfFileToPages(
            file,
            (curr, total) => {
              setProcessingStatus(`Rendering PDF page ${curr} of ${total}...`);
            },
            25
          );

          for (const pg of pdfPages) {
            const built = await buildScanPageFromDataUrl(
              pg.imageDataUrl,
              'original',
              pg.embeddedText
            );
            newPages.push(built);
          }
        } else if (isImage) {
          setProcessingStatus(`Enhancing image ${i + 1} of ${fileList.length}...`);
          const rawUrl = await readFileAsDataUrl(file);
          const page = await buildScanPageFromDataUrl(rawUrl, 'magic');
          newPages.push(page);
        }
      }

      if (!newPages.length) {
        alert('Unsupported file format. Please select an Image (JPG, PNG, WebP) or a PDF file.');
        return;
      }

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
        autoExtractTextForPages(appendToDocId, newPages);
      } else {
        const firstFileName = (fileList[0]?.name || '').replace(/\.[^/.]+$/, '');
        const newDocId = `doc_${Date.now()}`;
        const newDoc: ScanDocument = {
          id: newDocId,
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

        // Automatically extract text on all newly uploaded images or scanned PDFs!
        autoExtractTextForPages(newDocId, newPages);
      }
    } catch (err: unknown) {
      console.error('File import error:', err);
      alert(
        err instanceof Error
          ? `Could not import file: ${err.message}`
          : 'Could not process that file. Please try another image or PDF.'
      );
    } finally {
      setProcessingStatus(null);
    }
  };

  const handleCameraCapture = async (dataUrl: string) => {
    setShowCamera(false);
    setProcessingStatus('Straightening perspective & whitening paper...');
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
        autoExtractTextForPages(activeDocId, [page]);
      } else {
        const newDocId = `doc_${Date.now()}`;
        const newDoc: ScanDocument = {
          id: newDocId,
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
        autoExtractTextForPages(newDocId, [page]);
      }
    } finally {
      setProcessingStatus(null);
    }
  };

  const handleLoadDemoSample = async (
    kind: 'invoice' | 'note' | 'receipt'
  ) => {
    setProcessingStatus('Preparing sample document & running AI OCR...');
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
      const newDocId = `doc_${Date.now()}`;
      const newDoc: ScanDocument = {
        id: newDocId,
        title,
        pages: [page],
        createdAt: Date.now(),
        updatedAt: Date.now(),
        tags: ['Sample'],
      };

      setDocuments((prev) => [newDoc, ...prev]);
      setActiveDocId(newDoc.id);
      setActivePageIndex(0);

      autoExtractTextForPages(newDocId, [page]);
    } finally {
      setProcessingStatus(null);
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
      Pick<
        ScanPage,
        'corners' | 'filter' | 'rotation' | 'brightness' | 'contrast'
      >
    > & {
      signature?: SignaturePlacement | null;
    }
  ) => {
    if (!activePage) return;
    setProcessingStatus('Updating document scan...');
    try {
      const nextSig =
        overrides.signature === null
          ? undefined
          : overrides.signature !== undefined
          ? overrides.signature
          : activePage.signature;

      const merged = {
        corners: overrides.corners ?? activePage.corners,
        filter: overrides.filter ?? activePage.filter,
        rotation: overrides.rotation ?? activePage.rotation,
        brightness: overrides.brightness ?? activePage.brightness,
        contrast: overrides.contrast ?? activePage.contrast,
        signature: nextSig,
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
      setProcessingStatus(null);
    }
  };

  /**
   * Computes a clean unsigned base preview of the current page so SignatureModal
   * doesn't double-burn a previous signature while repositioning.
   */
  const [unsignedPreviewUrl, setUnsignedPreviewUrl] = useState<string>('');
  const openSignatureStudio = async () => {
    if (!activePage) return;
    setProcessingStatus('Opening E-Signature Studio...');
    try {
      const cleanUrl = await processScanImage(activePage.originalDataUrl, {
        corners: activePage.corners,
        filter: activePage.filter,
        rotation: activePage.rotation,
        brightness: activePage.brightness,
        contrast: activePage.contrast,
      });
      setUnsignedPreviewUrl(cleanUrl);
      setShowSignatureModal(true);
    } finally {
      setProcessingStatus(null);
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
    <div className="min-h-screen w-full overflow-x-hidden flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Sticky Scroll-Only Header (Logo + Install App) */}
      {isScrolled && !activeDoc && (
        <div className="fixed top-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800/80 shadow-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-cyan-500 flex items-center justify-center shadow-md shadow-indigo-500/20">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-sm sm:text-base tracking-tight text-slate-900 dark:text-white">
                SnapScan AI
              </span>
            </div>
            {installPromptEvent ? (
              <button
                onClick={async () => {
                  const promptEvt = installPromptEvent as unknown as {
                    prompt: () => Promise<void>;
                  };
                  await promptEvt.prompt();
                  setInstallPromptEvent(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 text-white text-xs font-semibold shadow-md shadow-indigo-600/25 cursor-pointer"
              >
                Install App
              </button>
            ) : (
              <button
                onClick={() => setShowCamera(true)}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 text-white text-xs font-semibold shadow-md shadow-indigo-600/25 cursor-pointer"
              >
                Scan Now
              </button>
            )}
          </div>
        </div>
      )}

      {/* Global Top Commercial Navbar */}
      <header className={`sticky top-0 z-30 bg-white/85 dark:bg-slate-950/85 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800/80 transition-opacity duration-200 ${isScrolled && !activeDoc ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {activeDoc ? (
              <button
                onClick={() => {
                  setActiveDocId(null);
                  setExportMenuOpen(false);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Workspace</span>
              </button>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-500/25">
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
                className="bg-transparent border-b border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-indigo-500 focus:outline-none text-sm sm:text-base font-semibold text-slate-900 dark:text-white px-1 py-0.5 max-w-[170px] sm:max-w-xs md:max-w-md"
              />
            ) : (
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white">
                    SnapScan AI
                  </span>
                  <span className="hidden sm:inline-block px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/25">
                    Htech Digital Concept
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">
                  AI Document Scanner • PDF & Image OCR • QR & E-Sign Suite
                </p>
              </div>
            )}
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2">
            {/* Theme Toggle (Light / Dark) - Desktop */}
            <button
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title={
                theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'
              }
              className="hidden sm:inline-flex p-2 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 transition cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-600" />
              )}
            </button>

            {/* AI Accuracy Settings - Desktop */}
            <button
              onClick={() => {
                setGeminiKeyInput(getGeminiApiKey());
                setShowAiSettings(true);
              }}
              title="AI OCR Accuracy Settings (Free Gemini Vision)"
              className="hidden sm:inline-flex p-2 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 transition cursor-pointer relative"
            >
              <Settings className="w-4 h-4" />
              {getGeminiApiKey() && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500" />
              )}
            </button>

            {/* User Guide / How It Works */}
            {!activeDoc && (
              <button
                onClick={() => setShowAboutPage(true)}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 transition cursor-pointer"
              >
                <span>User Guide</span>
              </button>
            )}

            {/* QR & Barcode Quick Button */}
            {!activeDoc && (
              <button
                onClick={() => setShowQrScanner(true)}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 transition cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-indigo-600 dark:text-cyan-400" />
                <span>QR / Barcode</span>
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
                    className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-2 z-50 space-y-1"
                  >
                    <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Export {activeDoc.pages.length} Page(s)
                    </div>
                    <button
                      onClick={() => {
                        exportDocumentToPDF(activeDoc, {
                          includeSearchableText: true,
                        });
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs sm:text-sm text-slate-900 dark:text-slate-100 transition cursor-pointer"
                    >
                      <FileDown className="w-4 h-4 text-rose-500 shrink-0" />
                      <div>
                        <div className="font-semibold">Searchable PDF (.pdf)</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Multi-page A4 + signed & OCR layer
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
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs sm:text-sm text-slate-900 dark:text-slate-100 transition cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-cyan-500 shrink-0" />
                      <div>
                        <div className="font-semibold">HD Scanned Image (.jpg)</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Save enhanced current page
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        exportDocumentToWord(activeDoc);
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs sm:text-sm text-slate-900 dark:text-slate-100 transition cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-blue-500 shrink-0" />
                      <div>
                        <div className="font-semibold">Word Document (.doc)</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Editable text for MS Word / Docs
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        exportDocumentToTXT(activeDoc);
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs sm:text-sm text-slate-900 dark:text-slate-100 transition cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-emerald-500 shrink-0" />
                      <div>
                        <div className="font-semibold">Plain Text (.txt)</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          All extracted OCR text
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        exportDocumentToMarkdown(activeDoc);
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs sm:text-sm text-slate-900 dark:text-slate-100 transition cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                      <div>
                        <div className="font-semibold">Markdown + Entities (.md)</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Structured notes & detected data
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
                  className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 transition cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-indigo-600 dark:text-cyan-400" />
                  <span>Import</span>
                </button>
                <button
                  onClick={() => setShowCamera(true)}
                  className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Scan Now</span>
                </button>
              </>
            )}

            {/* Mobile Hamburger Menu Button */}
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="sm:hidden p-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="sm:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-3 space-y-2">
            <button
              onClick={() => {
                fileInputRef.current?.click();
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              <Upload className="w-4 h-4 text-indigo-600 dark:text-cyan-400" />
              Import Image or PDF
            </button>
            <button
              onClick={() => {
                setShowAboutPage(true);
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              <FileText className="w-4 h-4 text-indigo-500" />
              User Guide & Features
            </button>
            <button
              onClick={() => {
                setShowQrScanner(true);
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              <QrCode className="w-4 h-4 text-emerald-500" />
              QR & Barcode Scanner
            </button>
            <button
              onClick={() => {
                setGeminiKeyInput(getGeminiApiKey());
                setShowAiSettings(true);
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              <span className="flex items-center gap-2.5">
                <Settings className="w-4 h-4 text-indigo-500" />
                99% AI OCR Settings
              </span>
              {getGeminiApiKey() && (
                <span className="text-[11px] font-semibold text-emerald-500">Active</span>
              )}
            </button>
            <button
              onClick={() => {
                setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  Switch to Light Mode
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-indigo-600" />
                  Switch to Dark Mode
                </>
              )}
            </button>
          </div>
        )}
      </header>

      {/* Global Processing Modal */}
      {processingStatus && (
        <div className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-6 py-5 shadow-2xl flex items-center gap-4 max-w-sm">
            <div className="w-8 h-8 rounded-full border-3 border-indigo-600 border-t-transparent animate-spin shrink-0" />
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {processingStatus}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                100% private on-device AI engine
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT: Either Home Dashboard OR Document Studio */}
      {!activeDoc ? (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
          {/* Hero Action Suite */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 dark:from-indigo-950/95 dark:via-slate-900 dark:to-slate-900 border border-indigo-500/30 p-6 sm:p-8 flex flex-col justify-between text-white shadow-xl shadow-indigo-950/10">
              <div className="space-y-3 max-w-xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 dark:bg-indigo-500/15 border border-white/20 dark:border-indigo-500/30 text-xs font-medium text-indigo-50 dark:text-indigo-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-cyan-300" />
                  100% Private On-Device AI • Works Offline
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-white">
                  Scan Documents, Import PDFs, Extract Text & Sign Instantly.
                </h1>
                <p className="text-sm text-indigo-100/90 dark:text-slate-300 leading-relaxed">
                  Transform angled paper photos and PDFs into crisp, searchable digital documents. Auto-crop edges, erase shadows, read QR/barcodes, apply digital signatures, and extract editable text in 10+ languages.
                </p>
              </div>

              {/* 4 Primary Tool Launchers */}
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <button
                  onClick={() => setShowCamera(true)}
                  className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-white text-indigo-950 hover:bg-indigo-50 dark:bg-indigo-600 dark:text-white dark:hover:bg-indigo-500 font-semibold text-xs sm:text-sm shadow-lg transition cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  Camera Scanner
                </button>

                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-white/15 hover:bg-white/25 dark:bg-slate-800 dark:hover:bg-slate-700 border border-white/20 dark:border-slate-700 text-white font-semibold text-xs sm:text-sm transition cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-cyan-300" />
                  Upload Images
                </button>

                <button
                  onClick={() => pdfInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-white/15 hover:bg-white/25 dark:bg-slate-800 dark:hover:bg-slate-700 border border-white/20 dark:border-slate-700 text-white font-semibold text-xs sm:text-sm transition cursor-pointer"
                >
                  <FileUp className="w-4 h-4 text-amber-300" />
                  PDF to Text / Sign
                </button>

                <button
                  onClick={() => pdfToWordInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-blue-500/25 hover:bg-blue-500/35 dark:bg-blue-600/25 dark:hover:bg-blue-600/35 border border-blue-300/30 text-white font-semibold text-xs sm:text-sm transition cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-blue-200" />
                  PDF → Word (.doc)
                </button>

                <button
                  onClick={() => setShowQrScanner(true)}
                  className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-white/15 hover:bg-white/25 dark:bg-slate-800 dark:hover:bg-slate-700 border border-white/20 dark:border-slate-700 text-white font-semibold text-xs sm:text-sm transition cursor-pointer"
                >
                  <QrCode className="w-4 h-4 text-emerald-300" />
                  QR & Barcode
                </button>
              </div>

              {/* Feature Highlights */}
              <div className="mt-6 pt-5 border-t border-white/15 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-indigo-100 dark:text-slate-300">
                <div className="flex items-center gap-1.5">
                  <Crop className="w-4 h-4 text-cyan-300 shrink-0" />
                  <span>4-Point Auto Warp</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>AI Image & PDF OCR</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <PenTool className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span>E-Sign Contracts</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-pink-300 shrink-0" />
                  <span>QR & Barcode Reader</span>
                </div>
              </div>
            </div>

            {/* Interactive Sample Documents Card */}
            <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between space-y-4 shadow-sm">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-cyan-400 mb-1">
                  Instant Interactive Demo
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Test AI Scanning & E-Signing in 1 Click
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Select a sample document below to test automatic perspective straightening, shadow whitening, E-Signature drawing, and live OCR text extraction:
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  onClick={() => handleLoadDemoSample('invoice')}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/40 transition group cursor-pointer text-left"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-300">
                      Business Invoice + Stamp
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Magic Color filter + E-Sign + Email/Phone/Total OCR
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-xs font-semibold shrink-0">
                    Open →
                  </span>
                </button>

                <button
                  onClick={() => handleLoadDemoSample('receipt')}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/40 transition group cursor-pointer text-left"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-300">
                      Grocery Thermal Receipt
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Sharp B&W binarization + itemized price extraction
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold shrink-0">
                    Open →
                  </span>
                </button>

                <button
                  onClick={() => handleLoadDemoSample('note')}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/40 transition group cursor-pointer text-left"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-300">
                      Executive Research Brief
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Clean paragraph OCR + AI bullet-point summary
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 text-xs font-semibold shrink-0">
                    Open →
                  </span>
                </button>
              </div>
            </div>
          </section>

          {/* Saved Scans Library & Full-Text OCR Search */}
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  Your Scanned Documents ({documents.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Saved privately on your device — search by document title or any word inside your scans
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
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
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
                    handleFilesSelected(e.dataTransfer.files);
                  }
                }}
                className="rounded-3xl border-2 border-dashed border-slate-300 dark:border-slate-800 bg-white/60 dark:bg-slate-900/30 p-10 text-center space-y-3"
              >
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 dark:bg-slate-800/80 flex items-center justify-center mx-auto">
                  <FileText className="w-6 h-6 text-indigo-600 dark:text-slate-400" />
                </div>
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Drop Images or PDFs Here to Start Scanning
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Drag and drop photos or PDF files anywhere in this box, tap <strong>Camera Scanner</strong>, or open one of the sample documents above.
                </p>
              </div>
            ) : filteredDocs.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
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
                  const isSigned = doc.pages.some((p) => !!p.signature);

                  return (
                    <div
                      key={doc.id}
                      onClick={() => {
                        setActiveDocId(doc.id);
                        setActivePageIndex(0);
                      }}
                      className="group rounded-2xl bg-white dark:bg-slate-900/70 hover:bg-slate-50 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 overflow-hidden flex flex-col cursor-pointer transition shadow-2xs hover:shadow-xl hover:shadow-indigo-500/10"
                    >
                      <div className="relative h-48 bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-3 overflow-hidden">
                        {cover && (
                          <img
                            src={cover}
                            alt={doc.title}
                            className="max-h-full max-w-full object-contain rounded shadow-md group-hover:scale-105 transition duration-300"
                          />
                        )}
                        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-slate-900/80 backdrop-blur-sm text-[11px] font-medium text-white">
                            {doc.pages.length}{' '}
                            {doc.pages.length === 1 ? 'Page' : 'Pages'}
                          </span>
                          {isSigned && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-600/90 text-[10px] font-bold text-white">
                              Signed
                            </span>
                          )}
                        </div>
                        <button
                          onClick={(e) => handleDeleteDocument(doc.id, e)}
                          title="Delete document"
                          className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-slate-900/80 hover:bg-rose-600 text-slate-200 hover:text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="p-4 flex-1 flex flex-col justify-between space-y-2">
                        <div>
                          <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100 line-clamp-1 group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition">
                            {doc.title}
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {new Date(doc.updatedAt).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>

                        {doc.pages[0]?.ocrText ? (
                          <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 bg-slate-50 dark:bg-slate-950/60 rounded-lg p-2 border border-slate-200 dark:border-slate-800/80">
                            {doc.pages[0].ocrText}
                          </p>
                        ) : (
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 italic">
                            Open to extract text or add signature
                          </div>
                        )}

                        <div className="pt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                            {totalWords > 0
                              ? `${totalWords} words extracted`
                              : 'Ready'}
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
        /* DOCUMENT STUDIO WORKSPACE */
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 flex flex-col gap-4">
          {/* Mobile View Switcher */}
          <div className="flex lg:hidden rounded-xl bg-slate-200/70 dark:bg-slate-900 p-1 border border-slate-300 dark:border-slate-800">
            <button
              onClick={() => setMobileTab('scan')}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
                mobileTab === 'scan'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Scanner & Sign ({activeDoc.pages.length})
            </button>
            <button
              onClick={() => setMobileTab('ocr')}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                mobileTab === 'ocr'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <span>Image-to-Text (OCR)</span>
              {activePage?.isOcrRunning ? (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold animate-pulse">
                  Scanning...
                </span>
              ) : activePage?.ocrText ? (
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold">
                  Ready
                </span>
              ) : null}
            </button>
          </div>

          {/* Mobile Top Multi-Page Strip (always visible without scrolling) */}
          <div className="flex lg:hidden items-center gap-2 overflow-x-auto pb-1">
            {activeDoc.pages.map((p, idx) => (
              <button
                key={p.id}
                onClick={() => setActivePageIndex(idx)}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  idx === activePageIndex
                    ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                }`}
              >
                Page {idx + 1}
              </button>
            ))}
            <button
              onClick={() => addPageInputRef.current?.click()}
              className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-indigo-500" />
              Page
            </button>
            {activeDoc.pages.length > 1 && (
              <button
                onClick={handleBatchExtractAllPages}
                disabled={batchOcrRunning}
                className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {batchOcrRunning ? 'Scanning...' : 'OCR All'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
            {/* LEFT COLUMN: Document Preview, Crop, E-Sign, Filters & Multi-Page Strip */}
            <div
              className={`lg:col-span-7 flex flex-col gap-4 ${
                mobileTab === 'ocr' ? 'hidden lg:flex' : 'flex'
              }`}
            >
              {/* Main Scanned Page Canvas Viewer */}
              <div className="relative rounded-2xl bg-slate-200/60 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-3 sm:p-6 flex items-center justify-center min-h-[260px] sm:min-h-[460px] overflow-hidden">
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
                  <span className="px-2.5 py-1 rounded-lg bg-slate-900/80 backdrop-blur-md text-xs font-medium text-white">
                    Page {activePageIndex + 1} of {activeDoc.pages.length}
                  </span>
                  {activePage?.signature && !showOriginalHold && (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-600/90 text-xs font-semibold text-white">
                      E-Signed
                    </span>
                  )}
                  {showOriginalHold && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-xs font-semibold text-slate-950">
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
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 text-xs text-white select-none cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-cyan-400" />
                    Hold: Original
                  </button>

                  <button
                    onClick={handleDeleteCurrentPage}
                    title="Delete this page"
                    className="p-1.5 rounded-lg bg-slate-900/80 hover:bg-rose-600 text-slate-200 hover:text-white transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scanner Enhancement & E-Signature Toolbar */}
              {activePage && (
                <div className="rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-4 space-y-4 shadow-sm">
                  {/* Action Row: Crop, Rotate, Sign, Add Page */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => setShowCropper(true)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600/10 dark:bg-indigo-600/20 hover:bg-indigo-600/20 dark:hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-700 dark:text-indigo-200 text-xs font-semibold transition cursor-pointer"
                      >
                        <Crop className="w-4 h-4 text-indigo-600 dark:text-cyan-400" />
                        Perspective Crop
                      </button>

                      <button
                        onClick={openSignatureStudio}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/15 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition cursor-pointer"
                      >
                        <PenTool className="w-4 h-4" />
                        {activePage.signature ? 'Edit Signature' : 'Sign Page'}
                      </button>

                      <button
                        onClick={() => setShowPdfEditor(true)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-500/10 dark:bg-indigo-500/15 hover:bg-indigo-500/20 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300 text-xs font-semibold transition cursor-pointer"
                      >
                        <FileText className="w-4 h-4" />
                        Edit PDF
                      </button>

                      <button
                        onClick={() =>
                          reprocessActivePageVisuals({
                            rotation: (activePage.rotation + 90) % 360,
                          })
                        }
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium transition cursor-pointer"
                      >
                        <RotateCw className="w-4 h-4" />
                        Rotate
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setShowCamera(true)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        + Camera
                      </button>
                      <button
                        onClick={() => addPageInputRef.current?.click()}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                        + Page / PDF
                      </button>
                      <button
                        onClick={() => exportDocumentToPDF(activeDoc, { includeSearchableText: true })}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        Save PDF ({activeDoc.pages.length})
                      </button>
                    </div>
                  </div>

                  {/* Filter Presets */}
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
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
                                ? 'bg-indigo-600/15 dark:bg-indigo-600/25 border-indigo-500 text-indigo-950 dark:text-white shadow-2xs'
                                : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div className="text-xs font-semibold">{f.label}</div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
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
                      <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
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
                        className="w-full accent-indigo-600 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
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
                        className="w-full accent-cyan-600 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Multi-Page Thumbnails Strip */}
                  {activeDoc.pages.length > 1 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Pages ({activeDoc.pages.length})
                        </span>
                        <button
                          onClick={handleBatchExtractAllPages}
                          disabled={batchOcrRunning}
                          className="text-xs font-semibold text-indigo-600 dark:text-cyan-400 hover:underline cursor-pointer"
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
                                ? 'border-indigo-600 ring-2 ring-indigo-500/30'
                                : 'border-slate-300 dark:border-slate-800 opacity-70 hover:opacity-100'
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
                  onRenameDoc={(title, tag) => {
                    if (!activeDoc) return;
                    setDocuments((prev) =>
                      prev.map((d) =>
                        d.id === activeDoc.id
                          ? { ...d, title, tags: [tag], updatedAt: Date.now() }
                          : d
                      )
                    );
                  }}
                />
              )}
            </div>
          </div>
        </main>
      )}

      {/* Commercial Branded Footer */}
      <footer className="mt-auto border-t border-slate-200 dark:border-slate-800/80 bg-white/60 dark:bg-slate-950/60 py-5 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-800 dark:text-slate-200">
              SnapScan AI
            </span>
            <span>•</span>
            <span>
              Engineered by{' '}
              <a
                href="https://htechdc.vercel.app/index.html"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Htech Digital Concept
              </a>
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span>100% On-Device Privacy</span>
            <span>•</span>
            <span>Document, PDF, OCR, QR & E-Sign Suite</span>
          </div>
        </div>
      </footer>

      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            handleFilesSelected(Array.from(e.target.files), null);
            e.target.value = '';
          }
        }}
      />

      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            handleFilesSelected(Array.from(e.target.files), null);
            e.target.value = '';
          }
        }}
      />

      <input
        ref={pdfToWordInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setProcessingStatus(`Converting "${file.name}" to Word (.doc)...`);
          try {
            const pdfPages = await importPdfFileToPages(file, (curr, total) => {
              setProcessingStatus(`Extracting page ${curr} of ${total} for Word...`);
            });
            const pages: ScanPage[] = [];
            for (const pg of pdfPages) {
              let text = pg.embeddedText?.trim() || '';
              if (!text) {
                const ocr = await runLocalOCR(pg.imageDataUrl, 'eng');
                text = ocr.text;
              }
              const built = await buildScanPageFromDataUrl(
                pg.imageDataUrl,
                'original',
                text
              );
              pages.push(built);
            }
            const doc: ScanDocument = {
              id: `doc_${Date.now()}`,
              title: file.name.replace(/\.pdf$/i, '') || 'Converted Document',
              pages,
              createdAt: Date.now(),
              updatedAt: Date.now(),
              tags: ['PDF to Word'],
            };
            exportDocumentToWord(doc);
          } catch (err: unknown) {
            alert(
              `Could not convert PDF to Word: ${
                err instanceof Error ? err.message : 'Unknown error'
              }`
            );
          } finally {
            setProcessingStatus(null);
          }
        }}
      />

      <input
        ref={addPageInputRef}
        type="file"
        accept="image/*,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length && activeDoc) {
            handleFilesSelected(Array.from(e.target.files), activeDoc.id);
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
            handleFilesSelected(files, activeDoc ? activeDoc.id : null)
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

      {/* QR Code & Barcode Scanner Modal */}
      {showQrScanner && (
        <QRScannerModal onClose={() => setShowQrScanner(false)} />
      )}

      {/* Digital E-Signature Pad & Placement Modal */}
      {showSignatureModal && activePage && (
        <SignatureModal
          pageImageSrc={unsignedPreviewUrl || activePage.processedDataUrl}
          existingSignature={activePage.signature}
          onClose={() => setShowSignatureModal(false)}
          onApply={(sig) => {
            reprocessActivePageVisuals({ signature: sig ?? null });
          }}
        />
      )}

      {/* Free Gemini Vision AI Settings Modal */}
      {showAiSettings && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-500" />
                99% AI OCR Mode (Free Gemini)
              </h3>
              <button
                onClick={() => setShowAiSettings(false)}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Add a free <strong>Google Gemini API Key</strong> from{' '}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-indigo-600 dark:text-cyan-400 underline font-medium"
              >
                aistudio.google.com/apikey
              </a>{' '}
              to unlock 99% accuracy on handwriting, blurry photos, and tables. Saved locally on your device.
            </p>
            <input
              type="password"
              value={geminiKeyInput}
              onChange={(e) => setGeminiKeyInput(e.target.value)}
              placeholder="Paste AIza... Gemini API key (optional)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={() => {
                  setGeminiKeyInput('');
                  setGeminiApiKey('');
                  setShowAiSettings(false);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Clear Key
              </button>
              <button
                onClick={() => {
                  setGeminiApiKey(geminiKeyInput);
                  setShowAiSettings(false);
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
              >
                Save & Activate
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Dedicated About / Landing Page */}
      {showAboutPage && (
        <LandingPage
          onClose={() => setShowAboutPage(false)}
          onStartScanning={() => {
            setShowAboutPage(false);
            setShowCamera(true);
          }}
        />
      )}

      {/* Interactive PDF Editor Modal */}
      {showPdfEditor && activePage && (
        <PdfEditorModal
          imageSrc={activePage.processedDataUrl}
          onClose={() => setShowPdfEditor(false)}
          onApply={(editedDataUrl) => {
            updateActivePage({
              processedDataUrl: editedDataUrl,
              originalDataUrl: editedDataUrl,
            });
            setShowPdfEditor(false);
          }}
        />
      )}
    </div>
  );
}

export default App;
