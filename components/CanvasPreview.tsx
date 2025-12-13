import React, { useRef, useEffect, forwardRef, useImperativeHandle, useState } from 'react';
import { GradientType, FontFamily, TextStyle, TextAlign, TextBackdropType, TextEffect } from '../types';

interface CanvasPreviewProps {
  mainImage: string | null;
  backgroundImage: string | null;
  textOverlay: string;
  width?: number;
  height?: number;
  
  // Composition
  mainImageScale?: number;
  mainImageX?: number;
  mainImageY?: number;

  // Style props
  brightness?: number;
  contrast?: number;
  saturation?: number;
  sepia?: number;
  hueRotate?: number;
  roundedCorners?: number;
  backgroundBlur?: number;
  vignette?: number;
  
  // Gradient
  gradientType?: GradientType;
  gradientStartColor?: string;
  gradientEndColor?: string;
  gradientAngle?: number;
  gradientOpacity?: number;

  // Typography
  fontFamily?: FontFamily;
  baseFontSize?: number;
  textColor?: string;
  textYOffset?: number;
  textXOffset?: number;
  textAlign?: TextAlign;
  letterSpacing?: number;
  lineHeight?: number;
  textShadowColor?: string;
  textShadowBlur?: number;
  textStrokeColor?: string;
  textStrokeWidth?: number;
  textBackdrop?: TextBackdropType;
  textEffect?: TextEffect;
  textStyles?: TextStyle[];
  
  // Interaction
  onTextDragStart?: () => void;
  onTextDrag?: (dx: number, dy: number) => void;
  onTextDragEnd?: () => void;

  onMainImageDragStart?: () => void;
  onMainImageDrag?: (dx: number, dy: number) => void;
  onMainImageDragEnd?: () => void;
}

export interface CanvasHandle {
  getSnapshot: () => string;
}

// Helper: Lighten hex color
const lightenColor = (hex: string, percent: number) => {
    const num = parseInt(hex.replace('#', ''), 16);
    const amt = Math.round(2.55 * percent);
    const R = (num >> 16) + amt;
    const G = (num >> 8 & 0x00FF) + amt;
    const B = (num & 0x0000FF) + amt;
    return '#' + (0x1000000 + (R<255?R<1?0:R:255)*0x10000 + (G<255?G<1?0:G:255)*0x100 + (B<255?B<1?0:B:255)).toString(16).slice(1);
};

// Helper: Convert hex to rgba
const hexToRgba = (hex: string, alpha: number) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
};

