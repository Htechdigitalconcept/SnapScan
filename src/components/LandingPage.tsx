import React from 'react';
import {
  Sparkles,
  Camera,
  FileText,
  PenTool,
  QrCode,
  ShieldCheck,
  FileSpreadsheet,
  Languages,
  ArrowRight,
  CheckCircle2,
  X,
} from 'lucide-react';

interface LandingPageProps {
  onStartScanning: () => void;
  onClose: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onStartScanning,
  onClose,
}) => {
  const features = [
    {
      icon: <Sparkles className="w-5 h-5 text-indigo-500" />,
      title: '99% Vision AI OCR',
      desc: 'Powered by Google Gemini Vision AI with automatic offline fallback. Reads printed text, handwriting, receipts, and blurry photos.',
    },
    {
      icon: <Camera className="w-5 h-5 text-cyan-500" />,
      title: 'Smart Document Scanner',
      desc: '4-point perspective crop, shadow removal, Magic Color, Sharp B&W, and multi-page PDF assembly right from your camera or gallery.',
    },
    {
      icon: <PenTool className="w-5 h-5 text-emerald-500" />,
      title: 'Digital E-Signatures',
      desc: 'Draw your signature with mouse or touch, drag & resize it onto any document or PDF page, and export a signed copy.',
    },
    {
      icon: <FileSpreadsheet className="w-5 h-5 text-amber-500" />,
      title: 'Receipt & Table → Excel (.csv)',
      desc: 'Automatically extract line items, dates, and totals from invoices or receipts into a clean spreadsheet.',
    },
    {
      icon: <Languages className="w-5 h-5 text-purple-500" />,
      title: '8-Language AI Translate & Ask AI',
      desc: 'Translate scanned documents into English, French, Spanish, Yoruba, Hausa, Igbo, Arabic, or German — or ask AI questions about any page.',
    },
    {
      icon: <QrCode className="w-5 h-5 text-rose-500" />,
      title: 'QR Code & Barcode Reader',
      desc: 'Instant live camera or image-upload QR & barcode decoding for links, Wi-Fi, payments, and product codes.',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12">
        {/* Top Bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-base text-slate-900 dark:text-white">
                SnapScan AI
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                By Htech Digital Concept
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-200/70 dark:bg-slate-900 hover:bg-slate-300 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hero */}
        <section className="text-center space-y-5 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-indigo-600 dark:text-indigo-300 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            All-in-One AI Document & OCR Suite
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
            Turn Any Photo or PDF Into{' '}
            <span className="bg-gradient-to-r from-indigo-600 to-cyan-500 bg-clip-text text-transparent">
              Editable, Signed & Searchable
            </span>{' '}
            Documents.
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            SnapScan AI is a fast, privacy-first document workspace engineered by{' '}
            <strong className="text-slate-900 dark:text-white">
              Htech Digital Concept
            </strong>
            . Scan paper documents, extract text with 99% Vision AI accuracy,
            sign contracts digitally, translate languages, and export to PDF,
            Word, or Excel in seconds.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={onStartScanning}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white text-sm font-semibold shadow-lg shadow-indigo-600/25 cursor-pointer"
            >
              Start Scanning Now
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="https://htechdc.vercel.app/index.html"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Visit Htech Digital Concept
            </a>
          </div>
        </section>

        {/* Features Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {features.map((f, i) => (
            <div
              key={i}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-2.5 shadow-xs"
            >
              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                {f.icon}
              </div>
              <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                {f.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {f.desc}
              </p>
            </div>
          ))}
        </section>

        {/* How It Works */}
        <section className="p-6 sm:p-8 rounded-2xl bg-gradient-to-br from-indigo-600/10 to-cyan-500/10 border border-indigo-500/20 space-y-4">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-500" />
            How SnapScan AI Works in 3 Steps
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs sm:text-sm">
            {[
              '1. Capture or Upload any photo, receipt, or multi-page PDF.',
              '2. AI automatically enhances the page and extracts accurate text.',
              '3. Sign, translate, ask AI, or export as PDF, Word, or Excel (.csv).',
            ].map((step, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2 text-slate-700 dark:text-slate-300"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{step}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
