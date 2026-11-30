import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Sparkles, Check, X } from 'lucide-react';
import type { Point } from '../types';
import { autoDetectDocumentCorners, defaultCorners } from '../utils/imageProcessor';

interface PerspectiveCropperProps {
  imageSrc: string;
  initialCorners: [Point, Point, Point, Point];
  onApply: (corners: [Point, Point, Point, Point]) => void;
  onCancel: () => void;
}

export const PerspectiveCropper: React.FC<PerspectiveCropperProps> = ({
  imageSrc,
  initialCorners,
  onApply,
  onCancel,
}) => {
  const [corners, setCorners] = useState<[Point, Point, Point, Point]>(initialCorners);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [detecting, setDetecting] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgBox, setImgBox] = useState({ left: 0, top: 0, width: 1, height: 1 });

  const updateBox = () => {
    const img = imgRef.current;
    const container = containerRef.current;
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
    window.addEventListener('resize', updateBox);
    return () => window.removeEventListener('resize', updateBox);
  }, []);

  const handlePointerMove = (e: React.PointerEvent) => {
    if (activeIdx === null || !imgRef.current) return;
    const rect = imgRef.current.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    setCorners((prev) => {
      const next = [...prev] as [Point, Point, Point, Point];
      next[activeIdx] = { x: nx, y: ny };
      return next;
    });
  };

  const handleAutoDetect = async () => {
    setDetecting(true);
    const detected = await autoDetectDocumentCorners(imageSrc);
    // If autoDetect returns full 0..1 and user explicitly tapped Auto-Edge, add slight smart margin if full bleed
    setCorners(detected);
    setDetecting(false);
  };

  const handleFullImage = () => {
    setCorners(defaultCorners(0));
  };

  const screenPoints = corners.map((p) => ({
    x: imgBox.left + p.x * imgBox.width,
    y: imgBox.top + p.y * imgBox.height,
  }));

  const polygonPointsStr = screenPoints.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white select-none"
      onPointerMove={handlePointerMove}
      onPointerUp={() => setActiveIdx(null)}
      onPointerCancel={() => setActiveIdx(null)}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-900/90 border-b border-slate-800">
        <button
          onClick={onCancel}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium transition"
        >
          <X className="w-4 h-4" />
          Cancel
        </button>

        <div className="text-sm font-semibold text-slate-200">
          4-Point Perspective Crop
        </div>

        <button
          onClick={() => onApply(corners)}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold shadow-lg shadow-indigo-600/25 transition"
        >
          <Check className="w-4 h-4" />
          Apply Warp
        </button>
      </div>

      {/* Interactive Canvas Area */}
      <div
        ref={containerRef}
        className="relative flex-1 flex items-center justify-center p-5 sm:p-8 overflow-hidden touch-none"
      >
        <img
          ref={imgRef}
          src={imageSrc}
          alt="Crop Preview"
          onLoad={updateBox}
          draggable={false}
          className="max-w-full max-h-full object-contain rounded shadow-2xl pointer-events-none"
        />

        {/* SVG Polygon & Darkened Mask */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          <defs>
            <mask id="crop-hole">
              <rect width="100%" height="100%" fill="white" />
              <polygon points={polygonPointsStr} fill="black" />
            </mask>
          </defs>
          <rect
            width="100%"
            height="100%"
            fill="rgba(2, 6, 23, 0.62)"
            mask="url(#crop-hole)"
          />
          <polygon
            points={polygonPointsStr}
            fill="rgba(99, 102, 241, 0.12)"
            stroke="#22d3ee"
            strokeWidth="2.5"
          />
          {/* Edge Midlines for alignment */}
          {screenPoints.map((pt, idx) => {
            const nextPt = screenPoints[(idx + 1) % 4];
            return (
              <line
                key={idx}
                x1={pt.x}
                y1={pt.y}
                x2={nextPt.x}
                y2={nextPt.y}
                stroke="#38bdf8"
                strokeWidth="2"
              />
            );
          })}
        </svg>

        {/* Draggable 4 Corner Handles */}
        {screenPoints.map((pt, idx) => (
          <div
            key={idx}
            onPointerDown={(e) => {
              e.stopPropagation();
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
              setActiveIdx(idx);
            }}
            style={{
              left: `${pt.x}px`,
              top: `${pt.y}px`,
              transform: 'translate(-50%, -50%)',
            }}
            className={`absolute w-9 h-9 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing touch-none transition-transform ${
              activeIdx === idx ? 'scale-125' : 'hover:scale-110'
            }`}
          >
            <div className="w-6 h-6 rounded-full bg-cyan-400/30 border-2 border-cyan-300 shadow-lg flex items-center justify-center">
              <div className="w-2 h-2 rounded-full bg-white" />
            </div>
          </div>
        ))}
      </div>

      {/* Footer Toolbar */}
      <div className="px-4 py-4 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-center gap-3">
        <button
          onClick={handleAutoDetect}
          disabled={detecting}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 text-xs sm:text-sm font-medium transition"
        >
          <Sparkles className="w-4 h-4 text-cyan-400" />
          {detecting ? 'Detecting Edges...' : 'AI Auto-Detect Edges'}
        </button>

        <button
          onClick={handleFullImage}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-medium transition"
        >
          <Maximize2 className="w-4 h-4" />
          Full Frame
        </button>

        <p className="w-full text-center text-xs text-slate-400 mt-1">
          Drag any of the 4 glowing corners to straighten skewed or angled paper documents.
        </p>
      </div>
    </div>
  );
};
