import React, { useEffect, useRef, useState } from 'react';
import {
  QrCode,
  X,
  Copy,
  Check,
  ExternalLink,
  Upload,
  RefreshCw,
  Barcode,
} from 'lucide-react';
import jsQR from 'jsqr';
import { Html5Qrcode } from 'html5-qrcode';

interface QRScannerModalProps {
  onClose: () => void;
}

export interface ScannedCodeItem {
  value: string;
  format: string;
  timestamp: number;
}

interface NativeBarcodeDetector {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string; format: string }>>;
}

export const QRScannerModal: React.FC<QRScannerModalProps> = ({ onClose }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [history, setHistory] = useState<ScannedCodeItem[]>([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const addDetectedCode = (value: string, format: string) => {
    const clean = value.trim();
    if (!clean) return;
    setHistory((prev) => {
      if (prev[0]?.value === clean) return prev;
      return [{ value: clean, format, timestamp: Date.now() }, ...prev.slice(0, 14)];
    });
  };

  useEffect(() => {
    let active = true;
    let rafTimer: number | null = null;

    // Initialize native BarcodeDetector if available (Android Chrome, Edge, macOS Safari)
    let nativeDetector: NativeBarcodeDetector | null = null;
    const win = window as unknown as {
      BarcodeDetector?: new () => NativeBarcodeDetector;
    };
    if (win.BarcodeDetector) {
      try {
        nativeDetector = new win.BarcodeDetector();
      } catch {
        nativeDetector = null;
      }
    }

    const scanCanvas = document.createElement('canvas');
    const scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });

    async function startCameraAndLoop() {
      setCameraError(null);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera unavailable in this browser.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const tick = async () => {
          if (!active) return;
          const video = videoRef.current;
          if (video && video.readyState >= 2 && video.videoWidth > 0 && scanCtx) {
            // 1) Try native multi-format BarcodeDetector (QR + EAN-13 + Code128 + UPC + PDF417)
            if (nativeDetector) {
              try {
                const barcodes = await nativeDetector.detect(video);
                if (barcodes && barcodes.length > 0) {
                  addDetectedCode(
                    barcodes[0].rawValue,
                    (barcodes[0].format || 'BARCODE').toUpperCase()
                  );
                }
              } catch {
                // fallback to jsQR below
              }
            }

            // 2) Universal cross-browser jsQR scan
            const scale = Math.min(1, 640 / video.videoWidth);
            const cw = Math.round(video.videoWidth * scale);
            const ch = Math.round(video.videoHeight * scale);
            scanCanvas.width = cw;
            scanCanvas.height = ch;
            scanCtx.drawImage(video, 0, 0, cw, ch);
            const imgData = scanCtx.getImageData(0, 0, cw, ch);
            const qr = jsQR(imgData.data, cw, ch, {
              inversionAttempts: 'attemptBoth',
            });
            if (qr && qr.data) {
              addDetectedCode(qr.data, 'QR_CODE');
            }
          }

          rafTimer = window.setTimeout(tick, 220);
        };

        tick();
      } catch (err: unknown) {
        if (active) {
          setCameraError(
            err instanceof Error
              ? err.message
              : 'Camera permission denied. Upload an image of any QR or Barcode below!'
          );
        }
      }
    }

    startCameraAndLoop();

    return () => {
      active = false;
      if (rafTimer) clearTimeout(rafTimer);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [facingMode]);

  const handleScanUploadedFile = async (file: File) => {
    // 1. Try html5-qrcode multi-format barcode & QR decoder
    const tempDivId = 'htech-qr-temp-reader';
    let tempEl = document.getElementById(tempDivId);
    if (!tempEl) {
      tempEl = document.createElement('div');
      tempEl.id = tempDivId;
      tempEl.style.display = 'none';
      document.body.appendChild(tempEl);
    }

    try {
      const html5Qr = new Html5Qrcode(tempDivId);
      const decoded = await html5Qr.scanFileV2(file, false);
      if (decoded?.decodedText) {
        addDetectedCode(
          decoded.decodedText,
          decoded.result?.format?.formatName || 'BARCODE / QR'
        );
        return;
      }
    } catch {
      // Fallback to jsQR canvas decode
    }

    // 2. Fallback jsQR
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, c.width, c.height);
        const res = jsQR(data.data, c.width, c.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (res?.data) {
          addDetectedCode(res.data, 'QR_CODE');
        } else {
          alert('No QR code or barcode detected in that image.');
        }
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const isUrl = (val: string) => /^https?:\/\//i.test(val);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                QR Code & Barcode Scanner
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live camera detection + Upload QR/Barcode image
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
              }
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition cursor-pointer"
              title="Flip Camera"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Camera / Upload Area */}
        <div className="relative bg-slate-950 h-64 sm:h-72 flex items-center justify-center overflow-hidden">
          {cameraError ? (
            <div className="text-center px-6 space-y-3">
              <Barcode className="w-10 h-10 text-indigo-400 mx-auto" />
              <p className="text-xs text-slate-300 max-w-sm">{cameraError}</p>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Scan QR / Barcode from Image
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {/* Laser Target Box */}
              <div className="pointer-events-none absolute w-52 h-52 border-2 border-cyan-400/80 rounded-2xl shadow-[0_0_0_9999px_rgba(2,6,23,0.52)] flex items-center justify-center">
                <div className="w-full h-0.5 bg-rose-500 shadow-[0_0_12px_#f43f5e] animate-pulse" />
              </div>
            </>
          )}

          <button
            onClick={() => fileInputRef.current?.click()}
            className="absolute bottom-3 right-3 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-white/15 text-white text-xs font-medium backdrop-blur-sm transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-cyan-400" />
            Upload QR / Barcode Image
          </button>
        </div>

        {/* Results Feed */}
        <div className="p-5 flex-1 overflow-y-auto space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Detected Codes ({history.length})
          </div>

          {history.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Point your camera at any QR code, product barcode (EAN/UPC/Code128), Wi-Fi QR, or payment link — or upload a screenshot.
            </div>
          ) : (
            <div className="space-y-2.5">
              {history.map((item, idx) => (
                <div
                  key={item.timestamp + idx}
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <span className="inline-block px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[10px] font-bold uppercase">
                      {item.format}
                    </span>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 break-all">
                      {item.value}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isUrl(item.value) && (
                      <a
                        href={item.value}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open
                      </a>
                    )}
                    <button
                      onClick={async () => {
                        await navigator.clipboard.writeText(item.value);
                        setCopiedIdx(idx);
                        setTimeout(() => setCopiedIdx(null), 1800);
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      {copiedIdx === idx ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              handleScanUploadedFile(f);
              e.target.value = '';
            }
          }}
        />
      </div>
    </div>
  );
};