const CanvasPreview = forwardRef<CanvasHandle, CanvasPreviewProps>(({ 
  mainImage, 
  backgroundImage, 
  textOverlay,
  width = 360, 
  height = 640, 
  mainImageScale = 1,
  mainImageX = 0,
  mainImageY = 0,
  brightness = 100,
  contrast = 100,
  saturation = 100,
  sepia = 0,
  hueRotate = 0,
  roundedCorners = 0,
  vignette = 0,
  gradientType = 'linear',
  gradientStartColor = '#000000',
  gradientEndColor = '#000000',
  gradientAngle = 0,
  gradientOpacity = 0.8,
  backgroundBlur = 0,
  fontFamily = 'Inter',
  baseFontSize = 40,
  textColor = '#FFFFFF',
  textYOffset = 0,
  textXOffset = 0,
  textAlign = 'center',
  letterSpacing = 0,
  lineHeight = 1.2,
  textShadowColor = 'rgba(0,0,0,0.8)',
  textShadowBlur = 12,
  textStrokeColor = 'transparent',
  textStrokeWidth = 0,
  textBackdrop = 'none',
  textEffect = 'none',
  textStyles = [],
  onTextDragStart,
  onTextDrag,
  onTextDragEnd,
  onMainImageDragStart,
  onMainImageDrag,
  onMainImageDragEnd
}, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textBoundsRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const imageBoundsRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  
  const isDraggingRef = useRef(false);
  const draggingTargetRef = useRef<'text' | 'image' | null>(null);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  
  const [cursor, setCursor] = useState('default');

  useImperativeHandle(ref, () => ({
    getSnapshot: () => {
      if (canvasRef.current) {
        return canvasRef.current.toDataURL('image/png');
      }
      return '';
    }
  }));

  // --- Drawing Logic ---
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Reset transform and clear
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.filter = 'none';

    // 1. Fill Background
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, width, height);

    const loadAndDraw = async () => {
      // Draw Background Image
      if (backgroundImage) {
        const bgImg = new Image();
        bgImg.src = backgroundImage;
        await new Promise((r) => { bgImg.onload = r; });
        
        ctx.save();
        if (backgroundBlur > 0) {
            ctx.filter = `blur(${backgroundBlur}px)`;
        }
        drawCover(ctx, bgImg, width, height, 0.5); 
        ctx.restore();
      }

      // Draw Main Image
      if (mainImage) {
        const mainImg = new Image();
        mainImg.src = mainImage;
        await new Promise((r) => { mainImg.onload = r; });
        
        ctx.save();
        // Extended Filter Stack
        ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) sepia(${sepia}%) hue-rotate(${hueRotate}deg)`;
        
        // Calculate and store bounds
        const bounds = calculateImageBounds(mainImg, width, height, mainImageScale, mainImageX, mainImageY);
        imageBoundsRef.current = bounds;
        
        drawContainWithBounds(ctx, mainImg, bounds, roundedCorners);
        ctx.restore();
      } else {
        imageBoundsRef.current = null;
      }

      // Draw Vignette (Radial Darkening Edges)
      if (vignette > 0) {
          ctx.save();
          const gr = ctx.createRadialGradient(width/2, height/2, height * 0.3, width/2, height/2, height * 0.8);
          gr.addColorStop(0, 'rgba(0,0,0,0)');
          gr.addColorStop(1, `rgba(0,0,0,${vignette * 0.9})`);
          ctx.fillStyle = gr;
          ctx.fillRect(0,0, width, height);
          ctx.restore();
      }

      // Draw Gradient Overlay
      if (gradientOpacity > 0) {
        ctx.save();
        ctx.globalAlpha = gradientOpacity;
        
        if (gradientType === 'radial') {
           const cx = width / 2;
           const cy = height / 2;
           const radius = Math.max(width, height) * 0.8;
           const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
           gradient.addColorStop(0, gradientStartColor);
           gradient.addColorStop(1, gradientEndColor);
           ctx.fillStyle = gradient;
        } else {
           // Angle calculation for linear gradient
           // CSS-like: 0deg is Top to Bottom? No, CSS 0deg is Bottom to Top. 
           // Let's use standard unit circle or CSS convention. Let's do CSS convention: 180deg = top to bottom.
           const angleRad = (gradientAngle - 90) * (Math.PI / 180);
           
           // Calculate gradient points on a large circle covering the canvas
           const r = Math.sqrt(width * width + height * height) / 2;
           const cx = width / 2;
           const cy = height / 2;
           
           const x1 = cx + Math.cos(angleRad) * r;
           const y1 = cy + Math.sin(angleRad) * r;
           const x0 = cx - Math.cos(angleRad) * r;
           const y0 = cy - Math.sin(angleRad) * r;

           const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
           gradient.addColorStop(0, gradientStartColor);
           gradient.addColorStop(1, gradientEndColor);
           ctx.fillStyle = gradient;
        }
        
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      // --- Advanced Text Rendering ---
      if (textOverlay) {
        renderRichText(ctx);
      } else {
          textBoundsRef.current = null;
      }
    };

    // Helper function to render text character by character
    const renderRichText = (ctx: CanvasRenderingContext2D) => {
        // 1. Font Setup
        // Use user defined baseFontSize
        let fontSize = baseFontSize;
        
        const isDisplayFont = ['Bebas Neue', 'Oswald', 'Anton', 'Righteous', 'Amatic SC', 'Great Vibes', 'Cinzel'].includes(fontFamily);
        let fontWeight = isDisplayFont ? '400' : '700';

        // 2. Word Wrapping & Line Calculation
        ctx.font = `${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;

        const words = textOverlay.split(' ');
        const lines: { text: string; startIdx: number }[] = [];
        let currentLine = '';
        let currentLineStartIdx = 0;
        let charCounter = 0; // Tracks global character index

        const maxWidth = width * 0.85;

        for (let n = 0; n < words.length; n++) {
            const testLine = currentLine + words[n] + ' ';
            const metrics = ctx.measureText(testLine);
            const testWidth = metrics.width + (testLine.length * letterSpacing);
            
            if (testWidth > maxWidth && n > 0) {
                lines.push({ text: currentLine, startIdx: currentLineStartIdx });
                currentLine = words[n] + ' ';
                currentLineStartIdx = charCounter;
            } else {
                currentLine = testLine;
            }
            charCounter += words[n].length + 1; // +1 for space
        }
        lines.push({ text: currentLine, startIdx: currentLineStartIdx });

        // 3. Layout Calculation
        const finalLineHeight = fontSize * lineHeight;
        const totalHeight = lines.length * finalLineHeight;
        const startY = (height - (height * 0.1)) + textYOffset - totalHeight; 
        const centerX = (width / 2) + textXOffset;
        let maxLineWidth = 0;
        
        // Use reversed styles array for priority
        const reversedStyles = [...textStyles].reverse();

        // 4. Drawing Loop
        lines.forEach((lineObj, lineIndex) => {
            const lineY = startY + (lineIndex * finalLineHeight);
            
            // Calculate total line width
            let lineWidth = 0;
            for(let char of lineObj.text) {
                lineWidth += ctx.measureText(char).width + letterSpacing;
            }
            lineWidth -= letterSpacing;
            if(lineWidth > maxLineWidth) maxLineWidth = lineWidth;

            let cursorX = 0;
            if (textAlign === 'center') cursorX = centerX - (lineWidth / 2);
            else if (textAlign === 'left') cursorX = centerX - (maxWidth / 2);
            else if (textAlign === 'right') cursorX = centerX + (maxWidth / 2) - lineWidth;

            // --- Pass 1: Backgrounds & Backdrops ---
            let bgCursorX = cursorX;
            for (let i = 0; i < lineObj.text.length; i++) {
                const char = lineObj.text[i];
                const charWidth = ctx.measureText(char).width;
                const globalIndex = lineObj.startIdx + i;
                
                const style = reversedStyles.find(s => globalIndex >= s.startIndex && globalIndex < s.endIndex);
                
                // Determine Background Color
                let bgColor = style?.backgroundColor;
                let isGlobalBackdrop = false;

                if (!bgColor && textBackdrop !== 'none' && char.trim() !== '') {
                    isGlobalBackdrop = true;
                    // Global backdrop logic
                    if (textBackdrop === 'solid') bgColor = '#000000';
                    if (textBackdrop === 'glass') bgColor = 'rgba(255, 255, 255, 0.15)';
                    if (textBackdrop === 'neon') bgColor = 'rgba(0, 0, 0, 0.8)';
                    if (textBackdrop === 'brush') bgColor = 'rgba(0, 0, 0, 0.6)';
                    if (textBackdrop === 'tape') bgColor = 'rgba(253, 244, 255, 0.9)'; // whitish-pinkish
                    if (textBackdrop === 'sketch') bgColor = 'transparent';
                    if (textBackdrop === 'glitch-box') bgColor = 'rgba(10, 10, 10, 0.9)';
                    if (textBackdrop === 'comic') bgColor = '#FFFFFF';
                    if (textBackdrop === 'gradient-pop') bgColor = '#ec4899'; // Default vibrant pink if not set
                    if (textBackdrop === 'marker') bgColor = '#fde047'; // Yellow highlighter default
                    if (textBackdrop === 'paper') bgColor = '#f3f4f6'; // Paper color
                }

                if (bgColor || (isGlobalBackdrop && textBackdrop === 'sketch')) {
                    ctx.save();
                    
                    const padX = letterSpacing / 2 + 6;
                    const padY = fontSize * 0.1;
                    const h = finalLineHeight * 0.95;
                    const y = lineY - fontSize * 0.85;

                    // Apply individual opacity to backdrop too if style is specific
                    if (style?.opacity !== undefined && bgColor === style.backgroundColor) {
                        ctx.globalAlpha = style.opacity;
                    }

                    if (textBackdrop === 'tape' && isGlobalBackdrop) {
                        const seed = (lineIndex * 99) + i;
                        const rot = (Math.sin(seed * 123.45) * 0.05); 
                        const cx = bgCursorX + (charWidth/2);
                        const cy = y + (h/2);
                        
                        ctx.translate(cx, cy);
                        ctx.rotate(rot);
                        ctx.translate(-cx, -cy);
                        
                        ctx.fillStyle = bgColor!;
                        ctx.fillRect(bgCursorX - padX, y, charWidth + letterSpacing + padX, h);
                        ctx.shadowColor = 'rgba(0,0,0,0.2)';
                        ctx.shadowBlur = 2;
                    }
                    else if (textBackdrop === 'sketch' && isGlobalBackdrop) {
                        ctx.strokeStyle = style?.color || textColor;
                        ctx.lineWidth = 1.5;
                        const seed = (lineIndex * 77) + i;
                        for (let k = 0; k < 2; k++) {
                            const ox = Math.sin((seed + k) * 10) * 3;
                            const oy = Math.cos((seed + k) * 20) * 3;
                            ctx.strokeRect(bgCursorX - padX + ox, y + oy, charWidth + letterSpacing + padX, h);
                        }
                    }
                    else if (textBackdrop === 'glitch-box' && isGlobalBackdrop) {
                        ctx.fillStyle = '#06b6d4'; 
                        ctx.fillRect(bgCursorX - padX - 3, y - 2, charWidth + letterSpacing + padX, h);
                        ctx.fillStyle = '#ef4444'; 
                        ctx.fillRect(bgCursorX - padX + 3, y + 2, charWidth + letterSpacing + padX, h);
                        ctx.fillStyle = bgColor!;
                        ctx.fillRect(bgCursorX - padX, y, charWidth + letterSpacing + padX, h);
                    }
                    else if (textBackdrop === 'brush' && isGlobalBackdrop) {
                        ctx.fillStyle = bgColor!;
                        ctx.beginPath();
                        ctx.roundRect(bgCursorX - padX, y, charWidth + letterSpacing + padX, h, 6);
                        ctx.fill();
                    }
                    else if (textBackdrop === 'comic' && isGlobalBackdrop) {
                        ctx.fillStyle = '#000000';
                        // Shadow offset
                        ctx.fillRect(bgCursorX - padX + 4, y + 4, charWidth + letterSpacing + padX, h);
                        
                        ctx.fillStyle = bgColor!;
                        ctx.beginPath();
                        ctx.rect(bgCursorX - padX, y, charWidth + letterSpacing + padX, h);
                        ctx.fill();
                        ctx.lineWidth = 2;
                        ctx.strokeStyle = '#000000';
                        ctx.stroke();
                    }
                    else if (textBackdrop === 'gradient-pop' && isGlobalBackdrop) {
                        const grad = ctx.createLinearGradient(bgCursorX, y, bgCursorX, y + h);
                        grad.addColorStop(0, bgColor!);
                        grad.addColorStop(1, lightenColor(bgColor!, 20)); 
                        ctx.fillStyle = grad;
                        ctx.beginPath();
                        ctx.roundRect(bgCursorX - padX, y, charWidth + letterSpacing + padX, h, 8);
                        ctx.fill();
                    }
                    else if (textBackdrop === 'marker' && isGlobalBackdrop) {
                         ctx.fillStyle = bgColor!;
                         ctx.globalAlpha = 0.6 * (style?.opacity ?? 1);
                         // Uneven highlighter edges
                         ctx.beginPath();
                         const seed = (lineIndex * 13) + i;
                         const rh = Math.sin(seed) * 2;
                         ctx.moveTo(bgCursorX - padX, y + 2);
                         ctx.lineTo(bgCursorX + charWidth + letterSpacing + padX, y + 2 + rh);
                         ctx.lineTo(bgCursorX + charWidth + letterSpacing + padX - 1, y + h - 2);
                         ctx.lineTo(bgCursorX - padX + 1, y + h - 2 + rh);
                         ctx.fill();
                         ctx.globalAlpha = 1.0;
                    }
                    else if (textBackdrop === 'paper' && isGlobalBackdrop) {
                         ctx.fillStyle = bgColor!;
                         // Jagged edges simulation
                         ctx.beginPath();
                         ctx.moveTo(bgCursorX - padX, y);
                         // Top
                         ctx.lineTo(bgCursorX + charWidth + letterSpacing + padX, y);
                         // Right jagged
                         let steps = 4;
                         let segH = h / steps;
                         for(let s=1; s<=steps; s++) {
                             const j = (s % 2 === 0) ? 2 : -2;
                             ctx.lineTo(bgCursorX + charWidth + letterSpacing + padX + j, y + (s * segH));
                         }
                         // Bottom
                         ctx.lineTo(bgCursorX - padX, y + h);
                         // Left jagged
                         for(let s=steps-1; s>=0; s--) {
                            const j = (s % 2 === 0) ? -2 : 2;
                            ctx.lineTo(bgCursorX - padX + j, y + (s * segH));
                         }
                         ctx.fill();
                         // Texture dots
                         ctx.fillStyle = 'rgba(0,0,0,0.05)';
                         ctx.beginPath();
                         ctx.arc(bgCursorX, y + h/2, 2, 0, Math.PI * 2);
                         ctx.fill();
                    }
                    else {
                         // Standard Backdrops
                         ctx.fillStyle = bgColor!;
                         // Neon Glow
                         if (textBackdrop === 'neon' && isGlobalBackdrop) {
                             ctx.shadowColor = textColor;
                             ctx.shadowBlur = 10;
                         }
                         // Glass Border
                         if (textBackdrop === 'glass' && isGlobalBackdrop) {
                             ctx.strokeStyle = 'rgba(255,255,255,0.3)';
                             ctx.lineWidth = 1;
                             ctx.strokeRect(bgCursorX - padX, y, charWidth + letterSpacing + (padX), h);
                         }
                         ctx.fillRect(bgCursorX - padX, y, charWidth + letterSpacing + padX, h);
                    }

                    ctx.restore();
                }
                bgCursorX += charWidth + letterSpacing;
            }

            // --- Pass 2: Text Effects (Glitch, Echo, Gradient, etc.) ---
            let effectCursorX = cursorX;
            for (let i = 0; i < lineObj.text.length; i++) {
                const char = lineObj.text[i];
                if (!char) continue;
                
                const style = reversedStyles.find(s => lineObj.startIdx + i >= s.startIndex && lineObj.startIdx + i < s.endIndex);
                const fillColor = style?.color || textColor;
                
                // Opacity
                const opacity = style?.opacity !== undefined ? style.opacity : 1;

                if (style?.fontWeight === 'bold') {
                    ctx.font = `bold ${fontSize}px "${fontFamily}", sans-serif`;
                } else {
                    ctx.font = `${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;
                }

                ctx.save();
                ctx.globalAlpha = opacity;
                
                if (textEffect === 'echo') {
                    ctx.fillStyle = fillColor;
                    ctx.globalAlpha = 0.3 * opacity;
                    ctx.fillText(char, effectCursorX - 4, lineY - 4);
                    ctx.globalAlpha = 0.1 * opacity;
                    ctx.fillText(char, effectCursorX - 8, lineY - 8);
                } else if (textEffect === 'glitch') {
                    ctx.globalCompositeOperation = 'lighten';
                    ctx.fillStyle = '#00FFFF'; // Cyan
                    ctx.fillText(char, effectCursorX + 3, lineY);
                    ctx.fillStyle = '#FF0000'; // Red
                    ctx.fillText(char, effectCursorX - 3, lineY);
                    ctx.globalCompositeOperation = 'source-over';
                } else if (textEffect === 'shadow-3d') {
                    ctx.fillStyle = '#000000';
                    ctx.fillText(char, effectCursorX + 1, lineY + 1);
                    ctx.fillText(char, effectCursorX + 2, lineY + 2);
                    ctx.fillText(char, effectCursorX + 3, lineY + 3);
                    ctx.fillText(char, effectCursorX + 4, lineY + 4);
                }

                ctx.restore();
                effectCursorX += ctx.measureText(char).width + letterSpacing;
            }

            // --- Pass 3: Main Text Stroke & Fill ---
            let textCursorX = cursorX;
            for (let i = 0; i < lineObj.text.length; i++) {
                const char = lineObj.text[i];
                if (!char) continue;

                const charWidth = ctx.measureText(char).width;
                const globalIndex = lineObj.startIdx + i;
                
                const style = reversedStyles.find(s => globalIndex >= s.startIndex && globalIndex < s.endIndex);
                
                ctx.save();
                
                // Opacity for main text
                if (style?.opacity !== undefined) {
                    ctx.globalAlpha = style.opacity;
                }
                
                if (style?.fontWeight === 'bold') {
                    ctx.font = `bold ${fontSize}px "${fontFamily}", sans-serif`;
                }

                // Shadow
                if (textBackdrop !== 'neon') {
                    ctx.shadowColor = style?.shadowColor || textShadowColor;
                    ctx.shadowBlur = textShadowBlur;
                    ctx.shadowOffsetY = 2;
                }

                // Stroke (Outline) - Per character override
                const strokeC = style?.strokeColor || (textStrokeWidth > 0 ? textStrokeColor : 'transparent');
                const strokeW = textStrokeWidth; // keep width global for consistency for now, or use style if we added it

                if (strokeW > 0 && strokeC !== 'transparent') {
                    ctx.lineWidth = strokeW;
                    ctx.strokeStyle = strokeC;
                    ctx.strokeText(char, textCursorX, lineY);
                }
                
                // Fill Color Logic
                // Priority: 1. Individual Gradient, 2. Individual Color, 3. Global Effect, 4. Global Color
                
                if (style?.gradient) {
                    const g = style.gradient;
                    // Vertical Gradient relative to line height
                    const grad = ctx.createLinearGradient(textCursorX, lineY - fontSize, textCursorX, lineY);
                    if (g.colors.length > 0) {
                        g.colors.forEach((c, idx) => {
                            grad.addColorStop(idx / (Math.max(g.colors.length - 1, 1)), c);
                        });
                    }
                    ctx.fillStyle = grad;
                } else if (style?.color) {
                    ctx.fillStyle = style.color;
                } else if (textEffect === 'gradient-gold') {
                    const gradient = ctx.createLinearGradient(textCursorX, lineY - fontSize, textCursorX, lineY);
                    gradient.addColorStop(0, '#FDE68A'); 
                    gradient.addColorStop(0.5, '#D97706'); 
                    gradient.addColorStop(1, '#FDE68A');
                    ctx.fillStyle = gradient;
                } else if (textEffect === 'gradient-sunset') {
                    const gradient = ctx.createLinearGradient(textCursorX, lineY - fontSize, textCursorX, lineY);
                    gradient.addColorStop(0, '#F472B6'); 
                    gradient.addColorStop(1, '#F59E0B'); 
                    ctx.fillStyle = gradient;
                } else {
                    ctx.fillStyle = textColor;
                }
                
                ctx.fillText(char, textCursorX, lineY);
                
                ctx.restore();
                
                textCursorX += charWidth + letterSpacing;
            }
        });

        // 5. Update Bounds for Hit Testing
        textBoundsRef.current = {
            x: centerX - (maxLineWidth / 2) - 20,
            y: startY - fontSize,
            w: maxLineWidth + 40,
            h: totalHeight + 20
        };
    };

    loadAndDraw();

  }, [
      mainImage, backgroundImage, textOverlay, width, height, 
      mainImageScale, mainImageX, mainImageY, 
      brightness, contrast, saturation, sepia, hueRotate, roundedCorners, vignette,
      gradientType, gradientStartColor, gradientEndColor, gradientAngle, gradientOpacity, backgroundBlur, 
      fontFamily, baseFontSize, textColor, textYOffset, textXOffset,
      textAlign, letterSpacing, lineHeight, textShadowColor, textShadowBlur, 
      textStrokeColor, textStrokeWidth, textBackdrop, textStyles, textEffect
    ]);

  // --- Interaction Logic ---
  
  const getMousePos = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    let clientX, clientY;
    if ('touches' in e) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
    } else {
        clientX = (e as React.MouseEvent).clientX;
        clientY = (e as React.MouseEvent).clientY;
    }

    return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY
    };
  };

  const isHit = (pos: {x: number, y: number}, bounds: {x: number, y: number, w: number, h: number} | null) => {
      if (!bounds) return false;
      return (
        pos.x >= bounds.x && 
        pos.x <= bounds.x + bounds.w && 
        pos.y >= bounds.y && 
        pos.y <= bounds.y + bounds.h
      );
  };

  const handleMouseDown = (e: React.MouseEvent | React.TouchEvent) => {
    const pos = getMousePos(e);
    
    // Check Text Hit first (higher priority)
    if (textBoundsRef.current && isHit(pos, textBoundsRef.current) && onTextDragStart) {
        isDraggingRef.current = true;
        draggingTargetRef.current = 'text';
        lastPosRef.current = pos;
        onTextDragStart();
        setCursor('grabbing');
        return;
    }

    // Check Main Image Hit
    if (imageBoundsRef.current && isHit(pos, imageBoundsRef.current) && onMainImageDragStart) {
        isDraggingRef.current = true;
        draggingTargetRef.current = 'image';
        lastPosRef.current = pos;
        onMainImageDragStart();
        setCursor('move');
        return;
    }
  };

  const handleMouseMove = (e: React.MouseEvent | React.TouchEvent) => {
    const pos = getMousePos(e);
    
    // Update cursor hover state if not dragging
    if (!isDraggingRef.current) {
        if (isHit(pos, textBoundsRef.current)) {
            setCursor('grab');
        } else if (isHit(pos, imageBoundsRef.current)) {
            setCursor('move');
        } else {
            setCursor('default');
        }
    }

    if (isDraggingRef.current && lastPosRef.current) {
        const dx = pos.x - lastPosRef.current.x;
        const dy = pos.y - lastPosRef.current.y;
        
        if (draggingTargetRef.current === 'text' && onTextDrag) {
            onTextDrag(dx, dy);
        } else if (draggingTargetRef.current === 'image' && onMainImageDrag) {
            onMainImageDrag(dx, dy);
        }

        lastPosRef.current = pos;
    }
  };

  const handleMouseUp = () => {
    if (isDraggingRef.current) {
        if (draggingTargetRef.current === 'text' && onTextDragEnd) {
            onTextDragEnd();
        } else if (draggingTargetRef.current === 'image' && onMainImageDragEnd) {
            onMainImageDragEnd();
        }

        isDraggingRef.current = false;
        draggingTargetRef.current = null;
        lastPosRef.current = null;
        
        // Reset cursor logic
        setCursor('default'); 
    }
  };

  // Helper: Draw image cover (crop to fill)
  const drawCover = (ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number, opacity = 1) => {
    ctx.save();
    ctx.globalAlpha = opacity;
    const ratio = Math.max(w / img.width, h / img.height);
    const centerShift_x = (w - img.width * ratio) / 2;
    const centerShift_y = (h - img.height * ratio) / 2;
    ctx.drawImage(img, 0, 0, img.width, img.height, centerShift_x, centerShift_y, img.width * ratio, img.height * ratio);
    ctx.restore();
  };

  // Helper: Calculate image bounds
  const calculateImageBounds = (img: HTMLImageElement, w: number, h: number, scale: number, offsetX: number, offsetY: number) => {
    const baseRatio = Math.min(w / img.width, h / img.height);
    const finalRatio = baseRatio * scale;
    const targetW = img.width * finalRatio;
    const targetH = img.height * finalRatio;
    const centerX = (w / 2) + offsetX;
    const centerY = (h / 2) + offsetY;
    const x = centerX - (targetW / 2);
    const y = centerY - (targetH / 2);
    return { x, y, w: targetW, h: targetH };
  };

  // Helper: Draw image contain using pre-calculated bounds
  const drawContainWithBounds = (
      ctx: CanvasRenderingContext2D, 
      img: HTMLImageElement, 
      bounds: { x: number, y: number, w: number, h: number },
      radius: number
  ) => {
    if (radius > 0) {
      ctx.beginPath();
      // Ensure radius doesn't exceed half the dimension
      const r = Math.min(radius, Math.min(bounds.w, bounds.h) / 2);
      ctx.roundRect(bounds.x, bounds.y, bounds.w, bounds.h, r);
      ctx.clip();
    }
    ctx.drawImage(img, 0, 0, img.width, img.height, bounds.x, bounds.y, bounds.w, bounds.h);
  };

  return (
    <canvas 
      ref={canvasRef} 
      width={width} 
      height={height} 
      style={{ cursor }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onTouchStart={handleMouseDown}
      onTouchMove={handleMouseMove}
      onTouchEnd={handleMouseUp}
      className="shadow-2xl rounded-lg border border-zinc-700 bg-black max-w-full h-auto touch-none"
    />
  );
});

export default CanvasPreview;