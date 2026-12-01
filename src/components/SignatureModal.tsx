import React, { useEffect, useRef, useState } from 'react';
import { PenTool, Eraser, Check, X, Trash2 } from 'lucide-react';
import type { SignaturePlacement } from '../types';

interface SignatureModalProps {
  pageImageSrc: string;
  existingSignature?: SignaturePlacement;
  onApply: (sig: SignaturePlacement | undefined) => void;
  onClose: () => void;
}

const INK_COLORS = [
  { id: '#0f172a', label: 'Midnight Black' },
  { id: '#1d4ed8', label: 'Legal Royal Blue' },
  { id: '#b91c1c', label: 'Stamp Crimson' },
];

export const SignatureModal: React.FC<SignatureModalProps> = ({
  pageImageSrc,
  existingSignature,
  onApply,
  onClose,
}) => {
  const padRef = useRef<HTMLCanvasElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const previewImgRef = useRef<HTMLImageElement | null>(null);

  const [step, setStep] = useState<'draw' | 'place'>(
    existingSignature?.dataUrl ? 'place' : 'draw'
  );
  const [inkColor, setInkColor] = useState(INK_COLORS[1].id);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasStrokes, setHasStrokes] = useState(false);

  const [sigDataUrl, setSigDataUrl] = useState<string>(
    existingSignature?.dataUrl || ''
  );
  const [posX, setPosX] = useState(existingSignature?.x ?? 0.72);
  const [posY, setPosY] = useState(existingSignature?.y ?? 0.82);
  const [scale, setScale] = useState(existingSignature?.scale ?? 0.28);
  const [draggingSig, setDraggingSig] = useState(false);
  const [imgBox, setImgBox] = useState({ left: 0, top: 0, width: 1, height: 1 });

  const updatePreviewBox = () => {
    const img = previewImgRef.current;
    const container = previewContainerRef.current;
    if (!img || !container) return;
    const cRect = container.getBoundingClientRect();
    const iRect = img.getBoundingClientRect();
    setImgBox({
      left: iRect.left - cRect.left,
      top: iRect.top - cRect.top,
      width: Math.max(1, iRect.width),
      height: Math.max(1, iRect.height),
    });
  };

  useEffect(() => {
    window.addEventListener('resize', updatePreviewBox);
    return () => window.removeEventListener('resize', updatePreviewBox);
  }, [step]);

  // Setup drawing pad
  useEffect(() => {
    if (step !== 'draw') return;
    const canvas = padRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, [step]);

  const getPadCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = padRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePadDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = padRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d')!;
    const { x, y } = getPadCoords(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasStrokes(true);
  };

  const handlePadMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !padRef.current) return;
    const ctx = padRef.current.getContext('2d')!;
    const { x, y } = getPadCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const clearPad = () => {
    const canvas = padRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStrokes(false);
  };

  /**
   * Trims empty transparent space around the drawn signature so scaling & positioning are crisp.
   */
  const confirmSignatureDrawing = () => {
    const canvas = padRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const { width, height } = canvas;
    const { data } = ctx.getImageData(0, 0, width, height);

    let minX = width,
      minY = height,
      maxX = 0,
      maxY = 0;
    let found = false;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const alpha = data[(y * width + x) * 4 + 3];
        if (alpha > 15) {
          found = true;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (!found) return;

    const pad = 12;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(width - 1, maxX + pad);
    maxY = Math.min(height - 1, maxY + pad);

    const cropW = Math.max(20, maxX - minX + 1);
    const cropH = Math.max(20, maxY - minY + 1);

    const out = document.createElement('canvas');
    out.width = cropW;
    out.height = cropH;
    const oCtx = out.getContext('2d')!;
    oCtx.drawImage(canvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);

    setSigDataUrl(out.toDataURL('image/png'));
    setStep('place');
    setTimeout(updatePreviewBox, 50);
  };

  const handlePlaceMove = (e: React.PointerEvent) => {
    if (!draggingSig || !previewImgRef.current) return;
    const rect = previewImgRef.current.getBoundingClientRect();
    const nx = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    setPosX(nx);
    setPosY(ny);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 select-none"
      onPointerMove={handlePlaceMove}
      onPointerUp={() => setDraggingSig(false)}
      onPointerCancel={() => setDraggingSig(false)}
    >
      <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <PenTool className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                {step === 'draw'
                  ? 'Draw Digital E-Signature'
                  : 'Position Signature on Document'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {step === 'draw'
                  ? 'Sign with your finger, stylus, or mouse'
                  : 'Drag your signature anywhere on the page & adjust size'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 'draw' ? (
          <div className="p-5 space-y-4">
            {/* Ink Picker */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Ink Color:
                </span>
                {INK_COLORS.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setInkColor(c.id)}
                    title={c.label}
                    className={`w-7 h-7 rounded-full border-2 transition cursor-pointer ${
                      inkColor === c.id
                        ? 'scale-110 border-indigo-500 ring-2 ring-indigo-500/30'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                    style={{ backgroundColor: c.id }}
                  />
                ))}
              </div>

              <button
                onClick={clearPad}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
                Clear Pad
              </button>
            </div>

            {/* White Signature Pad */}
            <div className="relative rounded-2xl bg-slate-50 border-2 border-dashed border-slate-300 overflow-hidden">
              <canvas
                ref={padRef}
                width={760}
                height={280}
                onPointerDown={handlePadDown}
                onPointerMove={handlePadMove}
                onPointerUp={() => setIsDrawing(false)}
                onPointerCancel={() => setIsDrawing(false)}
                className="w-full h-56 touch-none cursor-crosshair"
              />
              <div className="pointer-events-none absolute bottom-8 left-8 right-8 border-b border-slate-300 flex items-center">
                <span className="text-xs text-slate-400 pb-1">Sign above line ×</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              {existingSignature ? (
                <button
                  onClick={() => {
                    onApply(undefined);
                    onClose();
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Remove Signature
                </button>
              ) : (
                <div />
              )}

              <button
                onClick={confirmSignatureDrawing}
                disabled={!hasStrokes}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold shadow-lg shadow-indigo-600/25 transition cursor-pointer"
              >
                Next: Place on Document →
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 flex-1 flex flex-col gap-4 overflow-hidden">
            {/* Document Interactive Placement Stage */}
            <div
              ref={previewContainerRef}
              className="relative flex-1 min-h-[280px] max-h-[52vh] bg-slate-100 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-center p-3 overflow-hidden touch-none"
            >
              <img
                ref={previewImgRef}
                src={pageImageSrc}
                alt="Document preview"
                onLoad={updatePreviewBox}
                draggable={false}
                className="max-h-full max-w-full object-contain rounded shadow pointer-events-none"
              />

              {sigDataUrl && (
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    setDraggingSig(true);
                  }}
                  style={{
                    left: `${imgBox.left + posX * imgBox.width}px`,
                    top: `${imgBox.top + posY * imgBox.height}px`,
                    width: `${imgBox.width * scale}px`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className="absolute border-2 border-dashed border-indigo-500 bg-indigo-500/5 rounded-lg p-1 cursor-move touch-none shadow-sm"
                >
                  <img
                    src={sigDataUrl}
                    alt="Signature"
                    draggable={false}
                    className="w-full h-auto pointer-events-none"
                  />
                </div>
              )}
            </div>

            {/* Size Slider & Actions */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  Signature Size:
                </span>
                <input
                  type="range"
                  min={0.12}
                  max={0.55}
                  step={0.02}
                  value={scale}
                  onChange={(e) => setScale(Number(e.target.value))}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setStep('draw');
                    setHasStrokes(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
                >
                  Redraw
                </button>

                {existingSignature && (
                  <button
                    onClick={() => {
                      onApply(undefined);
                      onClose();
                    }}
                    className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-semibold transition cursor-pointer"
                  >
                    Remove
                  </button>
                )}

                <button
                  onClick={() => {
                    onApply({
                      dataUrl: sigDataUrl,
                      x: posX,
                      y: posY,
                      scale,
                    });
                    onClose();
                  }}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold shadow-lg shadow-indigo-600/25 transition cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  Apply Signature
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
