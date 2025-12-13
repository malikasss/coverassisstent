import React, { useState, useRef, useEffect } from 'react';
import CanvasPreview, { CanvasHandle } from './components/CanvasPreview';
import ImageUploader from './components/ImageUploader';
import { AspectRatio, ImageSize, AnalysisResult, GradientType, FontFamily, TextStyle, TextAlign, DesignState, TextBackdropType, TextEffect, TextGradient } from './types';
import { editImageWithAI, generateImageWithAI, analyzeImageContent } from './services/geminiService';
import useHistory from './hooks/useHistory';

interface CanvasState extends DesignState {}

// --- Color Utilities ---

const PRESET_COLORS = ['#FFFFFF', '#000000', '#EF4444', '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899'];

// Parse any CSS color to Hex + Alpha
const parseColor = (input: string) => {
    const div = document.createElement('div');
    div.style.color = input;
    document.body.appendChild(div);
    const computed = window.getComputedStyle(div).color;
    document.body.removeChild(div);
    
    // computed is usually "rgb(r, g, b)" or "rgba(r, g, b, a)"
    const match = computed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!match) return { hex: '#000000', alpha: 1 };
    
    const r = parseInt(match[1]);
    const g = parseInt(match[2]);
    const b = parseInt(match[3]);
    const a = match[4] !== undefined ? parseFloat(match[4]) : 1;
    
    const hex = "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase();
    return { hex, alpha: a };
};

// Recombine Hex + Alpha to RGBA string
const toRgbaString = (hex: string, alpha: number) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
};

// --- Reusable Control Components ---

const ColorPalette: React.FC<{ onSelect: (c: string) => void }> = ({ onSelect }) => (
    <div className="flex justify-between pt-3 border-t border-zinc-800 mt-3">
        {PRESET_COLORS.map(c => (
            <button 
                key={c}
                onClick={() => onSelect(c)}
                className="w-5 h-5 rounded-full border border-zinc-600 hover:scale-110 hover:border-white transition-all focus:outline-none shadow-sm"
                style={{ backgroundColor: c }}
                title={c}
            />
        ))}
    </div>
);

const SliderControl: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (val: number) => void;
  unit?: string;
  vertical?: boolean;
}> = ({ label, value, min, max, step = 1, onChange, unit = '', vertical = false }) => (
  <div className={`flex flex-col gap-1.5 ${vertical ? 'h-full' : ''}`}>
    <div className="flex justify-between items-center">
        <label className="text-xs text-zinc-400 font-medium truncate pr-2">{label}</label>
        <div className="flex items-center gap-1 bg-zinc-800 rounded px-1.5 py-0.5 border border-zinc-700">
            <input
                type="number"
                value={Number(value).toFixed(step < 1 ? 1 : 0)}
                min={min}
                max={max}
                step={step}
                onChange={(e) => {
                    let v = Number(e.target.value);
                    if (v < min) v = min;
                    if (v > max) v = max;
                    onChange(v);
                }}
                className="w-10 bg-transparent text-right text-[10px] text-zinc-200 outline-none appearance-none font-mono"
            />
            {unit && <span className="text-[9px] text-zinc-500 w-3 text-center">{unit}</span>}
        </div>
    </div>
    <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-indigo-500 h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer hover:bg-zinc-700 transition-colors"
    />
  </div>
);

const AdvancedColorPicker: React.FC<{
  color: string;
  opacity: number;
  onColorChange: (color: string) => void;
  onOpacityChange: (opacity: number) => void;
}> = ({ color, opacity, onColorChange, onOpacityChange }) => {
    const { hex: currentHex } = parseColor(color);

    return (
        <div className="space-y-3 bg-zinc-950/50 p-3 rounded-lg border border-zinc-800">
            <div className="flex gap-2 items-center">
                 <div className="flex-1 space-y-1">
                    <label className="text-[10px] text-zinc-500">Color</label>
                    <div className="flex items-center gap-2 bg-zinc-800 rounded border border-zinc-700 px-2 py-1">
                        <input type="color" value={currentHex} onChange={e => onColorChange(e.target.value)} className="w-5 h-5 rounded cursor-pointer border-0 p-0" />
                        <span className="text-xs font-mono text-zinc-300">{currentHex}</span>
                    </div>
                 </div>
                 <div className="flex-1 space-y-1">
                    <SliderControl label="Opacity" value={Math.round(opacity * 100)} min={0} max={100} onChange={v => onOpacityChange(v / 100)} unit="%" />
                 </div>
            </div>
            <ColorPalette onSelect={onColorChange} />
        </div>
    );
};

