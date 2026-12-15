import React, { useRef, useState, useEffect } from 'react';
import {
  Type,
  Highlighter,
  Pen,
  Eraser,
  Undo2,
  Check,
  X,
} from 'lucide-react';

interface PdfEditorModalProps {
  imageSrc: string;
  onClose: () => void;
  onApply: (editedDataUrl: string) => void;
}

type ToolMode = 'pen' | 'highlight' | 'text' | 'whiteout' | 'replace';

export const PdfEditorModal: React.FC<PdfEditorModalProps> = ({
  imageSrc,
  onClose,
  onApply,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<ToolMode>('text');
  const [color, setColor] = useState('#1e293b');
  const [textInput, setTextInput] = useState('');
  const [fontSize, setFontSize] = useState(22);
  const [isDrawing, setIsDrawing] = useState(false);
  const [replaceStart, setReplaceStart] = useState<{ x: number; y: number } | null>(null);
  const [history, setHistory] = useState<ImageData[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      ctx.drawImage(img, 0, 0);
      setHistory([ctx.getImageData(0, 0, canvas.width, canvas.height)]);
    };
    img.src = imageSrc;
  }, [imageSrc]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const pushHistory = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    setHistory((prev) => [
      ...prev.slice(-15),
      ctx.getImageData(0, 0, canvas.width, canvas.height),
    ]);
  };

  const handleUndo = () => {
    if (history.length <= 1) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const prev = history[history.length - 2];
    ctx.putImageData(prev, 0, 0);
    setHistory((h) => h.slice(0, -1));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { x, y } = getCoords(e);

    if (tool === 'replace') {
      setReplaceStart({ x, y });
      setIsDrawing(true);
      return;
    }

    if (tool === 'text') {
      const txt = textInput.trim() || window.prompt('Enter text to place on page:') || '';
      if (!txt) return;
      ctx.save();
      ctx.fillStyle = color;
      ctx.font = `600 ${Math.max(16, fontSize * (canvas.width / 800))}px sans-serif`;
      ctx.fillText(txt, x, y);
      ctx.restore();
      pushHistory();
      setTextInput('');
      return;
    }

    setIsDrawing(true);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const scale = Math.max(1, canvas.width / 800);
    if (tool === 'highlight') {
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 22 * scale;
    } else if (tool === 'whiteout') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 26 * scale;
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.5 * scale;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || tool === 'replace') return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');

    if (tool === 'replace' && replaceStart && canvas && ctx) {
      const end = getCoords(e);
      const rx = Math.min(replaceStart.x, end.x);
      const ry = Math.min(replaceStart.y, end.y);
      const rw = Math.max(20, Math.abs(end.x - replaceStart.x));
      const rh = Math.max(16, Math.abs(end.y - replaceStart.y));
      setReplaceStart(null);

      const newTxt =
        textInput.trim() || window.prompt('Enter replacement text:') || '';
      if (!newTxt) return;

      // Sample background pixel at top-left corner of selection
      const px = ctx.getImageData(Math.max(0, Math.floor(rx)), Math.max(0, Math.floor(ry)), 1, 1).data;
      const bg = `rgb(${px[0]}, ${px[1]}, ${px[2]})`;

      ctx.save();
      ctx.fillStyle = bg;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.fillStyle = color;
      const fitSize = Math.max(12, Math.min(rh * 0.78, 48));
      ctx.font = `600 ${fitSize}px sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText(newTxt, rx + 4, ry + rh / 2);
      ctx.restore();
      pushHistory();
      setTextInput('');
      return;
    }

    ctx?.restore();
    pushHistory();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex flex-col">
      {/* Top Toolbar */}
      <div className="bg-slate-900 border-b border-slate-800 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setTool('replace')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tool === 'replace'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            Smart Edit Text
          </button>
          <button
            onClick={() => setTool('text')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tool === 'text'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            Add Text
          </button>
          <button
            onClick={() => setTool('highlight')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tool === 'highlight'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Highlighter className="w-3.5 h-3.5" />
            Highlight
          </button>
          <button
            onClick={() => setTool('pen')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tool === 'pen'
                ? 'bg-cyan-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Pen className="w-3.5 h-3.5" />
            Draw
          </button>
          <button
            onClick={() => setTool('whiteout')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tool === 'whiteout'
                ? 'bg-white text-slate-900'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" />
            White-Out
          </button>

          {tool === 'text' && (
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Type text, then tap page..."
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white w-44 sm:w-56"
            />
          )}

          {(tool === 'text' || tool === 'pen') && (
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              title="Pick color"
              className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
            />
          )}

          {tool === 'text' && (
            <select
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="px-2 py-1.5 rounded-lg bg-slate-800 text-xs text-white border border-slate-700"
            >
              <option value={16}>Small</option>
              <option value={22}>Medium</option>
              <option value={32}>Large</option>
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleUndo}
            disabled={history.length <= 1}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo
          </button>
          <button
            onClick={onClose}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Cancel
          </button>
          <button
            onClick={() => {
              const canvas = canvasRef.current;
              if (!canvas) return;
              onApply(canvas.toDataURL('image/jpeg', 0.92));
            }}
            className="flex items-center gap-1 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Apply Edits
          </button>
        </div>
      </div>

      {/* Canvas Area */}
      <div className="flex-1 overflow-auto p-4 flex items-center justify-center">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="max-w-full max-h-[82vh] rounded-lg shadow-2xl bg-white touch-none cursor-crosshair"
        />
      </div>
    </div>
  );
};
