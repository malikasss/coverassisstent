import React, { useState, useRef, useEffect } from 'react';
import CanvasPreview, { CanvasHandle } from './components/CanvasPreview';
import ImageUploader from './components/ImageUploader';
import { AspectRatio, ImageSize, AnalysisResult, GradientType, FontFamily, TextStyle, TextAlign, DesignState, TextBackdropType, TextEffect, TextGradient } from './types';
import { editImageWithAI, generateImageWithAI, analyzeImageContent } from './services/geminiService';
import useHistory from './hooks/useHistory';

interface CanvasState extends DesignState {}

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
    '#FFFFFF', '#000000', // Basic
    '#EF4444', '#F87171', // Red
    '#F97316', '#FDBA74', // Orange
    '#EAB308', '#FDE047', // Yellow
    '#22C55E', '#86EFAC', // Green
    '#06B6D4', '#67E8F9', // Cyan
    '#3B82F6', '#93C5FD', // Blue
    '#8B5CF6', '#C4B5FD', // Violet
    '#EC4899', '#F472B6', // Pink
    '#71717A', '#D4D4D8', // Grayscale
    '#78350F', '#FDE68A'  // Brown/Beige
];

const gradientColors = ['#000000', '#18181B', '#3F3F46', '#2E1065', '#4C0519', '#022C22', '#172554'];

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
    
    roundedCorners: false,
    vignette: 0,
    backgroundBlur: 0,
    
    gradientType: 'linear',
    gradientColor: '#000000',
    gradientOpacity: 0.8,
    
    fontFamily: 'Montserrat', 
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

  // Calculate Length Shift
  const lengthChange = newText.length - oldText.length;

  // Adjust Styles
  return styles
    .map(style => {
      // Style is strictly before change: keep it
      if (style.endIndex <= start) {
        return style;
      }
      
      // Style is strictly after change: shift it
      // Note: we check against endOld because that was the end of the changed block in original text
      if (style.startIndex >= endOld) {
        return {
          ...style,
          startIndex: style.startIndex + lengthChange,
          endIndex: style.endIndex + lengthChange
        };
      }

      // Style overlaps with the changed text (deleted or modified):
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
            // Merge with default to ensure any new schema fields are present
            return { ...DEFAULT_STATE, ...parsed };
        }
    } catch (e) {
        console.error("Failed to load saved project", e);
    }
    return DEFAULT_STATE;
};