// --- Professional Gradient Editor ---
const GradientBuilder: React.FC<{
  startColor: string;
  endColor: string;
  angle: number;
  opacity: number;
  type: 'linear' | 'radial';
  onUpdate: (updates: Partial<{ startColor: string; endColor: string; angle: number; opacity: number; type: 'linear'|'radial' }>) => void;
}> = ({ startColor, endColor, angle, opacity, type, onUpdate }) => {
    const [activeStop, setActiveStop] = useState<'start' | 'end'>('start');
    
    // Parse the active color to separate Hex and Alpha
    const activeColorStr = activeStop === 'start' ? startColor : endColor;
    const { hex: activeHex, alpha: activeAlpha } = parseColor(activeColorStr);

    const handleStopColorChange = (newHex: string) => {
        const newRgba = toRgbaString(newHex, activeAlpha);
        onUpdate(activeStop === 'start' ? { startColor: newRgba } : { endColor: newRgba });
    };

    const handleStopOpacityChange = (newAlpha: number) => {
        const newRgba = toRgbaString(activeHex, newAlpha);
        onUpdate(activeStop === 'start' ? { startColor: newRgba } : { endColor: newRgba });
    };

    return (
        <div className="bg-zinc-900/50 p-3 rounded border border-zinc-800 space-y-4">
            {/* Visual Preview & Stop Selector */}
            <div className="space-y-2">
                <div className="flex justify-between text-[10px] text-zinc-500 uppercase tracking-wider font-semibold">
                    <span>Gradient Map</span>
                    <span>{activeStop === 'start' ? 'Editing Start' : 'Editing End'}</span>
                </div>
                
                {/* Checkerboard container for transparency preview */}
                <div className="h-12 w-full rounded-md border border-zinc-700 relative cursor-pointer shadow-inner overflow-hidden"
                     style={{ 
                         backgroundImage: 'linear-gradient(45deg, #27272a 25%, transparent 25%), linear-gradient(-45deg, #27272a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #27272a 75%), linear-gradient(-45deg, transparent 75%, #27272a 75%)',
                         backgroundSize: '10px 10px',
                         backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px' 
                     }}
                     onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const x = e.clientX - rect.left;
                        if (x < rect.width / 2) setActiveStop('start');
                        else setActiveStop('end');
                    }}
                >
                    <div className="absolute inset-0" style={{ background: `linear-gradient(to right, ${startColor}, ${endColor})` }} />

                    {/* Stop Indicators */}
                    <div 
                        onClick={(e) => { e.stopPropagation(); setActiveStop('start'); }}
                        className={`absolute top-0 bottom-0 left-0 w-8 border-r border-white/20 flex items-center justify-center transition-all ${activeStop === 'start' ? 'bg-black/40 ring-2 ring-indigo-500' : 'hover:bg-black/20'}`}
                    >
                        <div className="w-4 h-4 rounded-full border-2 border-white shadow-sm ring-1 ring-black/50" style={{ backgroundColor: startColor }}></div>
                    </div>
                    <div 
                        onClick={(e) => { e.stopPropagation(); setActiveStop('end'); }}
                        className={`absolute top-0 bottom-0 right-0 w-8 border-l border-white/20 flex items-center justify-center transition-all ${activeStop === 'end' ? 'bg-black/40 ring-2 ring-indigo-500' : 'hover:bg-black/20'}`}
                    >
                         <div className="w-4 h-4 rounded-full border-2 border-white shadow-sm ring-1 ring-black/50" style={{ backgroundColor: endColor }}></div>
                    </div>
                </div>
            </div>

            {/* Active Stop Editor */}
            <div className="space-y-2 bg-black/20 p-2 rounded border border-zinc-800/50">
                 <div className="flex justify-between items-center mb-2">
                    <label className="text-[10px] text-zinc-400 font-bold">Stop Color ({activeStop})</label>
                    <div className="flex items-center gap-2">
                         <input 
                            type="color" 
                            value={activeHex} 
                            onChange={(e) => handleStopColorChange(e.target.value)}
                            className="w-5 h-5 rounded cursor-pointer border-0 p-0" 
                        />
                    </div>
                 </div>
                 
                 <div className="grid grid-cols-1 gap-3">
                     <SliderControl 
                        label="Stop Opacity" 
                        value={Math.round(activeAlpha * 100)} 
                        min={0} max={100} 
                        onChange={(v) => handleStopOpacityChange(v / 100)} 
                        unit="%" 
                     />
                 </div>
                 
                 <ColorPalette onSelect={handleStopColorChange} />
            </div>

            {/* Global Gradient Controls */}
            <div className="space-y-3 pt-2 border-t border-zinc-800">
                <div className="flex gap-1">
                     <button onClick={() => onUpdate({ type: 'linear' })} className={`flex-1 text-[10px] py-1.5 rounded border border-transparent transition-all ${type === 'linear' ? 'bg-zinc-700 text-white border-zinc-600 shadow-sm' : 'bg-zinc-900 text-zinc-500 hover:bg-zinc-800'}`}>Linear</button>
                     <button onClick={() => onUpdate({ type: 'radial' })} className={`flex-1 text-[10px] py-1.5 rounded border border-transparent transition-all ${type === 'radial' ? 'bg-zinc-700 text-white border-zinc-600 shadow-sm' : 'bg-zinc-900 text-zinc-500 hover:bg-zinc-800'}`}>Radial</button>
                </div>

                {type === 'linear' && (
                    <div className="space-y-2">
                        <SliderControl label="Angle" value={angle} min={0} max={360} onChange={v => onUpdate({ angle: v })} unit="°" />
                        <div className="flex gap-1 justify-between px-1">
                             <button onClick={() => onUpdate({ angle: 0 })} className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400" title="Left to Right">➡️</button>
                             <button onClick={() => onUpdate({ angle: 180 })} className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400" title="Right to Left">⬅️</button>
                             <button onClick={() => onUpdate({ angle: 270 })} className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400" title="Top to Bottom">⬇️</button>
                             <button onClick={() => onUpdate({ angle: 90 })} className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400" title="Bottom to Top">⬆️</button>
                        </div>
                    </div>
                )}
                
                <div className="pt-2 border-t border-zinc-800/50">
                    <SliderControl label="Global Opacity" value={Math.round(opacity*100)} min={0} max={100} onChange={v => onUpdate({ opacity: v/100 })} unit="%" />
                </div>
                
                <button onClick={() => onUpdate({ startColor: endColor, endColor: startColor })} className="w-full text-[10px] py-1.5 rounded bg-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-700 border border-zinc-700 transition-colors">
                    Reverse Gradient Colors ⇄
                </button>
            </div>
        </div>
    );
};

