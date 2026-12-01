export interface Point {
  x: number; // Normalized 0..1 relative to original image width
  y: number; // Normalized 0..1 relative to original image height
}

export type FilterMode = 'original' | 'magic' | 'bw' | 'grayscale' | 'crisp';

export type ThemeMode = 'dark' | 'light';

export interface SmartEntity {
  type: 'email' | 'phone' | 'url' | 'date' | 'amount';
  value: string;
}

export interface SignaturePlacement {
  dataUrl: string; // Transparent PNG of signature
  x: number; // Normalized 0..1 center X on processed image
  y: number; // Normalized 0..1 center Y on processed image
  scale: number; // Relative width ratio (e.g. 0.15 .. 0.65)
}

export interface ScanPage {
  id: string;
  originalDataUrl: string;
  processedDataUrl: string;
  corners: [Point, Point, Point, Point]; // TL, TR, BR, BL
  filter: FilterMode;
  rotation: number; // 0, 90, 180, 270
  brightness: number; // -50 to +50
  contrast: number; // -50 to +50
  signature?: SignaturePlacement;
  ocrText: string;
  ocrConfidence?: number;
  ocrLang: string;
  isOcrRunning?: boolean;
  ocrStatusText?: string;
  ocrProgressPct?: number;
  entities: SmartEntity[];
  createdAt: number;
}

export interface ScanDocument {
  id: string;
  title: string;
  pages: ScanPage[];
  createdAt: number;
  updatedAt: number;
  tags: string[];
}

export const SUPPORTED_OCR_LANGS = [
  { code: 'eng', label: 'English' },
  { code: 'fra', label: 'French (Français)' },
  { code: 'spa', label: 'Spanish (Español)' },
  { code: 'deu', label: 'German (Deutsch)' },
  { code: 'por', label: 'Portuguese (Português)' },
  { code: 'ita', label: 'Italian (Italiano)' },
  { code: 'ara', label: 'Arabic (العربية)' },
  { code: 'hin', label: 'Hindi (हिन्दी)' },
  { code: 'chi_sim', label: 'Chinese Simplified' },
  { code: 'jpn', label: 'Japanese (日本語)' },
] as const;