const App: React.FC = () => {
  // --- History State ---
  // Lazy initialization of state from local storage
  const [initialState] = useState(loadSavedState);
  const { state, pushState, undo, redo, canUndo, canRedo } = useHistory<CanvasState>(initialState);

  // Local state for inputs and temporary drag operations
  const [localText, setLocalText] = useState(state.textOverlay);
  const [textDragOffsets, setTextDragOffsets] = useState<{x: number, y: number} | null>(null);
  const [imageDragOffsets, setImageDragOffsets] = useState<{x: number, y: number} | null>(null);
  
  // Text selection for styling
  const [selectionRange, setSelectionRange] = useState<{start: number, end: number} | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);

  // Sync local text when history changes
  useEffect(() => {
    setLocalText(state.textOverlay);
  }, [state.textOverlay]);

  // --- UI State ---
  const [activeTab, setActiveTab] = useState<'compose' | 'generate'>('compose');
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  
  const [aiPrompt, setAiPrompt] = useState('');
  const [selectedAspectRatio, setSelectedAspectRatio] = useState<AspectRatio>(AspectRatio.STORY);
  const [selectedSize, setSelectedSize] = useState<ImageSize>(ImageSize.SIZE_1K);
  
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);

  const canvasRef = useRef<CanvasHandle>(null);

  // --- Handlers ---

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
      // Calculate adjusted styles to preserve colors on text edit
      const adjustedStyles = adjustStyles(state.textOverlay, localText, state.textStyles);
      pushState({ 
        ...state, 
        textOverlay: localText,
        textStyles: adjustedStyles
      });
    }
  };

  // Track selection in textarea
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

      if (styleType === 'color') {
          newStyle.color = value;
          // Clear gradient if solid color is set
          newStyle.gradient = undefined; 
      }
      if (styleType === 'bg') newStyle.backgroundColor = value;
      if (styleType === 'bold') newStyle.fontWeight = 'bold';
      if (styleType === 'stroke') newStyle.strokeColor = value;
      if (styleType === 'shadow') newStyle.shadowColor = value;
      if (styleType === 'opacity') newStyle.opacity = value;
      if (styleType === 'gradient') {
          newStyle.gradient = { colors: value };
          // Clear solid color if gradient is set
          newStyle.color = undefined;
      }
      
      // Just push new style. The renderer handles overlap priority (last one wins).
      pushState({
          ...state,
          textStyles: [...state.textStyles, newStyle]
      });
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
        roundedCorners: shouldRound,
        mainImageScale: 1,
        mainImageX: 0,
        mainImageY: 0
      });
    };
  };

  const handleBackgroundImageChange = (base64: string) => {
    pushState({ ...state, backgroundImage: base64 });
  };

  const updateState = (key: keyof CanvasState, value: any) => {
    pushState({ ...state, [key]: value });
  };

  const toggleRoundedCorners = () => {
    updateState('roundedCorners', !state.roundedCorners);
  };

  const toggleGradientType = () => {
    updateState('gradientType', state.gradientType === 'linear' ? 'radial' : 'linear');
  };

  const handleFontChange = (font: FontFamily) => {
    updateState('fontFamily', font);
  };

  // --- Style Presets ---
  const applyTextStyle = (type: 'clean' | 'neon' | 'glitch' | 'echo' | 'bold-3d' | 'gold' | 'sunset') => {
      const base = { ...state };
      if (type === 'clean') {
          base.fontFamily = 'Inter';
          base.textEffect = 'none';
          base.textBackdrop = 'none';
          base.textShadowBlur = 0;
          base.textStrokeWidth = 0;
          base.textColor = '#FFFFFF';
      } else if (type === 'neon') {
          base.fontFamily = 'Montserrat';
          base.textEffect = 'none';
          base.textBackdrop = 'neon';
          base.textShadowColor = '#FF00FF';
          base.textShadowBlur = 20;
          base.textColor = '#FFFFFF';
      } else if (type === 'glitch') {
          base.fontFamily = 'Righteous';
          base.textEffect = 'glitch';
          base.textBackdrop = 'none';
          base.letterSpacing = 2;
          base.textColor = '#FFFFFF';
      } else if (type === 'echo') {
          base.fontFamily = 'Anton';
          base.textEffect = 'echo';
          base.textBackdrop = 'none';
          base.textColor = '#FDE047';
      } else if (type === 'bold-3d') {
          base.fontFamily = 'Bebas Neue';
          base.textEffect = 'shadow-3d';
          base.textBackdrop = 'none';
          base.textColor = '#FFFFFF';
      } else if (type === 'gold') {
          base.fontFamily = 'Playfair Display';
          base.textEffect = 'gradient-gold';
          base.textBackdrop = 'none';
      } else if (type === 'sunset') {
          base.fontFamily = 'Montserrat';
          base.textEffect = 'gradient-sunset';
          base.textBackdrop = 'none';
      }
      pushState(base);
  };

  // Text Dragging Handlers
  const handleTextDragStart = () => {
      setTextDragOffsets({ x: state.textXOffset, y: state.textYOffset });
  };

  const handleTextDrag = (dx: number, dy: number) => {
      setTextDragOffsets(prev => {
          if (!prev) return { x: state.textXOffset + dx, y: state.textYOffset + dy };
          return { x: prev.x + dx, y: prev.y + dy };
      });
  };

  const handleTextDragEnd = () => {
      if (textDragOffsets) {
          pushState({
              ...state,
              textXOffset: textDragOffsets.x,
              textYOffset: textDragOffsets.y
          });
          setTextDragOffsets(null);
      }
  };

  // Main Image Dragging Handlers
  const handleMainImageDragStart = () => {
      setImageDragOffsets({ x: state.mainImageX, y: state.mainImageY });
  };

  const handleMainImageDrag = (dx: number, dy: number) => {
      setImageDragOffsets(prev => {
          if (!prev) return { x: state.mainImageX + dx, y: state.mainImageY + dy };
          return { x: prev.x + dx, y: prev.y + dy };
      });
  };

  const handleMainImageDragEnd = () => {
      if (imageDragOffsets) {
          pushState({
              ...state,
              mainImageX: imageDragOffsets.x,
              mainImageY: imageDragOffsets.y
          });
          setImageDragOffsets(null);
      }
  };

  const handleAnalysis = async () => {
    if (!state.mainImage) return;
    setIsLoading(true);
    setStatusMessage('Analyzing composition & colors...');
    try {
      const result = await analyzeImageContent(state.mainImage);
      setAnalysisResult({
        colors: result.colors,
        suggestions: result.suggestions
      });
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
    setStatusMessage('Applying AI edits (Gemini 2.5 Flash)...');
    try {
      const result = await editImageWithAI(canvasSnapshot, aiPrompt);
      pushState({ ...state, generatedImage: result });
      setStatusMessage('Done!');
    } catch (e) {
      console.error(e);
      setStatusMessage('Edit failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerate = async () => {
    if (!aiPrompt) return;
    setIsLoading(true);
    setStatusMessage('Generating new image (Gemini 3 Pro)...');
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
    if (state.generatedImage) {
      link.href = state.generatedImage;
    } else if (canvasRef.current) {
      link.href = canvasRef.current.getSnapshot();
    } else {
      return;
    }
    link.click();
  };

  const useGeneratedAsMain = () => {
    if (state.generatedImage) {
      const img = new Image();
      img.src = state.generatedImage;
      img.onload = () => {
         const shouldRound = img.width >= img.height;
         pushState({
            ...state,
            mainImage: state.generatedImage!,
            generatedImage: null,
            roundedCorners: shouldRound,
            mainImageScale: 1,
            mainImageX: 0,
            mainImageY: 0,
            textXOffset: 0,
            textYOffset: 0
          });
          setActiveTab('compose');
      };
    }
  };

  const discardGenerated = () => {
    pushState({ ...state, generatedImage: null });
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
          <button 
            onClick={() => setActiveTab('compose')}
            className={`flex-1 py-3 text-sm font-medium transition-colors ${activeTab === 'compose' ? 'bg-zinc-800 text-white border-b-2 border-indigo-500' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            Design
          </button>
          <button 
            onClick={() => setActiveTab('generate')}
            className={`flex-1 py-3 text-sm font-medium transition-colors ${activeTab === 'generate' ? 'bg-zinc-800 text-white border-b-2 border-indigo-500' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            Generate
          </button>
        </div>

        <div className="p-6 space-y-8">
          
          {activeTab === 'compose' && (
            <>
              {/* Assets Section */}
              <div className="space-y-4">
                <h3 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Assets</h3>
                <ImageUploader 
                  label="Main Cover Image" 
                  currentImage={state.mainImage} 
                  onImageSelected={handleMainImageChange} 
                />
              </div>

              {/* Text Styles Presets */}
              <div className="space-y-4 pt-4 border-t border-zinc-800">
                 <h3 className="text-xs uppercase tracking-wider text-indigo-400 font-semibold flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                        <path fillRule="evenodd" d="M10 2a1 1 0 011 1v1.323l3.954 1.582 1.599-.8a1 1 0 01.894 1.79l-1.233.616 1.738 5.42a1 1 0 01-.285 1.05A3.989 3.989 0 0115 15a3.989 3.989 0 01-2.667-1.333l-2.756-3.152a3 3 0 00-3.154 0l-2.756 3.152A3.989 3.989 0 011 15a3.989 3.989 0 01-2.667-1.333 1 1 0 01-.285-1.05l1.738-5.42-1.233-.616a1 1 0 01.894-1.79l1.599.8L5 4.323V3a1 1 0 011-1h4z" clipRule="evenodd" />
                    </svg>
                    Text Styles
                 </h3>
                 <div className="grid grid-cols-3 gap-2">
                    <button onClick={() => applyTextStyle('clean')} className="p-2 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs text-zinc-300">Clean</button>
                    <button onClick={() => applyTextStyle('neon')} className="p-2 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs text-zinc-300">Neon</button>
                    <button onClick={() => applyTextStyle('glitch')} className="p-2 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs text-zinc-300">Glitch</button>
                    <button onClick={() => applyTextStyle('echo')} className="p-2 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs text-zinc-300">Echo</button>
                    <button onClick={() => applyTextStyle('bold-3d')} className="p-2 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs text-zinc-300">3D</button>
                    <button onClick={() => applyTextStyle('gold')} className="p-2 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs text-amber-300">Gold</button>
                    <button onClick={() => applyTextStyle('sunset')} className="p-2 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs text-rose-300">Sunset</button>
                 </div>
              </div>

              {/* Advanced Typography Section */}
              <div className="space-y-4 pt-4 border-t border-zinc-800">
                <h3 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Typography</h3>
                
                {/* Font Selector */}
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
                   {fontOptions.map((font) => (
                      <button
                        key={font.value}
                        onClick={() => handleFontChange(font.value)}
                        className={`p-2 text-xs border rounded transition-colors text-center truncate ${
                           state.fontFamily === font.value 
                           ? 'bg-indigo-600 border-indigo-500 text-white' 
                           : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:bg-zinc-800'
                        }`}
                      >
                         <span style={{ fontFamily: font.value }}>{font.label}</span>
                      </button>
                   ))}
                </div>

                {/* Text Layout Controls */}
                <div className="bg-zinc-900 p-3 rounded-lg border border-zinc-800 space-y-3">
                    <div className="flex gap-2 justify-between">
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
                    
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                             <label className="text-xs text-zinc-500">Spacing</label>
                             <input 
                                 type="number" 
                                 value={state.letterSpacing}
                                 onChange={(e) => updateState('letterSpacing', Number(e.target.value))}
                                 className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs text-zinc-300 outline-none"
                             />
                        </div>
                        <div>
                             <label className="text-xs text-zinc-500">Line Height</label>
                             <input 
                                 type="number" 
                                 step="0.1"
                                 value={state.lineHeight}
                                 onChange={(e) => updateState('lineHeight', Number(e.target.value))}
                                 className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs text-zinc-300 outline-none"
                             />
                        </div>
                    </div>
                </div>

                {/* Color Studio */}
                <div className="space-y-3">
                    <h4 className="text-xs font-semibold text-zinc-500">Colors & Corrections</h4>
                    
                    {/* Main Text Color */}
                    <div className="flex items-center gap-2">
                        <label className="text-xs text-zinc-400 w-20">Text Color</label>
                        <div className="flex-1 flex gap-1 overflow-x-auto pb-1 no-scrollbar">
                            <input 
                                type="color" 
                                value={state.textColor}
                                onChange={(e) => updateState('textColor', e.target.value)}
                                className="w-6 h-6 rounded border-0 p-0 cursor-pointer flex-shrink-0"
                            />
                            {colorOptions.map(c => (
                                <button key={c} onClick={() => updateState('textColor', c)} style={{backgroundColor: c}} className="w-6 h-6 rounded border border-zinc-700 flex-shrink-0 hover:scale-110 transition-transform"/>
                            ))}
                        </div>
                    </div>

                    {/* Stroke Color */}
                    <div className="flex items-center gap-2">
                        <label className="text-xs text-zinc-400 w-20">Stroke</label>
                         <input 
                           type="range" min="0" max="5" step="0.5"
                           value={state.textStrokeWidth} 
                           onChange={(e) => updateState('textStrokeWidth', Number(e.target.value))}
                           className="flex-1 accent-indigo-500 h-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer"
                        />
                        <input 
                            type="color" 
                            value={state.textStrokeColor}
                            onChange={(e) => updateState('textStrokeColor', e.target.value)}
                            className="w-6 h-6 rounded border-0 p-0 cursor-pointer"
                        />
                    </div>

                    {/* Backdrop/Highlight Color */}
                     <div className="flex items-center gap-2">
                        <label className="text-xs text-zinc-400 w-20">Backdrop</label>
                        <select 
                          value={state.textBackdrop}
                          onChange={(e) => updateState('textBackdrop', e.target.value)}
                          className="flex-1 bg-zinc-800 border border-zinc-700 text-xs rounded px-2 py-1 text-zinc-200 outline-none"
                        >
                           <option value="none">None</option>
                           <option value="solid">Solid Box</option>
                           <option value="glass">Glass</option>
                           <option value="neon">Neon Glow</option>
                           <option value="gradient-pop">Gradient Pop</option>
                           <option value="marker">Highlighter</option>
                           <option value="paper">Torn Paper</option>
                           <option value="brush">Soft Brush</option>
                           <option value="tape">Tape</option>
                           <option value="sketch">Sketch</option>
                           <option value="glitch-box">Glitch Box</option>
                           <option value="comic">Comic Style</option>
                        </select>
                    </div>
                </div>

                {/* Rich Text Editor */}
                <div className="flex flex-col gap-2 pt-2 border-t border-zinc-800">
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
                  
                  {/* Floating Context Menu for Selection */}
                  <div className={`transition-all duration-300 overflow-hidden ${selectionRange ? 'max-h-56 opacity-100' : 'max-h-0 opacity-50'}`}>
                      <div className="bg-zinc-900 border border-indigo-500/30 rounded-lg p-2 flex flex-col gap-2">
                          <span className="text-[10px] text-zinc-500 w-full">Modify Selection:</span>
                          
                          <div className="flex gap-2 flex-wrap">
                            <button onClick={() => applyStyleToSelection('bold', '')} className="w-8 h-8 rounded bg-zinc-800 text-white font-bold text-xs hover:bg-zinc-700 border border-zinc-700">B</button>
                            
                            {/* Color */}
                            <div className="relative group">
                                <button className="w-8 h-8 rounded bg-zinc-800 flex items-center justify-center text-white border border-zinc-700 font-bold text-xs" title="Text Color">A</button>
                                <div className="absolute top-full mt-2 left-0 bg-zinc-900 border border-zinc-700 p-2 rounded shadow-xl hidden group-hover:grid grid-cols-5 gap-1 w-40 z-50">
                                    {colorOptions.map(c => (
                                        <button key={c} onClick={() => applyStyleToSelection('color', c)} style={{backgroundColor: c}} className="w-6 h-6 rounded-sm border border-zinc-600 hover:scale-110"/>
                                    ))}
                                </div>
                            </div>

                            {/* Background */}
                            <div className="relative group">
                                <button className="w-8 h-8 rounded bg-zinc-800 flex items-center justify-center text-white border border-zinc-700 font-bold text-xs" title="Background">Bg</button>
                                <div className="absolute top-full mt-2 left-0 bg-zinc-900 border border-zinc-700 p-2 rounded shadow-xl hidden group-hover:grid grid-cols-5 gap-1 w-40 z-50">
                                    {colorOptions.map(c => (
                                        <button key={c} onClick={() => applyStyleToSelection('bg', c)} style={{backgroundColor: c}} className="w-6 h-6 rounded-sm border border-zinc-600 hover:scale-110"/>
                                    ))}
                                </div>
                            </div>

                             {/* Stroke */}
                             <div className="relative group">
                                <button className="w-8 h-8 rounded bg-zinc-800 flex items-center justify-center text-white border border-zinc-700 font-bold text-xs" title="Stroke">S</button>
                                <div className="absolute top-full mt-2 left-0 bg-zinc-900 border border-zinc-700 p-2 rounded shadow-xl hidden group-hover:grid grid-cols-5 gap-1 w-40 z-50">
                                    {colorOptions.map(c => (
                                        <button key={c} onClick={() => applyStyleToSelection('stroke', c)} style={{backgroundColor: c}} className="w-6 h-6 rounded-sm border border-zinc-600 hover:scale-110"/>
                                    ))}
                                </div>
                            </div>

                            {/* Shadow */}
                            <div className="relative group">
                                <button className="w-8 h-8 rounded bg-zinc-800 flex items-center justify-center text-white border border-zinc-700 font-bold text-xs" title="Shadow">Sh</button>
                                <div className="absolute top-full mt-2 left-0 bg-zinc-900 border border-zinc-700 p-2 rounded shadow-xl hidden group-hover:grid grid-cols-5 gap-1 w-40 z-50">
                                    {colorOptions.map(c => (
                                        <button key={c} onClick={() => applyStyleToSelection('shadow', c)} style={{backgroundColor: c}} className="w-6 h-6 rounded-sm border border-zinc-600 hover:scale-110"/>
                                    ))}
                                </div>
                            </div>

                             {/* Opacity */}
                             <div className="relative group">
                                <button className="w-8 h-8 rounded bg-zinc-800 flex items-center justify-center text-white border border-zinc-700 font-bold text-[10px]" title="Opacity">Op</button>
                                <div className="absolute top-full mt-2 left-0 bg-zinc-900 border border-zinc-700 p-2 rounded shadow-xl hidden group-hover:flex flex-col gap-1 w-24 z-50">
                                    {[1, 0.75, 0.5, 0.25].map(o => (
                                        <button key={o} onClick={() => applyStyleToSelection('opacity', o)} className="text-xs text-left px-2 py-1 hover:bg-zinc-800 rounded">{o * 100}%</button>
                                    ))}
                                </div>
                            </div>

                            {/* Gradient */}
                            <div className="relative group">
                                <button className="w-8 h-8 rounded bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-white border border-zinc-700 font-bold text-xs" title="Gradient">Gr</button>
                                <div className="absolute top-full mt-2 left-0 bg-zinc-900 border border-zinc-700 p-2 rounded shadow-xl hidden group-hover:flex flex-col gap-1 w-32 z-50">
                                    {gradientPresets.map(g => (
                                        <button key={g.label} onClick={() => applyStyleToSelection('gradient', g.colors)} className="h-6 w-full rounded flex overflow-hidden border border-zinc-700 hover:scale-105">
                                            {g.colors.map(c => <div key={c} style={{backgroundColor: c}} className="flex-1 h-full"/>)}
                                        </button>
                                    ))}
                                </div>
                            </div>
                          </div>

                          <button onClick={clearSelectionStyles} className="text-[10px] text-red-400 hover:text-red-300 self-end mt-1">
                              Reset Styles
                          </button>
                      </div>
                  </div>
                </div>
              </div>

              {/* Composition & Color */}
              <div className="space-y-4 pt-4 border-t border-zinc-800">
                 <h3 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Image Corrections</h3>
                 
                 <div className="space-y-3">
                    {/* Vignette */}
                    <div>
                       <div className="flex justify-between text-xs text-zinc-400 mb-1">
                          <span>Vignette (Focus)</span>
                          <span>{Math.round(state.vignette * 100)}%</span>
                       </div>
                       <input 
                         type="range" min="0" max="1" step="0.05"
                         value={state.vignette} 
                         onChange={(e) => updateState('vignette', Number(e.target.value))}
                         className="w-full accent-indigo-500 h-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer"
                       />
                    </div>
                    {/* Basic Controls */}
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <span className="text-xs text-zinc-500">Bright</span>
                            <input 
                                type="range" min="0" max="200" step="10"
                                value={state.brightness} 
                                onChange={(e) => updateState('brightness', Number(e.target.value))}
                                className="w-full accent-indigo-500 h-1 bg-zinc-700 rounded-lg appearance-none"
                            />
                        </div>
                        <div>
                            <span className="text-xs text-zinc-500">Contrast</span>
                            <input 
                                type="range" min="0" max="200" step="10"
                                value={state.contrast} 
                                onChange={(e) => updateState('contrast', Number(e.target.value))}
                                className="w-full accent-indigo-500 h-1 bg-zinc-700 rounded-lg appearance-none"
                            />
                        </div>
                    </div>
                 </div>
              </div>

              {/* Effects & Overlay Section */}
              <div className="space-y-4 pt-4 border-t border-zinc-800">
                 <h3 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Overlay</h3>

                 <div className="flex flex-col gap-2">
                    <button 
                       onClick={toggleRoundedCorners}
                       className={`flex items-center justify-between p-3 rounded-lg border transition-colors ${state.roundedCorners ? 'bg-indigo-900/20 border-indigo-500/50 text-indigo-200' : 'bg-zinc-950 border-zinc-700 text-zinc-400 hover:border-zinc-600'}`}
                    >
                       <span className="text-sm">Rounded Corners</span>
                       <div className={`w-8 h-4 rounded-full relative transition-colors ${state.roundedCorners ? 'bg-indigo-500' : 'bg-zinc-700'}`}>
                          <div className={`absolute top-0.5 w-3 h-3 bg-white rounded-full transition-all ${state.roundedCorners ? 'left-4.5' : 'left-0.5'}`}></div>
                       </div>
                    </button>
                    
                    {/* Gradient Controls */}
                    <div className="bg-zinc-900 p-3 rounded-lg border border-zinc-800 space-y-3">
                        <div className="flex justify-between items-center">
                            <span className="text-xs text-zinc-400">Gradient</span>
                            <button onClick={toggleGradientType} className="text-[10px] uppercase bg-zinc-800 px-2 rounded text-zinc-300">{state.gradientType}</button>
                        </div>
                        <input 
                            type="range" min="0" max="1" step="0.05"
                            value={state.gradientOpacity} 
                            onChange={(e) => updateState('gradientOpacity', Number(e.target.value))}
                            className="w-full accent-indigo-500 h-1 bg-zinc-700 rounded-lg appearance-none"
                        />
                        <div className="flex flex-wrap gap-2">
                            {gradientColors.map((c) => (
                                <button
                                    key={c}
                                    onClick={() => updateState('gradientColor', c)}
                                    className={`w-5 h-5 rounded-full border ${state.gradientColor === c ? 'border-white scale-110' : 'border-zinc-700'}`}
                                    style={{ backgroundColor: c }}
                                />
                            ))}
                        </div>
                    </div>
                 </div>
              </div>

              {/* Analysis Section */}
              {state.mainImage && (
                <div className="p-4 bg-zinc-950 rounded-lg border border-zinc-800">
                   <div className="flex justify-between items-center mb-3">
                      <span className="text-sm font-medium text-indigo-400">Gemini Analysis</span>
                      <button onClick={handleAnalysis} disabled={isLoading} className="text-xs bg-zinc-800 hover:bg-zinc-700 px-2 py-1 rounded transition-colors">
                        Analyze
                      </button>
                   </div>
                   {analysisResult && (
                      <div className="space-y-3">
                        <div className="flex gap-2">
                          {analysisResult.colors.map((c, i) => (
                            <div key={i} className="w-6 h-6 rounded-full border border-zinc-700" style={{ backgroundColor: c }} title={c} />
                          ))}
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          {analysisResult.suggestions}
                        </p>
                      </div>
                   )}
                </div>
              )}

              {/* AI Edit Section */}
              <div className="space-y-4 pt-4 border-t border-zinc-800">
                <h3 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 text-indigo-400">
                    <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clipRule="evenodd" />
                  </svg>
                  AI Magic Edit
                </h3>
                <div className="flex flex-col gap-2">
                   <textarea
                     value={aiPrompt}
                     onChange={(e) => setAiPrompt(e.target.value)}
                     placeholder="e.g., Make it look like a 90s poster, add neon glow to text..."
                     className="bg-zinc-950 border border-zinc-700 rounded-md p-3 text-sm focus:border-indigo-500 outline-none h-20 resize-none"
                   />
                </div>
                <button 
                  onClick={handleAIEdit}
                  disabled={isLoading || !state.mainImage}
                  className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-md font-medium text-xs transition-all"
                >
                  {isLoading ? 'Processing...' : 'Apply Magic Edit'}
                </button>
              </div>
            </>
          )}

          {activeTab === 'generate' && (
            <div className="space-y-6">
               <div className="space-y-4">
                  <h3 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Generation Settings</h3>
                  
                  {/* Aspect Ratio Selector */}
                  <div className="flex flex-col gap-2">
                    <label className="text-sm text-zinc-400">Aspect Ratio</label>
                    <select 
                      value={selectedAspectRatio} 
                      onChange={(e) => setSelectedAspectRatio(e.target.value as AspectRatio)}
                      className="bg-zinc-950 border border-zinc-700 rounded-md p-2 text-sm focus:border-indigo-500 outline-none"
                    >
                      {Object.values(AspectRatio).map((ratio) => (
                        <option key={ratio} value={ratio}>{ratio}</option>
                      ))}
                    </select>
                  </div>

                  {/* Size Selector */}
                  <div className="flex flex-col gap-2">
                    <label className="text-sm text-zinc-400">Resolution</label>
                    <select 
                      value={selectedSize} 
                      onChange={(e) => setSelectedSize(e.target.value as ImageSize)}
                      className="bg-zinc-950 border border-zinc-700 rounded-md p-2 text-sm focus:border-indigo-500 outline-none"
                    >
                      {Object.values(ImageSize).map((size) => (
                        <option key={size} value={size}>{size}</option>
                      ))}
                    </select>
                  </div>

                  {/* Prompt */}
                  <div className="flex flex-col gap-2">
                     <label className="text-sm text-zinc-400">Prompt</label>
                     <textarea
                       value={aiPrompt}
                       onChange={(e) => setAiPrompt(e.target.value)}
                       placeholder="Describe the image you want to generate..."
                       className="bg-zinc-950 border border-zinc-700 rounded-md p-3 text-sm focus:border-indigo-500 outline-none h-32 resize-none"
                     />
                  </div>

                  <button 
                    onClick={handleGenerate}
                    disabled={isLoading || !aiPrompt}
                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-md font-medium text-sm transition-all shadow-lg shadow-indigo-900/20"
                  >
                    {isLoading ? 'Generating...' : 'Generate Asset'}
                  </button>
                  <p className="text-[10px] text-zinc-600">Powered by Gemini 3 Pro Image</p>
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
            {isLoading && (
              <div className="flex items-center gap-2 text-indigo-400 text-sm animate-pulse">
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                {statusMessage}
              </div>
            )}
             {/* Simple visual feedback for saving */}
             {!isLoading && statusMessage && (
                 <div className="text-emerald-400 text-sm font-medium animate-fade-in">{statusMessage}</div>
             )}
          </div>
          
          <div className="flex gap-4">
             {/* Undo / Redo Group */}
             <div className="flex items-center bg-zinc-900 rounded-full border border-zinc-700 p-1">
                <button 
                  onClick={undo}
                  disabled={!canUndo}
                  title="Undo"
                  className="p-2 rounded-full hover:bg-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-zinc-300"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3" />
                  </svg>
                </button>
                <div className="w-px h-4 bg-zinc-700 mx-1"></div>
                <button 
                  onClick={redo}
                  disabled={!canRedo}
                  title="Redo"
                  className="p-2 rounded-full hover:bg-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-zinc-300"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m15 15 6-6m0 0-6-6m6 6H9a6 6 0 0 0 0 12h3" />
                  </svg>
                </button>
             </div>

             <div className="flex gap-2">
                {state.generatedImage && (
                  <button 
                    onClick={useGeneratedAsMain}
                    className="px-4 py-1.5 rounded-full border border-zinc-700 text-xs text-zinc-300 hover:bg-zinc-800 transition-colors"
                  >
                    Use as Main
                  </button>
                )}
                 <button 
                  onClick={handleSaveProject}
                  className="px-4 py-1.5 rounded-full bg-zinc-800 text-zinc-200 border border-zinc-600 font-medium text-xs hover:bg-zinc-700 transition-colors flex items-center gap-2"
                >
                   <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-3 h-3">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0Z" />
                   </svg>
                  Save
                </button>
                <button 
                  onClick={downloadImage}
                  className="px-4 py-1.5 rounded-full bg-white text-black font-medium text-xs hover:bg-zinc-200 transition-colors flex items-center gap-2"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3 h-3">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M12 9.75V1.5m0 0 2.25 2.25M12 1.5l-2.25 2.25" />
                  </svg>
                  Export
                </button>
             </div>
          </div>
        </div>

        {/* Canvas Area */}
        <div className="flex-1 flex items-center justify-center p-8 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-zinc-900 to-black">
          
          <div className="relative">
             {/* If we have a Generated Image Result that is different from current composition context */}
             {state.generatedImage && activeTab === 'generate' ? (
                <img 
                  src={state.generatedImage} 
                  alt="Generated Result" 
                  className="max-h-[80vh] rounded-lg shadow-2xl border border-zinc-800"
                />
             ) : state.generatedImage && activeTab === 'compose' ? (
                 // Showing the AI Edited version of composition
                 <div className="relative">
                    <div className="absolute top-2 left-2 bg-indigo-600 text-white text-[10px] px-2 py-1 rounded-full font-medium shadow-lg z-10 flex items-center gap-1">
                       <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3 h-3">
                          <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clipRule="evenodd" />
                       </svg>
                       AI Edited Result
                    </div>
                    <img 
                      src={state.generatedImage} 
                      alt="AI Edit" 
                      className="max-h-[80vh] rounded-lg shadow-2xl border border-zinc-800"
                    />
                     <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2">
                         <button onClick={useGeneratedAsMain} className="bg-white text-black px-4 py-2 rounded-full text-xs font-bold hover:scale-105 transition-transform">
                             Keep This
                         </button>
                         <button onClick={discardGenerated} className="bg-black/50 backdrop-blur text-white border border-white/20 px-4 py-2 rounded-full text-xs font-bold hover:bg-black/70 transition-colors">
                             Discard
                         </button>
                     </div>
                 </div>
             ) : (
                // Normal Canvas Preview
                <CanvasPreview 
                  ref={canvasRef}
                  width={360}
                  height={640}
                  {...state}
                  // Override with temp drag values to allow smooth real-time dragging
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