// Expanded Font Options
const fontOptions: { label: string; value: FontFamily }[] = [
  { label: 'Inter', value: 'Inter' },
  { label: 'Montserrat', value: 'Montserrat' },
  { label: 'Poppins', value: 'Poppins' },
  { label: 'Lato', value: 'Lato' },
  { label: 'Merriweather', value: 'Merriweather' },
  { label: 'Playfair', value: 'Playfair Display' },
  { label: 'Bebas Neue', value: 'Bebas Neue' },
  { label: 'Oswald', value: 'Oswald' },
  { label: 'Anton', value: 'Anton' },
  { label: 'Righteous', value: 'Righteous' },
  { label: 'Cinzel', value: 'Cinzel' },
  { label: 'Dancing', value: 'Dancing Script' },
  { label: 'Great Vibes', value: 'Great Vibes' },
  { label: 'Amatic SC', value: 'Amatic SC' },
];

const DEFAULT_STATE: CanvasState = {
    mainImage: null,
    backgroundImage: null,
    textOverlay: '',
    generatedImage: null,
    
    mainImageScale: 1,
    mainImageX: 0,
    mainImageY: 0,
    
    brightness: 100,
    contrast: 100,
    saturation: 100,
    sepia: 0,
    hueRotate: 0,
    
    roundedCorners: 0,
    vignette: 0,
    backgroundBlur: 0,
    
    gradientType: 'linear',
    gradientStartColor: 'rgba(0,0,0,0)', // Transparent start by default
    gradientEndColor: 'rgba(0,0,0,1)',   // Black end by default
    gradientAngle: 270,                  // Top to bottom
    gradientOpacity: 0.5,
    
    fontFamily: 'Montserrat', 
    baseFontSize: 48,
    
    textFillType: 'solid',
    textColor: '#FFFFFF',
    textGradientStartColor: '#FFFFFF',
    textGradientEndColor: '#000000',
    textGradientAngle: 90,
    textOpacity: 1,
    
    textYOffset: 0,
    textXOffset: 0,
    textAlign: 'center',
    letterSpacing: 0,
    lineHeight: 1.2,
    
    textShadowColor: '#000000',
    textShadowBlur: 0,
    textShadowOffsetX: 4,
    textShadowOffsetY: 4,
    textShadowOpacity: 0.5,

    textStrokeColor: '#000000',
    textStrokeWidth: 0,
    textStrokeOpacity: 1,

    textBackdrop: 'none',
    textBackdropColor: '#000000',
    textBackdropOpacity: 1,
    textBackdropPadding: 10,
    textBackdropCornerRadius: 4,
    textBackdropGradientType: 'none',
    textBackdropGradientStart: '#FF0080',
    textBackdropGradientEnd: '#7928CA',
    textBackdropGradientAngle: 90,

    textEffect: 'none',
    textStyles: [],

    isProcessing: false,
    activeTab: 'compose'
};

