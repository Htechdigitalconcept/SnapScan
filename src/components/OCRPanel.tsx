import React, { useState } from 'react';
import {
  Sparkles,
  Copy,
  Check,
  Volume2,
  Square,
  Wand2,
  ListChecks,
  Languages,
  Mail,
  Phone,
  Globe,
  Calendar,
  DollarSign,
  RefreshCw,
} from 'lucide-react';
import { SUPPORTED_OCR_LANGS } from '../types';
import type { ScanPage } from '../types';
import {
  extractSmartEntities,
  generateLocalSummary,
  runLocalOCR,
  smartFormatParagraphs,
} from '../utils/ocrEngine';
import type { OCRProgress } from '../utils/ocrEngine';

interface OCRPanelProps {
  page: ScanPage;
  onUpdatePage: (updates: Partial<ScanPage>) => void;
}

export const OCRPanel: React.FC<OCRPanelProps> = ({ page, onUpdatePage }) => {
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<OCRProgress | null>(null);
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const busy = isRunning || Boolean(page.isOcrRunning);
  const activeStatus =
    progress?.status || page.ocrStatusText || 'Extracting text with AI OCR...';
  const activePct = progress?.progress ?? page.ocrProgressPct ?? 25;

  const handleExtractText = async (langOverride?: string) => {
    const lang = langOverride || page.ocrLang || 'eng';
    setIsRunning(true);
    setErrorMsg(null);
    setSummaryText(null);

    try {
      const targetImage = page.processedDataUrl || page.originalDataUrl;
      let res = await runLocalOCR(targetImage, lang, (info) => {
        setProgress(info);
      });

      // Fallback to raw original image if filter removed faint text
      if (res.text.trim().length < 8 && page.originalDataUrl) {
        const rawRes = await runLocalOCR(page.originalDataUrl, lang, (info) => {
          setProgress({
            status: `Deep-scanning original image... (${info.progress}%)`,
            progress: info.progress,
          });
        });
        if (rawRes.text.trim().length > res.text.trim().length) {
          res = rawRes;
        }
      }

      onUpdatePage({
        isOcrRunning: false,
        ocrStatusText: undefined,
        ocrText: res.text,
        ocrConfidence: res.confidence,
        ocrLang: lang,
        entities: res.entities,
      });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'OCR failed. Please try clicking Re-Scan Text.'
      );
    } finally {
      setIsRunning(false);
      setProgress(null);
    }
  };

  const handleCopy = async () => {
    if (!page.ocrText) return;
    await navigator.clipboard.writeText(page.ocrText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSpeakToggle = () => {
    if (!('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    if (!page.ocrText.trim()) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(page.ocrText);
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const handleSmartClean = () => {
    if (!page.ocrText) return;
    const formatted = smartFormatParagraphs(page.ocrText);
    const entities = extractSmartEntities(formatted);
    onUpdatePage({ ocrText: formatted, entities });
  };

  const handleSummarize = () => {
    if (!page.ocrText) return;
    setSummaryText(generateLocalSummary(page.ocrText));
  };

  const wordCount = page.ocrText.trim()
    ? page.ocrText.trim().split(/\s+/).length
    : 0;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
      {/* Top Controls */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-900/90">
        <div className="flex items-center gap-2">
          <Languages className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <select
            value={page.ocrLang || 'eng'}
            onChange={(e) => {
              const newLang = e.target.value;
              onUpdatePage({ ocrLang: newLang });
              handleExtractText(newLang);
            }}
            disabled={busy}
            className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs sm:text-sm rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {SUPPORTED_OCR_LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={() => handleExtractText()}
          disabled={busy}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold shadow-lg shadow-indigo-600/20 transition cursor-pointer"
        >
          {busy ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              Extracting...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              {page.ocrText ? 'Re-Scan Text (AI OCR)' : 'Extract Text (AI OCR)'}
            </>
          )}
        </button>
      </div>

      {/* Progress Bar */}
      {busy && (
        <div className="px-4 py-3 bg-indigo-50 dark:bg-indigo-950/40 border-b border-indigo-200 dark:border-indigo-500/20 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-indigo-700 dark:text-indigo-200">
            <span>{activeStatus}</span>
            <span className="font-mono font-semibold">{activePct}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-600 to-cyan-500 transition-all duration-200"
              style={{ width: `${activePct}%` }}
            />
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="m-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Smart Detected Entities Chips */}
      {page.entities && page.entities.length > 0 && (
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800/80">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
            AI Detected Actions & Data (Click to Copy)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {page.entities.map((ent, idx) => (
              <button
                key={idx}
                onClick={() => navigator.clipboard.writeText(ent.value)}
                title={`Copy ${ent.type}: ${ent.value}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-white dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-600/30 border border-slate-300 dark:border-slate-700 hover:border-indigo-500/50 text-slate-800 dark:text-slate-200 transition cursor-pointer shadow-2xs"
              >
                {ent.type === 'email' && (
                  <Mail className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                )}
                {ent.type === 'phone' && (
                  <Phone className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                )}
                {ent.type === 'url' && (
                  <Globe className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                )}
                {ent.type === 'date' && (
                  <Calendar className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                )}
                {ent.type === 'amount' && (
                  <DollarSign className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                )}
                <span className="truncate max-w-[190px]">{ent.value}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Optional Key Points Summary */}
      {summaryText && (
        <div className="mx-4 mt-3 p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-500/30 text-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-indigo-700 dark:text-cyan-300 flex items-center gap-1.5">
              <ListChecks className="w-3.5 h-3.5" />
              AI Key Takeaways
            </span>
            <button
              onClick={() => setSummaryText(null)}
              className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white text-[11px] cursor-pointer"
            >
              Hide
            </button>
          </div>
          <pre className="whitespace-pre-wrap font-sans leading-relaxed text-slate-800 dark:text-slate-200">
            {summaryText}
          </pre>
        </div>
      )}

      {/* Editable Extracted Text Area */}
      <div className="flex-1 p-4 flex flex-col min-h-[260px]">
        {page.ocrText || busy ? (
          <textarea
            value={page.ocrText}
            onChange={(e) => {
              const val = e.target.value;
              onUpdatePage({
                ocrText: val,
                entities: extractSmartEntities(val),
              });
            }}
            placeholder={
              busy
                ? 'AI is scanning your document & extracting text right now...'
                : 'Extracted text will appear here. You can also edit it directly...'
            }
            className="w-full flex-1 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 text-sm text-slate-900 dark:text-slate-100 leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/60 font-sans"
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-slate-300 dark:border-slate-800 rounded-xl bg-slate-50/70 dark:bg-slate-950/40">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center mb-3">
              <Sparkles className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            </div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-200 mb-1">
              Ready for AI Image-to-Text
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mb-4 leading-relaxed">
              Click <strong>Extract Text (AI OCR)</strong> above to convert this document or PDF page into editable, searchable text privately on your device.
            </p>
            <button
              onClick={() => handleExtractText()}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
            >
              Run Image-to-Text Now
            </button>
          </div>
        )}
      </div>

      {/* Bottom Smart Actions Bar */}
      <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>{wordCount} words</span>
          {typeof page.ocrConfidence === 'number' && page.ocrConfidence > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
              {page.ocrConfidence}% AI Match
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={handleSmartClean}
            disabled={!page.ocrText}
            title="Fix broken OCR line wraps into clean paragraphs"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-xs text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            Clean Lines
          </button>

          <button
            onClick={handleSummarize}
            disabled={!page.ocrText}
            title="Summarize key bullet points"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-xs text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            <ListChecks className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            Summarize
          </button>

          <button
            onClick={handleSpeakToggle}
            disabled={!page.ocrText}
            title="Read extracted text aloud"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-xs text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            {isSpeaking ? (
              <>
                <Square className="w-3.5 h-3.5 text-rose-500" />
                Stop
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Listen
              </>
            )}
          </button>

          <button
            onClick={handleCopy}
            disabled={!page.ocrText}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-semibold text-white transition cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Text
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
