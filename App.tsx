import React, { useState, useRef, useEffect } from 'react';
import CanvasPreview, { CanvasHandle } from './components/CanvasPreview';
import ImageUploader from './components/ImageUploader';
import { AspectRatio, ImageSize, AnalysisResult, GradientType, FontFamily, TextStyle, TextAlign, DesignState, TextBackdropType, TextEffect, TextGradient } from './types';
import { editImageWithAI, generateImageWithAI, analyzeImageContent } from './services/geminiService';
import useHistory from './hooks/useHistory';

interface CanvasState extends DesignState {}

// --- Reusable Control Components ---

const SliderControl: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (val: number) => void;
  unit?: string;
}> = ({ label, value, min, max, step = 1, onChange, unit = '' }) => (
  <div className="flex flex-col gap-1.5">
    <div className="flex justify-between items-center">
        <label className="text-xs text-zinc-400 font-medium">{label}</label>
        <div className="flex items-center gap-1 bg-zinc-800 rounded px-1.5 py-0.5 border border-zinc-700">
            <input
                type="number"
                value={value}
                min={min}
                max={max}
                step={step}
                onChange={(e) => {
                    let v = Number(e.target.value);
                    if (v < min) v = min;
                    if (v > max) v = max;
                    onChange(v);
                }}
                className="w-12 bg-transparent text-right text-xs text-zinc-200 outline-none appearance-none"
            />
            <span className="text-[10px] text-zinc-500 w-4 text-center">{unit}</span>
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

// Helper to convert Hex to RGB
const hexToRgb = (hex: string) => {
  const bigint = parseInt(hex.slice(1), 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return { r, g, b };
};

// Helper to convert RGB to Hex
const rgbToHex = (r: number, g: number, b: number) => {
  return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase();
};

const RGBColorTuner: React.FC<{
  color: string;
  onChange: (color: string) => void;
  label?: string;
}> = ({ color, onChange, label }) => {
    const { r, g, b } = hexToRgb(color.match(/^#[0-9A-F]{6}$/i) ? color : '#000000');
    
    const update = (key: 'r' | 'g' | 'b', val: number) => {
        const newR = key === 'r' ? val : r;
        const newG = key === 'g' ? val : g;
        const newB = key === 'b' ? val : b;
        onChange(rgbToHex(newR, newG, newB));
    };

    return (
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-3">
            {label && <div className="text-xs font-semibold text-zinc-400 mb-2">{label}</div>}
            <div className="flex gap-2 mb-2">
                <input type="color" value={color} onChange={e => onChange(e.target.value)} className="w-8 h-8 rounded cursor-pointer border-0" />
                <input type="text" value={color} onChange={e => onChange(e.target.value)} className="bg-zinc-800 border border-zinc-700 text-xs rounded px-2 w-20 text-zinc-300 uppercase" maxLength={7} />
            </div>
            <SliderControl label="Red" value={r} min={0} max={255} onChange={v => update('r', v)} />
            <SliderControl label="Green" value={g} min={0} max={255} onChange={v => update('g', v)} />
            <SliderControl label="Blue" value={b} min={0} max={255} onChange={v => update('b', v)} />
        </div>
    );
};

// Expanded Font Options
const fontOptions: { label: string; value: FontFamily; category: string }[] = [
  // Sans-Serif
  { label: 'Inter', value: 'Inter', category: 'Sans' },
  { label: 'Montserrat', value: 'Montserrat', category: 'Sans' },
  { label: 'Poppins', value: 'Poppins', category: 'Sans' },
  { label: 'Lato', value: 'Lato', category: 'Sans' },
  // Serif
  { label: 'Merriweather', value: 'Merriweather', category: 'Serif' },
  { label: 'Playfair', value: 'Playfair Display', category: 'Serif' },
  // Display / Bold
  { label: 'Bebas Neue', value: 'Bebas Neue', category: 'Display' },
  { label: 'Oswald', value: 'Oswald', category: 'Display' },
  { label: 'Anton', value: 'Anton', category: 'Display' },
  { label: 'Righteous', value: 'Righteous', category: 'Display' },
  { label: 'Cinzel', value: 'Cinzel', category: 'Display' },
  // Script / Handwritten
  { label: 'Dancing Script', value: 'Dancing Script', category: 'Script' },
  { label: 'Great Vibes', value: 'Great Vibes', category: 'Script' },
  { label: 'Amatic SC', value: 'Amatic SC', category: 'Handwritten' },
];

const colorOptions = [
    '#FFFFFF', '#000000', '#EF4444', '#F97316', '#EAB308', 
    '#22C55E', '#06B6D4', '#3B82F6', '#8B5CF6', '#EC4899', 
    '#71717A', '#78350F'
];

const gradientPresets: { label: string; colors: string[] }[] = [
    { label: 'Sunset', colors: ['#F59E0B', '#EF4444', '#8B5CF6'] },
    { label: 'Ocean', colors: ['#06B6D4', '#3B82F6', '#1E40AF'] },
    { label: 'Forest', colors: ['#D9F99D', '#22C55E', '#14532D'] },
    { label: 'Royal', colors: ['#F472B6', '#8B5CF6', '#4C1D95'] },
    { label: 'Fire', colors: ['#FDE047', '#F97316', '#DC2626'] },
    { label: 'Metal', colors: ['#F3F4F6', '#9CA3AF', '#4B5563'] }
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
    gradientStartColor: '#000000',
    gradientEndColor: '#000000',
    gradientAngle: 180,
    gradientOpacity: 0.5,
    
    fontFamily: 'Montserrat', 
    baseFontSize: 48,
    textColor: '#FFFFFF',
    textYOffset: 0,
    textXOffset: 0,
    textAlign: 'center',
    letterSpacing: 0,
    lineHeight: 1.2,
    
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowBlur: 12,
    textStrokeColor: '#000000',
    textStrokeWidth: 0,
    textBackdrop: 'none',
    textEffect: 'none',
    textStyles: [],

    isProcessing: false,
    activeTab: 'compose'
};

// Helper to shift styles when text changes (Diffing)
function adjustStyles(oldText: string, newText: string, styles: TextStyle[]): TextStyle[] {
  if (oldText === newText) return styles;

  // 1. Find Common Prefix
  let start = 0;
  while (
    start < oldText.length && 
    start < newText.length && 
    oldText[start] === newText[start]
  ) {
    start++;
  }

  // 2. Find Common Suffix (bounded by start)
  let endOld = oldText.length;
  let endNew = newText.length;
  while (
    endOld > start && 
    endNew > start && 
    oldText[endOld - 1] === newText[endNew - 1]
  ) {
    endOld--;
    endNew--;
  }

  const lengthChange = newText.length - oldText.length;

  return styles
    .map(style => {
      if (style.endIndex <= start) {
        return style;
      }
      if (style.startIndex >= endOld) {
        return {
          ...style,
          startIndex: style.startIndex + lengthChange,
          endIndex: style.endIndex + lengthChange
        };
      }
      return null;
    })
    .filter((s): s is TextStyle => s !== null);
}

// Load state safely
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
  
  const [selectionRange, setSelectionRange] = useState<{start: number, end: number} | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);

  // Toggle for advanced color tuner visibility
  const [showColorTuner, setShowColorTuner] = useState(false);

  useEffect(() => {
    setLocalText(state.textOverlay);
  }, [state.textOverlay]);

  const [activeTab, setActiveTab] = useState<'compose' | 'generate'>('compose');
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  
  const [aiPrompt, setAiPrompt] = useState('');
  const [selectedAspectRatio, setSelectedAspectRatio] = useState<AspectRatio>(AspectRatio.STORY);
  const [selectedSize, setSelectedSize] = useState<ImageSize>(ImageSize.SIZE_1K);
  
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);

  const canvasRef = useRef<CanvasHandle>(null);

  const handleSaveProject = () => {
      try {
          localStorage.setItem('gem-bot-project', JSON.stringify(state));
          setStatusMessage('Project Saved!');
          setTimeout(() => setStatusMessage(''), 3000);
      } catch (e) {
          console.error("Save failed", e);
          setStatusMessage('Save Failed (Storage Full?)');
      }
  };

  const handleTextBlur = () => {
    if (localText !== state.textOverlay) {
      const adjustedStyles = adjustStyles(state.textOverlay, localText, state.textStyles);
      pushState({ 
        ...state, 
        textOverlay: localText,
        textStyles: adjustedStyles
      });
    }
  };

  const handleTextSelect = () => {
     if (textAreaRef.current) {
         const start = textAreaRef.current.selectionStart;
         const end = textAreaRef.current.selectionEnd;
         if (start !== end) {
             setSelectionRange({ start, end });
         } else {
             setSelectionRange(null);
         }
     }
  };

  const applyStyleToSelection = (styleType: 'color' | 'bg' | 'bold' | 'stroke' | 'shadow' | 'opacity' | 'gradient', value: any) => {
      if (!selectionRange) return;
      
      const newStyle: TextStyle = {
          id: Date.now().toString(),
          startIndex: selectionRange.start,
          endIndex: selectionRange.end,
      };

      if (styleType === 'color') { newStyle.color = value; newStyle.gradient = undefined; }
      if (styleType === 'bg') newStyle.backgroundColor = value;
      if (styleType === 'bold') newStyle.fontWeight = 'bold';
      if (styleType === 'stroke') newStyle.strokeColor = value;
      if (styleType === 'shadow') newStyle.shadowColor = value;
      if (styleType === 'opacity') newStyle.opacity = value;
      if (styleType === 'gradient') { newStyle.gradient = { colors: value }; newStyle.color = undefined; }
      
      pushState({ ...state, textStyles: [...state.textStyles, newStyle] });
  };
  
  const clearSelectionStyles = () => {
      if (!selectionRange) return;
      const cleanedStyles = state.textStyles.filter(s => 
          !(s.startIndex < selectionRange.end && s.endIndex > selectionRange.start)
      );
      pushState({ ...state, textStyles: cleanedStyles });
  };

  const handleMainImageChange = (base64: string) => {
    const img = new Image();
    img.src = base64;
    img.onload = () => {
      const shouldRound = img.width >= img.height;
      pushState({ 
        ...state, 
        mainImage: base64,
        // Reset corner radius to default 0 or modest value if desired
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

  const handleFontChange = (font: FontFamily) => updateState('fontFamily', font);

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

  const handleAnalysis = async () => {
    if (!state.mainImage) return;
    setIsLoading(true);
    setStatusMessage('Analyzing...');
    try {
      const result = await analyzeImageContent(state.mainImage);
      setAnalysisResult({ colors: result.colors, suggestions: result.suggestions });
    } catch (e) {
      console.error(e);
      setStatusMessage('Analysis failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAIEdit = async () => {
    const canvasSnapshot = canvasRef.current?.getSnapshot();
    if (!canvasSnapshot || !aiPrompt) return;
    setIsLoading(true);
    setStatusMessage('Applying Magic Edit...');
    try {
      const result = await editImageWithAI(canvasSnapshot, aiPrompt);
      pushState({ ...state, generatedImage: result });
      setStatusMessage('Done!');
    } catch (e) {
      console.error(e);
      setStatusMessage('Edit failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerate = async () => {
    if (!aiPrompt) return;
    setIsLoading(true);
    setStatusMessage('Generating...');
    try {
      const result = await generateImageWithAI(aiPrompt, selectedAspectRatio, selectedSize);
      pushState({ ...state, generatedImage: result }); 
      setStatusMessage('Generation complete.');
    } catch (e) {
      console.error(e);
      setStatusMessage('Generation failed.');
    } finally {
      setIsLoading(false);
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

  const useGeneratedAsMain = () => {
    if (state.generatedImage) {
         pushState({
            ...state,
            mainImage: state.generatedImage!,
            generatedImage: null,
            mainImageScale: 1, mainImageX: 0, mainImageY: 0
          });
          setActiveTab('compose');
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-200 flex flex-col md:flex-row font-sans selection:bg-indigo-500 selection:text-white">
      
      {/* Sidebar Controls */}
      <div className="w-full md:w-96 bg-zinc-900 border-r border-zinc-800 flex flex-col h-screen overflow-y-auto z-10 shadow-xl scrollbar-thin scrollbar-thumb-zinc-700">
        <div className="p-6 border-b border-zinc-800">
          <h1 className="text-2xl font-display font-bold bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
            Instagram Cover AI
          </h1>
          <p className="text-xs text-zinc-500 mt-1">Professional Reels Assistant</p>
        </div>

        <div className="flex border-b border-zinc-800">
          <button onClick={() => setActiveTab('compose')} className={`flex-1 py-3 text-sm font-medium transition-colors ${activeTab === 'compose' ? 'bg-zinc-800 text-white border-b-2 border-indigo-500' : 'text-zinc-500 hover:text-zinc-300'}`}>Design</button>
          <button onClick={() => setActiveTab('generate')} className={`flex-1 py-3 text-sm font-medium transition-colors ${activeTab === 'generate' ? 'bg-zinc-800 text-white border-b-2 border-indigo-500' : 'text-zinc-500 hover:text-zinc-300'}`}>Generate</button>
        </div>

        <div className="p-6 space-y-8">
          
          {activeTab === 'compose' && (
            <>
              {/* Assets Section */}
              <div className="space-y-4">
                <h3 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Assets</h3>
                <ImageUploader label="Main Cover Image" currentImage={state.mainImage} onImageSelected={handleMainImageChange} />
              </div>

              {/* Typography Section */}
              <div className="space-y-4 pt-4 border-t border-zinc-800">
                <h3 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Typography</h3>
                
                {/* Font Selector */}
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
                   {fontOptions.map((font) => (
                      <button
                        key={font.value}
                        onClick={() => handleFontChange(font.value)}
                        className={`p-2 text-xs border rounded transition-colors text-center truncate ${state.fontFamily === font.value ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:bg-zinc-800'}`}
                      >
                         <span style={{ fontFamily: font.value }}>{font.label}</span>
                      </button>
                   ))}
                </div>

                {/* Text Layout Controls */}
                <div className="bg-zinc-900 p-3 rounded-lg border border-zinc-800 space-y-4">
                    <div className="flex gap-2 justify-between mb-2">
                         {['left', 'center', 'right'].map((align) => (
                             <button
                                key={align}
                                onClick={() => updateState('textAlign', align)}
                                className={`flex-1 py-1 rounded text-xs capitalize ${state.textAlign === align ? 'bg-zinc-700 text-white' : 'text-zinc-500 hover:bg-zinc-800'}`}
                             >
                                 {align}
                             </button>
                         ))}
                    </div>
                    
                    <SliderControl label="Font Size" value={state.baseFontSize} min={8} max={200} onChange={v => updateState('baseFontSize', v)} unit="px" />
                    <SliderControl label="Spacing" value={state.letterSpacing} min={-5} max={50} onChange={v => updateState('letterSpacing', v)} unit="px" />
                    <SliderControl label="Line Height" value={state.lineHeight} min={0.5} max={3} step={0.1} onChange={v => updateState('lineHeight', v)} unit="em" />
                </div>
              </div>

              {/* Colors & Corrections */}
              <div className="space-y-4 pt-4 border-t border-zinc-800">
                 <div className="flex justify-between items-center">
                    <h3 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Colors & Corrections</h3>
                    <button onClick={() => setShowColorTuner(!showColorTuner)} className="text-xs text-indigo-400 hover:text-indigo-300">
                        {showColorTuner ? 'Hide Tuner' : 'Advanced Color'}
                    </button>
                 </div>

                 {showColorTuner && (
                     <RGBColorTuner color={state.textColor} onChange={(c) => updateState('textColor', c)} label="Main Text Color" />
                 )}

                 <div className="space-y-4">
                    <SliderControl label="Brightness" value={state.brightness} min={0} max={200} onChange={v => updateState('brightness', v)} unit="%" />
                    <SliderControl label="Contrast" value={state.contrast} min={0} max={200} onChange={v => updateState('contrast', v)} unit="%" />
                    <SliderControl label="Saturation" value={state.saturation} min={0} max={200} onChange={v => updateState('saturation', v)} unit="%" />
                    <SliderControl label="Vignette" value={state.vignette} min={0} max={1} step={0.05} onChange={v => updateState('vignette', v)} unit="" />
                    <SliderControl label="Bg Blur" value={state.backgroundBlur} min={0} max={50} onChange={v => updateState('backgroundBlur', v)} unit="px" />
                 </div>
              </div>

              {/* Overlay & Effects */}
              <div className="space-y-4 pt-4 border-t border-zinc-800">
                 <h3 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Effects & Overlay</h3>
                 
                 <SliderControl label="Corner Radius" value={state.roundedCorners} min={0} max={100} onChange={v => updateState('roundedCorners', v)} unit="px" />
                 
                 <div className="bg-zinc-900 p-3 rounded-lg border border-zinc-800 space-y-4 mt-2">
                    <div className="flex justify-between items-center mb-2">
                        <span className="text-xs text-zinc-400 font-medium">Global Gradient</span>
                        <div className="flex gap-2">
                            <button onClick={() => updateState('gradientType', 'linear')} className={`text-[10px] px-2 rounded ${state.gradientType === 'linear' ? 'bg-indigo-600 text-white' : 'bg-zinc-800'}`}>Linear</button>
                            <button onClick={() => updateState('gradientType', 'radial')} className={`text-[10px] px-2 rounded ${state.gradientType === 'radial' ? 'bg-indigo-600 text-white' : 'bg-zinc-800'}`}>Radial</button>
                        </div>
                    </div>

                    <SliderControl label="Opacity" value={state.gradientOpacity} min={0} max={1} step={0.05} onChange={v => updateState('gradientOpacity', v)} />
                    
                    {state.gradientType === 'linear' && (
                        <SliderControl label="Angle" value={state.gradientAngle} min={0} max={360} onChange={v => updateState('gradientAngle', v)} unit="°" />
                    )}

                    <div className="flex gap-2 items-center">
                        <div className="flex-1 space-y-1">
                            <label className="text-[10px] text-zinc-500">Start</label>
                            <input type="color" value={state.gradientStartColor} onChange={e => updateState('gradientStartColor', e.target.value)} className="w-full h-8 rounded cursor-pointer border-0 bg-transparent" />
                        </div>
                         <div className="flex-1 space-y-1">
                            <label className="text-[10px] text-zinc-500">End</label>
                            <input type="color" value={state.gradientEndColor} onChange={e => updateState('gradientEndColor', e.target.value)} className="w-full h-8 rounded cursor-pointer border-0 bg-transparent" />
                        </div>
                    </div>
                 </div>
              </div>

              {/* Rich Text Editor */}
              <div className="flex flex-col gap-2 pt-4 border-t border-zinc-800">
                  <div className="flex justify-between items-end">
                      <label className="text-sm text-zinc-400 font-medium">Text Content</label>
                      {selectionRange && (
                          <div className="text-[10px] bg-indigo-900/50 text-indigo-200 px-2 py-0.5 rounded">
                              Selection Active
                          </div>
                      )}
                  </div>
                  
                  <textarea 
                    ref={textAreaRef}
                    value={localText}
                    onChange={(e) => setLocalText(e.target.value)}
                    onBlur={handleTextBlur}
                    onSelect={handleTextSelect}
                    placeholder="Enter your story text..."
                    className="bg-zinc-950 border border-zinc-700 rounded-md p-3 text-sm focus:border-indigo-500 outline-none resize-none h-24 font-mono leading-relaxed"
                  />
                  
                   {/* Context Menu for Selection */}
                  <div className={`transition-all duration-300 overflow-hidden ${selectionRange ? 'max-h-56 opacity-100' : 'max-h-0 opacity-50'}`}>
                      <div className="bg-zinc-900 border border-indigo-500/30 rounded-lg p-2 flex flex-col gap-2">
                          <span className="text-[10px] text-zinc-500 w-full">Modify Selection:</span>
                          <div className="flex gap-2 flex-wrap">
                            <button onClick={() => applyStyleToSelection('bold', '')} className="w-8 h-8 rounded bg-zinc-800 text-white font-bold text-xs hover:bg-zinc-700 border border-zinc-700">B</button>
                            <button onClick={() => applyStyleToSelection('color', '#FF0000')} className="w-8 h-8 rounded bg-red-500 text-white font-bold text-xs hover:scale-110 border border-zinc-700" title="Red"></button>
                            <button onClick={() => applyStyleToSelection('color', '#FFFF00')} className="w-8 h-8 rounded bg-yellow-400 text-black font-bold text-xs hover:scale-110 border border-zinc-700" title="Yellow"></button>
                             <button onClick={() => applyStyleToSelection('gradient', ['#F472B6', '#8B5CF6'])} className="w-8 h-8 rounded bg-gradient-to-br from-pink-400 to-purple-500 text-white font-bold text-xs hover:scale-110 border border-zinc-700" title="Gradient"></button>
                             {/* ... Expand contextual styles here if needed ... */}
                          </div>
                          <button onClick={clearSelectionStyles} className="text-[10px] text-red-400 hover:text-red-300 self-end mt-1">
                              Reset Styles
                          </button>
                      </div>
                  </div>
              </div>

              {/* Analysis */}
              {state.mainImage && (
                <div className="p-4 bg-zinc-950 rounded-lg border border-zinc-800 mt-4">
                   <div className="flex justify-between items-center mb-3">
                      <span className="text-sm font-medium text-indigo-400">Gemini Analysis</span>
                      <button onClick={handleAnalysis} disabled={isLoading} className="text-xs bg-zinc-800 hover:bg-zinc-700 px-2 py-1 rounded transition-colors">Analyze</button>
                   </div>
                   {analysisResult && (
                      <div className="space-y-3">
                        <div className="flex gap-2">
                          {analysisResult.colors.map((c, i) => (
                            <div key={i} className="w-6 h-6 rounded-full border border-zinc-700" style={{ backgroundColor: c }} title={c} />
                          ))}
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">{analysisResult.suggestions}</p>
                      </div>
                   )}
                </div>
              )}
            </>
          )}

          {activeTab === 'generate' && (
             // ... Generation Tab Content (kept similar for brevity, focusing on design updates) ...
            <div className="space-y-6">
               <div className="space-y-4">
                  <h3 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Generation Settings</h3>
                  <div className="flex flex-col gap-2">
                    <label className="text-sm text-zinc-400">Prompt</label>
                    <textarea value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} className="bg-zinc-950 border border-zinc-700 rounded-md p-3 text-sm h-32 resize-none" />
                  </div>
                  <button onClick={handleGenerate} disabled={isLoading || !aiPrompt} className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-md text-sm">
                    {isLoading ? 'Generating...' : 'Generate Asset'}
                  </button>
               </div>
            </div>
          )}

        </div>
      </div>

      {/* Main Workspace */}
      <div className="flex-1 bg-black flex flex-col relative overflow-hidden">
        {/* Toolbar */}
        <div className="h-16 border-b border-zinc-800 flex items-center justify-between px-6 bg-zinc-950/50 backdrop-blur-md z-10">
          <div className="flex items-center gap-2">
            {isLoading && <span className="text-indigo-400 text-sm animate-pulse">Processing...</span>}
            {!isLoading && statusMessage && <span className="text-emerald-400 text-sm">{statusMessage}</span>}
          </div>
          <div className="flex gap-4">
             <div className="flex items-center bg-zinc-900 rounded-full border border-zinc-700 p-1">
                <button onClick={undo} disabled={!canUndo} className="p-2 rounded-full hover:bg-zinc-800 disabled:opacity-30 text-zinc-300">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3" /></svg>
                </button>
                <button onClick={redo} disabled={!canRedo} className="p-2 rounded-full hover:bg-zinc-800 disabled:opacity-30 text-zinc-300">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="m15 15 6-6m0 0-6-6m6 6H9a6 6 0 0 0 0 12h3" /></svg>
                </button>
             </div>
             <div className="flex gap-2">
                {state.generatedImage && <button onClick={useGeneratedAsMain} className="px-4 py-1.5 rounded-full border border-zinc-700 text-xs text-zinc-300 hover:bg-zinc-800">Use as Main</button>}
                <button onClick={handleSaveProject} className="px-4 py-1.5 rounded-full bg-zinc-800 text-zinc-200 border border-zinc-600 font-medium text-xs hover:bg-zinc-700">Save</button>
                <button onClick={downloadImage} className="px-4 py-1.5 rounded-full bg-white text-black font-medium text-xs hover:bg-zinc-200">Export</button>
             </div>
          </div>
        </div>

        {/* Canvas Area */}
        <div className="flex-1 flex items-center justify-center p-8 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-zinc-900 to-black">
          <div className="relative">
             {state.generatedImage && activeTab === 'generate' ? (
                <img src={state.generatedImage} alt="Generated Result" className="max-h-[80vh] rounded-lg shadow-2xl border border-zinc-800" />
             ) : (
                <CanvasPreview 
                  ref={canvasRef}
                  width={360}
                  height={640}
                  {...state}
                  textXOffset={textDragOffsets ? textDragOffsets.x : state.textXOffset}
                  textYOffset={textDragOffsets ? textDragOffsets.y : state.textYOffset}
                  mainImageX={imageDragOffsets ? imageDragOffsets.x : state.mainImageX}
                  mainImageY={imageDragOffsets ? imageDragOffsets.y : state.mainImageY}
                  onTextDragStart={handleTextDragStart}
                  onTextDrag={handleTextDrag}
                  onTextDragEnd={handleTextDragEnd}
                  onMainImageDragStart={handleMainImageDragStart}
                  onMainImageDrag={handleMainImageDrag}
                  onMainImageDragEnd={handleMainImageDragEnd}
                />
             )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;