const loadSavedState = (): CanvasState => {
    try {
        const saved = localStorage.getItem('gem-bot-project');
        if (saved) {
            const parsed = JSON.parse(saved);
            return { ...DEFAULT_STATE, ...parsed };
        }
    } catch (e) {
        console.error("Failed to load saved project", e);
    }
    return DEFAULT_STATE;
};

const App: React.FC = () => {
  const [initialState] = useState(loadSavedState);
  const { state, pushState, undo, redo, canUndo, canRedo } = useHistory<CanvasState>(initialState);

  const [localText, setLocalText] = useState(state.textOverlay);
  const [textDragOffsets, setTextDragOffsets] = useState<{x: number, y: number} | null>(null);
  const [imageDragOffsets, setImageDragOffsets] = useState<{x: number, y: number} | null>(null);
  
  // Tab State for Text Design
  const [textDesignTab, setTextDesignTab] = useState<'fill' | 'backdrop' | 'stroke' | 'shadow'>('fill');

  useEffect(() => {
    setLocalText(state.textOverlay);
  }, [state.textOverlay]);

  const [activeTab, setActiveTab] = useState<'compose' | 'generate'>('compose');
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  
  const [aiPrompt, setAiPrompt] = useState('');

  const canvasRef = useRef<CanvasHandle>(null);

  const handleSaveProject = () => {
      try {
          localStorage.setItem('gem-bot-project', JSON.stringify(state));
          setStatusMessage('Project Saved!');
          setTimeout(() => setStatusMessage(''), 3000);
      } catch (e) {
          setStatusMessage('Save Failed');
      }
  };

  const handleTextBlur = () => {
    if (localText !== state.textOverlay) {
      pushState({ ...state, textOverlay: localText });
    }
  };

  const handleMainImageChange = (base64: string) => {
    const img = new Image();
    img.src = base64;
    img.onload = () => {
      const shouldRound = img.width >= img.height;
      pushState({ 
        ...state, 
        mainImage: base64,
        roundedCorners: shouldRound ? 20 : 0,
        mainImageScale: 1,
        mainImageX: 0,
        mainImageY: 0
      });
    };
  };

  const updateState = (key: keyof CanvasState, value: any) => {
    pushState({ ...state, [key]: value });
  };

  // Text Dragging
  const handleTextDragStart = () => setTextDragOffsets({ x: state.textXOffset, y: state.textYOffset });
  const handleTextDrag = (dx: number, dy: number) => setTextDragOffsets(prev => prev ? { x: prev.x + dx, y: prev.y + dy } : null);
  const handleTextDragEnd = () => {
      if (textDragOffsets) {
          pushState({ ...state, textXOffset: textDragOffsets.x, textYOffset: textDragOffsets.y });
          setTextDragOffsets(null);
      }
  };

  // Main Image Dragging
  const handleMainImageDragStart = () => setImageDragOffsets({ x: state.mainImageX, y: state.mainImageY });
  const handleMainImageDrag = (dx: number, dy: number) => setImageDragOffsets(prev => prev ? { x: prev.x + dx, y: prev.y + dy } : null);
  const handleMainImageDragEnd = () => {
      if (imageDragOffsets) {
          pushState({ ...state, mainImageX: imageDragOffsets.x, mainImageY: imageDragOffsets.y });
          setImageDragOffsets(null);
      }
  };

  const downloadImage = () => {
    const link = document.createElement('a');
    link.download = `gem-bot-story-${Date.now()}.png`;
    if (state.generatedImage) link.href = state.generatedImage;
    else if (canvasRef.current) link.href = canvasRef.current.getSnapshot();
    else return;
    link.click();
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-200 flex flex-col md:flex-row font-sans selection:bg-indigo-500 selection:text-white">
      
      {/* Sidebar Controls */}
      <div className="w-full md:w-96 bg-zinc-900 border-r border-zinc-800 flex flex-col h-screen overflow-y-auto z-10 shadow-xl scrollbar-thin scrollbar-thumb-zinc-700">
        <div className="p-5 border-b border-zinc-800">
          <h1 className="text-xl font-display font-bold text-indigo-400">Instagram Cover AI</h1>
        </div>

        <div className="flex border-b border-zinc-800">
          <button onClick={() => setActiveTab('compose')} className={`flex-1 py-3 text-sm font-medium ${activeTab === 'compose' ? 'bg-zinc-800 text-white border-b-2 border-indigo-500' : 'text-zinc-500'}`}>Design</button>
          <button onClick={() => setActiveTab('generate')} className={`flex-1 py-3 text-sm font-medium ${activeTab === 'generate' ? 'bg-zinc-800 text-white border-b-2 border-indigo-500' : 'text-zinc-500'}`}>Generate</button>
        </div>

        <div className="p-5 space-y-8 pb-20">
          
          {activeTab === 'compose' && (
            <>
              {/* Assets Section */}
              <div className="space-y-3">
                <ImageUploader label="Cover Image" currentImage={state.mainImage} onImageSelected={handleMainImageChange} />
              </div>

              {/* Text Layout */}
              <div className="space-y-4 pt-4 border-t border-zinc-800">
                <div className="flex justify-between items-center">
                    <h3 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Typography</h3>
                </div>
                
                <textarea 
                    value={localText}
                    onChange={(e) => setLocalText(e.target.value)}
                    onBlur={handleTextBlur}
                    placeholder="Enter text..."
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-md p-3 text-sm focus:border-indigo-500 outline-none resize-none h-20 font-sans"
                  />

                <div className="space-y-2">
                   <span className="text-xs text-zinc-400">Font Family</span>
                   <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                      {fontOptions.map(f => (
                          <button
                            key={f.value}
                            onClick={() => updateState('fontFamily', f.value)}
                            className={`p-2 text-xs border rounded transition-all text-center truncate ${state.fontFamily === f.value ? 'bg-indigo-600 border-indigo-500 text-white shadow-md' : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700'}`}
                          >
                             <span style={{ fontFamily: f.value }}>{f.label}</span>
                          </button>
                      ))}
                   </div>
                </div>

                <div className="flex bg-zinc-800 rounded border border-zinc-700">
                   {['left', 'center', 'right'].map((align) => (
                       <button key={align} onClick={() => updateState('textAlign', align)} className={`flex-1 text-xs capitalize py-1.5 ${state.textAlign === align ? 'bg-zinc-600 text-white' : 'text-zinc-400'}`}>{align[0].toUpperCase()}</button>
                   ))}
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <SliderControl label="Size" value={state.baseFontSize} min={8} max={200} onChange={v => updateState('baseFontSize', v)} unit="px" />
                    <SliderControl label="Line" value={state.lineHeight} min={0.5} max={3} step={0.1} onChange={v => updateState('lineHeight', v)} unit="em" />
                    <SliderControl label="Space" value={state.letterSpacing} min={-5} max={50} onChange={v => updateState('letterSpacing', v)} unit="px" />
                </div>
              </div>

              {/* Advanced Text Styling Tabs */}
              <div className="space-y-4 pt-4 border-t border-zinc-800">
                  <div className="flex bg-zinc-950 rounded-lg p-1 border border-zinc-800">
                      {(['fill', 'backdrop', 'stroke', 'shadow'] as const).map(tab => (
                          <button 
                            key={tab} 
                            onClick={() => setTextDesignTab(tab)}
                            className={`flex-1 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${textDesignTab === tab ? 'bg-zinc-800 text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-300'}`}
                          >
                              {tab}
                          </button>
                      ))}
                  </div>

                  {/* FILL TAB (SOLID / GRADIENT) */}
                  {textDesignTab === 'fill' && (
                      <div className="space-y-3">
                         <div className="flex justify-between items-center">
                              <label className="text-xs text-zinc-400">Fill Type</label>
                              <div className="flex gap-2">
                                  <button onClick={() => updateState('textFillType', 'solid')} className={`text-[10px] px-2 py-0.5 rounded ${state.textFillType === 'solid' ? 'bg-indigo-600 text-white' : 'bg-zinc-800'}`}>Solid</button>
                                  <button onClick={() => updateState('textFillType', 'linear')} className={`text-[10px] px-2 py-0.5 rounded ${state.textFillType === 'linear' ? 'bg-indigo-600 text-white' : 'bg-zinc-800'}`}>Linear</button>
                                  <button onClick={() => updateState('textFillType', 'radial')} className={`text-[10px] px-2 py-0.5 rounded ${state.textFillType === 'radial' ? 'bg-indigo-600 text-white' : 'bg-zinc-800'}`}>Radial</button>
                              </div>
                         </div>
                         
                         {state.textFillType === 'solid' ? (
                              <AdvancedColorPicker 
                                color={state.textColor} 
                                opacity={state.textOpacity} 
                                onColorChange={c => updateState('textColor', c)} 
                                onOpacityChange={o => updateState('textOpacity', o)} 
                              />
                         ) : (
                              <GradientBuilder
                                startColor={state.textGradientStartColor}
                                endColor={state.textGradientEndColor}
                                angle={state.textGradientAngle}
                                opacity={state.textOpacity}
                                type={state.textFillType === 'linear' ? 'linear' : 'radial'} 
                                onUpdate={(up) => {
                                    if(up.startColor) updateState('textGradientStartColor', up.startColor);
                                    if(up.endColor) updateState('textGradientEndColor', up.endColor);
                                    if(up.angle !== undefined) updateState('textGradientAngle', up.angle);
                                    if(up.opacity !== undefined) updateState('textOpacity', up.opacity);
                                    if(up.type && up.type !== state.textFillType) updateState('textFillType', up.type);
                                }}
                              />
                         )}
                      </div>
                  )}

                  {/* BACKDROP TAB */}
                  {textDesignTab === 'backdrop' && (
                      <div className="space-y-4">
                          <div className="flex justify-between items-center">
                              <label className="text-xs text-zinc-400">Backdrop Type</label>
                              <select 
                                value={state.textBackdrop} 
                                onChange={(e) => {
                                    const val = e.target.value as TextBackdropType;
                                    updateState('textBackdrop', val);
                                }}
                                className="bg-zinc-800 text-xs px-2 py-1 rounded border border-zinc-700 outline-none w-32"
                              >
                                  <option value="none">None</option>
                                  <optgroup label="Basic">
                                    <option value="custom">Custom Color</option>
                                  </optgroup>
                                  <optgroup label="Textures">
                                    <option value="chalkboard">Chalkboard</option>
                                    <option value="blueprint">Blueprint</option>
                                    <option value="barcode">Barcode</option>
                                    <option value="wood-grain">Wood Grain</option>
                                    <option value="torn-paper">Torn Paper</option>
                                  </optgroup>
                                  <optgroup label="Artistic">
                                    <option value="brush">Brush</option>
                                    <option value="tape">Tape</option>
                                    <option value="neon">Neon</option>
                                    <option value="marker">Marker</option>
                                    <option value="sketch">Sketch</option>
                                    <option value="comic">Comic</option>
                                  </optgroup>
                              </select>
                          </div>
                          
                          {state.textBackdrop !== 'none' && (
                              <>
                                  <div className="bg-zinc-900/50 p-3 rounded border border-zinc-800 space-y-3">
                                      <div className="flex justify-between items-center">
                                          <span className="text-[10px] text-zinc-500 uppercase tracking-wider">Fill Style</span>
                                          <div className="flex gap-2">
                                              <button onClick={() => updateState('textBackdropGradientType', 'none')} className={`text-[10px] px-2 py-0.5 rounded ${state.textBackdropGradientType === 'none' ? 'bg-indigo-600 text-white' : 'bg-zinc-800'}`}>Solid</button>
                                              <button onClick={() => updateState('textBackdropGradientType', 'linear')} className={`text-[10px] px-2 py-0.5 rounded ${state.textBackdropGradientType === 'linear' ? 'bg-indigo-600 text-white' : 'bg-zinc-800'}`}>Linear</button>
                                              <button onClick={() => updateState('textBackdropGradientType', 'radial')} className={`text-[10px] px-2 py-0.5 rounded ${state.textBackdropGradientType === 'radial' ? 'bg-indigo-600 text-white' : 'bg-zinc-800'}`}>Radial</button>
                                          </div>
                                      </div>
                                      
                                      {state.textBackdropGradientType === 'none' ? (
                                         <AdvancedColorPicker 
                                            color={state.textBackdropColor} 
                                            opacity={state.textBackdropOpacity} 
                                            onColorChange={c => updateState('textBackdropColor', c)} 
                                            onOpacityChange={o => updateState('textBackdropOpacity', o)} 
                                         />
                                      ) : (
                                          <GradientBuilder
                                            startColor={state.textBackdropGradientStart}
                                            endColor={state.textBackdropGradientEnd}
                                            angle={state.textBackdropGradientAngle}
                                            opacity={state.textBackdropOpacity}
                                            type={state.textBackdropGradientType === 'linear' ? 'linear' : 'radial'} 
                                            onUpdate={(up) => {
                                                if(up.startColor) updateState('textBackdropGradientStart', up.startColor);
                                                if(up.endColor) updateState('textBackdropGradientEnd', up.endColor);
                                                if(up.angle !== undefined) updateState('textBackdropGradientAngle', up.angle);
                                                if(up.opacity !== undefined) updateState('textBackdropOpacity', up.opacity);
                                                if(up.type && up.type !== state.textBackdropGradientType) updateState('textBackdropGradientType', up.type);
                                            }}
                                          />
                                      )}
                                  </div>

                                  <div className="grid grid-cols-2 gap-3">
                                      <SliderControl label="Padding" value={state.textBackdropPadding} min={0} max={50} onChange={v => updateState('textBackdropPadding', v)} unit="px" />
                                      <SliderControl label="Radius" value={state.textBackdropCornerRadius} min={0} max={50} onChange={v => updateState('textBackdropCornerRadius', v)} unit="px" />
                                  </div>
                              </>
                          )}
                      </div>
                  )}

                  {/* STROKE TAB */}
                  {textDesignTab === 'stroke' && (
                       <div className="space-y-4">
                           <AdvancedColorPicker 
                                color={state.textStrokeColor} 
                                opacity={state.textStrokeOpacity} 
                                onColorChange={c => updateState('textStrokeColor', c)} 
                                onOpacityChange={o => updateState('textStrokeOpacity', o)} 
                           />
                           <SliderControl label="Width" value={state.textStrokeWidth} min={0} max={10} step={0.5} onChange={v => updateState('textStrokeWidth', v)} unit="px" />
                       </div>
                  )}

                  {/* SHADOW TAB */}
                  {textDesignTab === 'shadow' && (
                       <div className="space-y-4">
                           <AdvancedColorPicker 
                                color={state.textShadowColor} 
                                opacity={state.textShadowOpacity} 
                                onColorChange={c => updateState('textShadowColor', c)} 
                                onOpacityChange={o => updateState('textShadowOpacity', o)} 
                           />
                           <SliderControl label="Blur" value={state.textShadowBlur} min={0} max={50} onChange={v => updateState('textShadowBlur', v)} unit="px" />
                           <div className="grid grid-cols-2 gap-3">
                               <SliderControl label="Offset X" value={state.textShadowOffsetX} min={-50} max={50} onChange={v => updateState('textShadowOffsetX', v)} unit="px" />
                               <SliderControl label="Offset Y" value={state.textShadowOffsetY} min={-50} max={50} onChange={v => updateState('textShadowOffsetY', v)} unit="px" />
                           </div>
                       </div>
                  )}
              </div>

              {/* Global Image Styles */}
              <div className="space-y-4 pt-4 border-t border-zinc-800">
                  <h3 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Image Styles</h3>
                  
                  {/* Image Gradient Overlay */}
                  <div className="bg-zinc-900 rounded-lg p-3 border border-zinc-800 space-y-3">
                      <div className="flex justify-between items-center">
                          <span className="text-xs text-zinc-400">Gradient Overlay</span>
                          <div className="flex gap-2">
                             <button onClick={() => updateState('gradientOpacity', state.gradientOpacity > 0 ? 0 : 0.5)} className={`text-[10px] px-2 py-0.5 rounded ${state.gradientOpacity > 0 ? 'bg-indigo-600 text-white' : 'bg-zinc-700'}`}>
                                 {state.gradientOpacity > 0 ? 'On' : 'Off'}
                             </button>
                          </div>
                      </div>
                      
                      {state.gradientOpacity > 0 && (
                          <GradientBuilder
                            startColor={state.gradientStartColor}
                            endColor={state.gradientEndColor}
                            angle={state.gradientAngle}
                            opacity={state.gradientOpacity}
                            type={state.gradientType}
                            onUpdate={(up) => {
                                if(up.startColor) updateState('gradientStartColor', up.startColor);
                                if(up.endColor) updateState('gradientEndColor', up.endColor);
                                if(up.angle !== undefined) updateState('gradientAngle', up.angle);
                                if(up.opacity !== undefined) updateState('gradientOpacity', up.opacity);
                                if(up.type) updateState('gradientType', up.type);
                            }}
                          />
                      )}
                  </div>

                  <div className="space-y-3 px-1">
                    <SliderControl label="Brightness" value={state.brightness} min={0} max={200} onChange={v => updateState('brightness', v)} unit="%" />
                    <SliderControl label="Contrast" value={state.contrast} min={0} max={200} onChange={v => updateState('contrast', v)} unit="%" />
                    <SliderControl label="Vignette" value={state.vignette} min={0} max={1} step={0.05} onChange={v => updateState('vignette', v)} />
                    <SliderControl label="Corner Radius" value={state.roundedCorners} min={0} max={100} onChange={v => updateState('roundedCorners', v)} unit="px" />
                  </div>
              </div>

            </>
          )}

          {/* GENERATE TAB */}
          {activeTab === 'generate' && (
             <div className="space-y-6">
               <h3 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Generation Settings</h3>
               <textarea value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} className="w-full bg-zinc-950 border border-zinc-700 rounded-md p-3 text-sm h-32 resize-none" placeholder="Describe image..." />
               <button onClick={() => {}} disabled={isLoading} className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-md text-sm">Generate Asset</button>
             </div>
          )}

        </div>
      </div>

      {/* Main Workspace */}
      <div className="flex-1 bg-black flex flex-col relative overflow-hidden">
        {/* Toolbar */}
        <div className="h-14 border-b border-zinc-800 flex items-center justify-between px-6 bg-zinc-950/80 backdrop-blur-md z-10">
           <div className="text-xs text-zinc-500">{statusMessage}</div>
           <div className="flex gap-3">
              <button onClick={undo} disabled={!canUndo} className="p-2 hover:bg-zinc-800 rounded-full disabled:opacity-30"><svg className="w-4 h-4 text-zinc-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg></button>
              <button onClick={redo} disabled={!canRedo} className="p-2 hover:bg-zinc-800 rounded-full disabled:opacity-30"><svg className="w-4 h-4 text-zinc-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg></button>
              <div className="w-px h-6 bg-zinc-800 mx-1"></div>
              <button onClick={handleSaveProject} className="px-4 py-1.5 rounded-full bg-zinc-800 text-zinc-200 border border-zinc-700 text-xs hover:bg-zinc-700">Save</button>
              <button onClick={downloadImage} className="px-4 py-1.5 rounded-full bg-indigo-600 text-white text-xs hover:bg-indigo-500 shadow-lg shadow-indigo-900/30">Export</button>
           </div>
        </div>

        {/* Canvas Area */}
        <div className="flex-1 flex items-center justify-center p-8 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-zinc-900 to-black">
           <CanvasPreview 
              ref={canvasRef}
              width={360} height={640}
              {...state}
              textXOffset={textDragOffsets ? textDragOffsets.x : state.textXOffset}
              textYOffset={textDragOffsets ? textDragOffsets.y : state.textYOffset}
              mainImageX={imageDragOffsets ? imageDragOffsets.x : state.mainImageX}
              mainImageY={imageDragOffsets ? imageDragOffsets.y : state.mainImageY}
              onTextDragStart={handleTextDragStart} onTextDrag={handleTextDrag} onTextDragEnd={handleTextDragEnd}
              onMainImageDragStart={handleMainImageDragStart} onMainImageDrag={handleMainImageDrag} onMainImageDragEnd={handleMainImageDragEnd}
            />
        </div>
      </div>
    </div>
  );
};

export default App;