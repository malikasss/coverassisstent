export enum AspectRatio {
  SQUARE = '1:1',
  PORTRAIT = '3:4',
  LANDSCAPE = '4:3',
  STORY = '9:16',
  WIDESCREEN = '16:9',
  CINEMATIC = '21:9',
}

export enum ImageSize {
  SIZE_1K = '1K',
  SIZE_2K = '2K',
  SIZE_4K = '4K',
}

export type GradientType = 'linear' | 'radial';
export type TextBackdropType = 
  | 'none' | 'solid' | 'glass' | 'neon' | 'brush' | 'tape' | 'sketch' 
  | 'glitch-box' | 'comic' | 'gradient-pop' | 'marker' | 'paper' | 'custom'
  | 'chalkboard' | 'blueprint' | 'barcode' | 'wood-grain' | 'torn-paper';

export type TextEffect = 'none' | 'echo' | 'glitch' | 'shadow-3d' | 'gradient-gold' | 'gradient-sunset';

export type FontFamily = 
  | 'Inter' 
  | 'Playfair Display' 
  | 'Bebas Neue' 
  | 'Merriweather' 
  | 'Dancing Script' 
  | 'Montserrat' 
  | 'Poppins' 
  | 'Oswald'
  | 'Cinzel'
  | 'Anton'
  | 'Great Vibes'
  | 'Righteous'
  | 'Lato'
  | 'Amatic SC';

export type TextAlign = 'left' | 'center' | 'right';

export interface TextGradient {
    colors: string[];
    direction?: 'horizontal' | 'vertical';
}

export interface TextStyle {
  id: string; // Unique ID for keying
  startIndex: number;
  endIndex: number; // Exclusive
  color?: string;
  backgroundColor?: string;
  fontWeight?: 'normal' | 'bold';
  
  // Advanced Customization
  strokeColor?: string;
  shadowColor?: string;
  opacity?: number;
  gradient?: TextGradient;
}

export interface DesignState {
  mainImage: string | null; // base64
  backgroundImage: string | null; // base64
  textOverlay: string;
  generatedImage: string | null; // base64 result from AI
  
  // Composition
  mainImageScale: number; // 0.1 to 3
  mainImageX: number; // Offset X pixels
  mainImageY: number; // Offset Y pixels

  // Style properties
  brightness: number; // 0-200, default 100
  contrast: number;   // 0-200, default 100
  saturation: number; // 0-200, default 100
  sepia: number;      // 0-100, default 0
  hueRotate: number;  // 0-360, default 0

  roundedCorners: number; // 0-100 px
  backgroundBlur: number; // 0-50 px
  vignette: number; // 0-1 intensity
  
  // Global Gradient Overlay (Image)
  gradientType: GradientType;
  gradientStartColor: string; // Hex
  gradientEndColor: string; // Hex
  gradientAngle: number; // 0-360
  gradientOpacity: number; // 0-1
  
  // Typography - Global
  fontFamily: FontFamily;
  baseFontSize: number; // 8-200
  
  // Text Fill (Solid or Gradient)
  textFillType: 'solid' | 'linear' | 'radial';
  textColor: string; // Hex (used if solid)
  textGradientStartColor: string;
  textGradientEndColor: string;
  textGradientAngle: number;
  textOpacity: number; // 0-1
  
  textYOffset: number; // Vertical offset pixels
  textXOffset: number; // Horizontal offset pixels
  textAlign: TextAlign;
  letterSpacing: number; // px
  lineHeight: number; // multiplier
  
  // Typography - Advanced Detail
  textShadowColor: string;
  textShadowBlur: number;
  textShadowOffsetX: number;
  textShadowOffsetY: number;
  textShadowOpacity: number;

  textStrokeColor: string;
  textStrokeWidth: number;
  textStrokeOpacity: number;

  // Backdrop Advanced
  textBackdrop: TextBackdropType; // Presets or 'custom'
  textBackdropColor: string;
  textBackdropOpacity: number;
  textBackdropPadding: number;
  textBackdropCornerRadius: number;
  textBackdropGradientType: 'none' | 'linear' | 'radial';
  textBackdropGradientStart: string;
  textBackdropGradientEnd: string;
  textBackdropGradientAngle: number;

  textEffect: TextEffect;
  textStyles: TextStyle[]; // Per-character/range styling

  isProcessing: boolean;
  activeTab: 'compose' | 'generate' | 'analyze';
}

export interface AIRequestConfig {
  prompt: string;
  aspectRatio: AspectRatio;
  imageSize?: ImageSize;
}

export interface AnalysisResult {
  colors: string[];
  suggestions: string;
}