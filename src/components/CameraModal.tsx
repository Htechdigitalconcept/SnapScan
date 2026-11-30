import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, X, Image as ImageIcon, Zap } from 'lucide-react';

interface CameraModalProps {
  onCapture: (dataUrl: string) => void;
  onClose: () => void;
  onPickFiles: (files: FileList) => void;
}

export const CameraModal: React.FC<CameraModalProps> = ({
  onCapture,
  onClose,
  onPickFiles,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [error, setError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(true);
  const [showGrid, setShowGrid] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function startStream() {
      setIsStarting(true);
      setError(null);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }

      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Camera access is not available in this browser context.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1440 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setIsStarting(false);
      } catch (err: unknown) {
        if (!cancelled) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Camera permission denied or unavailable.';
          setError(msg);
          setIsStarting(false);
        }
      }
    }

    startStream();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [facingMode]);

  const handleShutter = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
    onCapture(dataUrl);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 py-3 bg-black/70 backdrop-blur-md border-b border-white/10">
        <button
          onClick={onClose}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-sm font-medium transition"
        >
          <X className="w-4 h-4" />
          Close
        </button>

        <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
          <Zap className="w-3.5 h-3.5" />
          AI Auto-Edge Ready
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowGrid((g) => !g)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
              showGrid ? 'bg-indigo-600 text-white' : 'bg-white/10 text-slate-300'
            }`}
          >
            Grid
          </button>
          <button
            onClick={() =>
              setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
            }
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition"
            title="Switch Camera"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Viewfinder */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden bg-slate-950">
        {error ? (
          <div className="max-w-md mx-auto p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center mx-auto">
              <Camera className="w-7 h-7 text-indigo-400" />
            </div>
            <h3 className="text-lg font-semibold">Camera Access Unavailable</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              {error} You can still take a photo or choose images directly using your device&apos;s native picker below!
            </p>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-semibold text-sm shadow-lg shadow-indigo-600/30 transition"
            >
              <ImageIcon className="w-4 h-4" />
              Take Photo / Choose Image
            </button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-contain"
            />
            {isStarting && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-950/80">
                <div className="text-sm text-slate-300 animate-pulse">
                  Starting high-resolution camera...
                </div>
              </div>
            )}

            {/* Document Framing Guide Overlay */}
            {showGrid && !isStarting && (
              <div className="pointer-events-none absolute inset-6 sm:inset-12 border-2 border-indigo-400/50 rounded-2xl flex items-center justify-center">
                <div className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-cyan-400 rounded-tl-lg" />
                <div className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-cyan-400 rounded-tr-lg" />
                <div className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-cyan-400 rounded-bl-lg" />
                <div className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-cyan-400 rounded-br-lg" />
                <span className="px-3 py-1 rounded-full bg-black/60 text-xs text-cyan-300 backdrop-blur-sm">
                  Align document inside frame
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Shutter Controls */}
      <div className="px-6 py-5 bg-black/85 border-t border-white/10 flex items-center justify-around max-w-xl mx-auto w-full">
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex flex-col items-center gap-1 text-xs text-slate-300 hover:text-white transition"
        >
          <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center">
            <ImageIcon className="w-5 h-5" />
          </div>
          Gallery
        </button>

        <button
          onClick={handleShutter}
          disabled={!!error || isStarting}
          className="w-18 h-18 rounded-full p-1.5 border-4 border-white disabled:opacity-40 active:scale-95 transition flex items-center justify-center"
          aria-label="Capture Document"
        >
          <div className="w-14 h-14 rounded-full bg-white hover:bg-indigo-100 transition" />
        </button>

        <div className="w-11 text-center text-[11px] text-slate-400">
          HD Scan
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onPickFiles(e.target.files);
            onClose();
          }
        }}
      />
    </div>
  );
};
