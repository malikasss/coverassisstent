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
  
  textFillType?: 'solid' | 'linear' | 'radial';
  textColor?: string;
  textGradientStartColor?: string;
  textGradientEndColor?: string;
  textGradientAngle?: number;
  textOpacity?: number;
  
  textYOffset?: number;
  textXOffset?: number;
  textAlign?: TextAlign;
  letterSpacing?: number;
  lineHeight?: number;
  
  textShadowColor?: string;
  textShadowBlur?: number;
  textShadowOffsetX?: number;
  textShadowOffsetY?: number;
  textShadowOpacity?: number;

  textStrokeColor?: string;
  textStrokeWidth?: number;
  textStrokeOpacity?: number;

  textBackdrop?: TextBackdropType;
  textBackdropColor?: string;
  textBackdropOpacity?: number;
  textBackdropPadding?: number;
  textBackdropCornerRadius?: number;
  textBackdropGradientType?: 'none' | 'linear' | 'radial';
  textBackdropGradientStart?: string;
  textBackdropGradientEnd?: string;
  textBackdropGradientAngle?: number;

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

// Helper: Draw image covering canvas (object-fit: cover)
const drawCover = (
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  canvasWidth: number,
  canvasHeight: number,
  alignment: number = 0.5
) => {
  const imgRatio = img.width / img.height;
  const canvasRatio = canvasWidth / canvasHeight;
  
  let drawWidth = canvasWidth;
  let drawHeight = canvasHeight;
  let offsetX = 0;
  let offsetY = 0;

  if (imgRatio > canvasRatio) {
    drawHeight = canvasHeight;
    drawWidth = drawHeight * imgRatio;
    offsetY = 0;
    offsetX = (canvasWidth - drawWidth) * alignment;
  } else {
    drawWidth = canvasWidth;
    drawHeight = drawWidth / imgRatio;
    offsetX = 0;
    offsetY = (canvasHeight - drawHeight) * alignment;
  }

  ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
};

// Helper: Calculate bounds for contained image with scaling and positioning
const calculateImageBounds = (
    img: HTMLImageElement,
    canvasWidth: number,
    canvasHeight: number,
    scale: number,
    offsetX: number,
    offsetY: number
) => {
    const imgRatio = img.width / img.height;
    const canvasRatio = canvasWidth / canvasHeight;

    let baseW, baseH;

    if (imgRatio > canvasRatio) {
        baseW = canvasWidth;
        baseH = canvasWidth / imgRatio;
    } else {
        baseH = canvasHeight;
        baseW = canvasHeight * imgRatio;
    }

    const w = baseW * scale;
    const h = baseH * scale;
    
    const x = (canvasWidth - w) / 2 + offsetX;
    const y = (canvasHeight - h) / 2 + offsetY;

    return { x, y, w, h };
};

// Helper: Draw image within bounds with rounded corners
const drawContainWithBounds = (
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    bounds: { x: number, y: number, w: number, h: number },
    radius: number
) => {
    ctx.save();
    ctx.beginPath();
    if (radius > 0) {
        const r = Math.min(radius, bounds.w / 2, bounds.h / 2);
        if (ctx.roundRect) {
            ctx.roundRect(bounds.x, bounds.y, bounds.w, bounds.h, r);
        } else {
            ctx.rect(bounds.x, bounds.y, bounds.w, bounds.h);
        }
    } else {
        ctx.rect(bounds.x, bounds.y, bounds.w, bounds.h);
    }
    ctx.clip();
    ctx.drawImage(img, bounds.x, bounds.y, bounds.w, bounds.h);
    ctx.restore();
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
  
  textFillType = 'solid',
  textColor = '#FFFFFF',
  textGradientStartColor = '#FFFFFF',
  textGradientEndColor = '#000000',
  textGradientAngle = 90,
  textOpacity = 1,
  
  textYOffset = 0,
  textXOffset = 0,
  textAlign = 'center',
  letterSpacing = 0,
  lineHeight = 1.2,
  
  textShadowColor = '#000000',
  textShadowBlur = 0,
  textShadowOffsetX = 0,
  textShadowOffsetY = 0,
  textShadowOpacity = 1,

  textStrokeColor = 'transparent',
  textStrokeWidth = 0,
  textStrokeOpacity = 1,

  textBackdrop = 'none',
  textBackdropColor = '#000000',
  textBackdropOpacity = 1,
  textBackdropPadding = 10,
  textBackdropCornerRadius = 4,
  textBackdropGradientType = 'none',
  textBackdropGradientStart = '#000000',
  textBackdropGradientEnd = '#000000',
  textBackdropGradientAngle = 0,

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

      // Draw Vignette
      if (vignette > 0) {
          ctx.save();
          const gr = ctx.createRadialGradient(width/2, height/2, height * 0.3, width/2, height/2, height * 0.8);
          gr.addColorStop(0, 'rgba(0,0,0,0)');
          gr.addColorStop(1, `rgba(0,0,0,${vignette * 0.9})`);
          ctx.fillStyle = gr;
          ctx.fillRect(0,0, width, height);
          ctx.restore();
      }

      // Draw Global Gradient Overlay (Image)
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
           const angleRad = (gradientAngle - 90) * (Math.PI / 180);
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
        let fontSize = baseFontSize;
        const isDisplayFont = ['Bebas Neue', 'Oswald', 'Anton', 'Righteous', 'Amatic SC', 'Great Vibes', 'Cinzel'].includes(fontFamily);
        let fontWeight = isDisplayFont ? '400' : '700';

        ctx.font = `${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;

        // 1. Measure and Break Lines
        const words = textOverlay.split(' ');
        const lines: { text: string; startIdx: number; width: number }[] = [];
        let currentLine = '';
        let currentLineStartIdx = 0;
        let charCounter = 0; 
        const maxWidth = width * 0.85;

        for (let n = 0; n < words.length; n++) {
            const testLine = currentLine + words[n] + ' ';
            const metrics = ctx.measureText(testLine);
            const testWidth = metrics.width + (testLine.length * letterSpacing);
            
            if (testWidth > maxWidth && n > 0) {
                // Finalize previous line
                const trimmed = currentLine.trimEnd();
                const lineWidth = ctx.measureText(trimmed).width + (trimmed.length * letterSpacing);
                lines.push({ text: currentLine, startIdx: currentLineStartIdx, width: lineWidth });
                
                currentLine = words[n] + ' ';
                currentLineStartIdx = charCounter;
            } else {
                currentLine = testLine;
            }
            charCounter += words[n].length + 1; 
        }
        // Finalize last line
        const trimmed = currentLine.trimEnd();
        const lineWidth = ctx.measureText(trimmed).width + (trimmed.length * letterSpacing);
        lines.push({ text: currentLine, startIdx: currentLineStartIdx, width: lineWidth });

        // 2. Metrics & Layout
        const finalLineHeight = fontSize * lineHeight;
        const totalHeight = lines.length * finalLineHeight;
        const startY = (height - (height * 0.1)) + textYOffset - totalHeight; 
        const centerX = (width / 2) + textXOffset;
        let maxLineWidth = 0;
        lines.forEach(l => { if(l.width > maxLineWidth) maxLineWidth = l.width; });

        const reversedStyles = [...textStyles].reverse();

        // 3. Draw Backdrops (Per Line)
        const isPatternBackdrop = ['chalkboard', 'blueprint', 'barcode', 'wood-grain', 'torn-paper'].includes(textBackdrop);
        
        if (textBackdrop === 'custom' || textBackdrop === 'solid' || textBackdrop.startsWith('gradient') || isPatternBackdrop) {
             lines.forEach((lineObj, lineIndex) => {
                 const lineY = startY + (lineIndex * finalLineHeight);
                 const h = finalLineHeight * 0.95;
                 const y = lineY - fontSize * 0.85; // Align top
                 
                 let cursorX = 0;
                 if (textAlign === 'center') cursorX = centerX - (lineObj.width / 2);
                 else if (textAlign === 'left') cursorX = centerX - (maxWidth / 2);
                 else if (textAlign === 'right') cursorX = centerX + (maxWidth / 2) - lineObj.width;

                 const rectX = cursorX - textBackdropPadding;
                 const rectY = y - textBackdropPadding;
                 const rectW = lineObj.width + (textBackdropPadding * 2);
                 const rectH = h + (textBackdropPadding * 2);

                 ctx.save();
                 ctx.globalAlpha = textBackdropOpacity;
                 
                 // --- Procedural Patterns (Same as before) ---
                 if (textBackdrop === 'chalkboard') {
                     ctx.fillStyle = '#2f3e46';
                     ctx.fillRect(rectX, rectY, rectW, rectH);
                     ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.lineWidth = 2; ctx.strokeRect(rectX + 2, rectY + 2, rectW - 4, rectH - 4);
                 } else if (textBackdrop === 'blueprint') {
                     ctx.fillStyle = '#1e3a8a';
                     ctx.fillRect(rectX, rectY, rectW, rectH);
                     ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1; ctx.beginPath();
                     for(let i=rectX; i<rectX+rectW; i+=10) { ctx.moveTo(i, rectY); ctx.lineTo(i, rectY+rectH); }
                     for(let j=rectY; j<rectY+rectH; j+=10) { ctx.moveTo(rectX, j); ctx.lineTo(rectX+rectW, j); }
                     ctx.stroke();
                     ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(rectX, rectY, rectW, rectH);
                 } else if (textBackdrop === 'barcode') {
                     ctx.fillStyle = '#ffffff'; ctx.fillRect(rectX, rectY, rectW, rectH);
                     ctx.fillStyle = '#000000';
                     let bx = rectX + 5;
                     while(bx < rectX + rectW - 5) {
                         const bw = Math.random() > 0.5 ? 2 : 5;
                         if (bx + bw > rectX + rectW - 5) break;
                         ctx.fillRect(bx, rectY + 5, bw, rectH - 10);
                         bx += bw + (Math.random() > 0.5 ? 2 : 4);
                     }
                 } else if (textBackdrop === 'wood-grain') {
                     ctx.fillStyle = '#78350f'; ctx.fillRect(rectX, rectY, rectW, rectH);
                     ctx.strokeStyle = '#451a03'; ctx.lineWidth = 1; ctx.beginPath();
                     for(let i=0; i<5; i++) {
                         const sy = rectY + Math.random() * rectH;
                         ctx.moveTo(rectX, sy);
                         ctx.bezierCurveTo(rectX + rectW/3, sy + Math.random()*10 - 5, rectX + 2*rectW/3, sy + Math.random()*10 - 5, rectX + rectW, sy);
                     }
                     ctx.stroke();
                 } else if (textBackdrop === 'torn-paper') {
                     ctx.fillStyle = '#f3f4f6'; ctx.beginPath();
                     ctx.moveTo(rectX, rectY);
                     for(let i=rectX; i<=rectX+rectW; i+=5) { ctx.lineTo(i, rectY + (Math.random()*4 - 2)); }
                     ctx.lineTo(rectX+rectW, rectY+rectH);
                     for(let i=rectX+rectW; i>=rectX; i-=5) { ctx.lineTo(i, rectY+rectH + (Math.random()*4 - 2)); }
                     ctx.lineTo(rectX, rectY);
                     ctx.fill();
                     ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 4;
                 }
                 // --- Gradients & Solids ---
                 else if (textBackdropGradientType !== 'none') {
                     if (textBackdropGradientType === 'radial') {
                         const cx = cursorX + lineObj.width / 2;
                         const cy = y + h / 2;
                         const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, lineObj.width);
                         gr.addColorStop(0, textBackdropGradientStart);
                         gr.addColorStop(1, textBackdropGradientEnd);
                         ctx.fillStyle = gr;
                     } else {
                        const angleRad = (textBackdropGradientAngle - 90) * (Math.PI / 180);
                        const cx = cursorX + lineObj.width / 2;
                        const cy = y + h / 2;
                        const r = Math.max(lineObj.width, h);
                        const x0 = cx - Math.cos(angleRad) * r;
                        const y0 = cy - Math.sin(angleRad) * r;
                        const x1 = cx + Math.cos(angleRad) * r;
                        const y1 = cy + Math.sin(angleRad) * r;
                        const gr = ctx.createLinearGradient(x0, y0, x1, y1);
                        gr.addColorStop(0, textBackdropGradientStart);
                        gr.addColorStop(1, textBackdropGradientEnd);
                        ctx.fillStyle = gr;
                     }
                     ctx.beginPath();
                     if (textBackdropCornerRadius > 0) {
                        const r = Math.min(textBackdropCornerRadius, rectH/2);
                        ctx.roundRect(rectX, rectY, rectW, rectH, r);
                     } else { ctx.rect(rectX, rectY, rectW, rectH); }
                     ctx.fill();
                 } else if (textBackdrop === 'custom' || textBackdrop === 'solid') {
                     ctx.fillStyle = textBackdropColor;
                     ctx.beginPath();
                     if (textBackdropCornerRadius > 0) {
                         const r = Math.min(textBackdropCornerRadius, rectH/2);
                         ctx.roundRect(rectX, rectY, rectW, rectH, r);
                     } else { ctx.rect(rectX, rectY, rectW, rectH); }
                     ctx.fill();
                 }
                 ctx.restore();
             });
        } else if (textBackdrop !== 'none') {
            // ... (Artistic presets per character logic remains same) ...
             lines.forEach((lineObj, lineIndex) => {
                const lineY = startY + (lineIndex * finalLineHeight);
                let cursorX = 0;
                if (textAlign === 'center') cursorX = centerX - (lineObj.width / 2);
                else if (textAlign === 'left') cursorX = centerX - (maxWidth / 2);
                else if (textAlign === 'right') cursorX = centerX + (maxWidth / 2) - lineObj.width;

                let bgCursorX = cursorX;
                for (let i = 0; i < lineObj.text.length; i++) {
                    const char = lineObj.text[i];
                    const charWidth = ctx.measureText(char).width;
                    const style = reversedStyles.find(s => (lineObj.startIdx + i) >= s.startIndex && (lineObj.startIdx + i) < s.endIndex);
                    let bgColor = style?.backgroundColor;
                    let isGlobal = false;
                    if (!bgColor) {
                         isGlobal = true;
                         if (textBackdrop === 'glass') bgColor = 'rgba(255, 255, 255, 0.15)';
                         else if (textBackdrop === 'neon') bgColor = 'rgba(0, 0, 0, 0.8)';
                         else if (textBackdrop === 'brush') bgColor = 'rgba(0, 0, 0, 0.6)';
                         else if (textBackdrop === 'tape') bgColor = 'rgba(253, 244, 255, 0.9)';
                         else if (textBackdrop === 'sketch') bgColor = 'transparent';
                         else if (textBackdrop === 'glitch-box') bgColor = 'rgba(10, 10, 10, 0.9)';
                         else if (textBackdrop === 'comic') bgColor = '#FFFFFF';
                         else if (textBackdrop === 'gradient-pop') bgColor = '#ec4899';
                         else if (textBackdrop === 'marker') bgColor = '#fde047';
                         else if (textBackdrop === 'paper') bgColor = '#f3f4f6';
                    }
                    if (bgColor && char.trim() !== '') {
                        ctx.save();
                        const padX = letterSpacing / 2 + 6;
                        const h = finalLineHeight * 0.95;
                        const y = lineY - fontSize * 0.85;
                        if (isGlobal && textBackdrop === 'tape') {
                            const seed = (lineIndex * 99) + i;
                            const rot = (Math.sin(seed * 123.45) * 0.05); 
                            const cx = bgCursorX + (charWidth/2);
                            const cy = y + (h/2);
                            ctx.translate(cx, cy);
                            ctx.rotate(rot);
                            ctx.translate(-cx, -cy);
                        }
                        ctx.fillStyle = bgColor;
                        if (textBackdrop === 'marker') ctx.globalAlpha = 0.6;
                        ctx.fillRect(bgCursorX - padX, y, charWidth + letterSpacing + padX, h);
                        ctx.restore();
                    }
                    bgCursorX += charWidth + letterSpacing;
                }
             });
        }

        // 4. Draw Text
        lines.forEach((lineObj, lineIndex) => {
            const lineY = startY + (lineIndex * finalLineHeight);
            let cursorX = 0;
            if (textAlign === 'center') cursorX = centerX - (lineObj.width / 2);
            else if (textAlign === 'left') cursorX = centerX - (maxWidth / 2);
            else if (textAlign === 'right') cursorX = centerX + (maxWidth / 2) - lineObj.width;
            
            let textCursorX = cursorX;
            for (let i = 0; i < lineObj.text.length; i++) {
                const char = lineObj.text[i];
                if (!char) continue;

                const charWidth = ctx.measureText(char).width;
                const style = reversedStyles.find(s => (lineObj.startIdx + i) >= s.startIndex && (lineObj.startIdx + i) < s.endIndex);
                
                ctx.save();
                
                // Bold override
                if (style?.fontWeight === 'bold') {
                    ctx.font = `bold ${fontSize}px "${fontFamily}", sans-serif`;
                }

                // Opacity
                ctx.globalAlpha = style?.opacity ?? textOpacity;

                // Shadow
                const sColor = style?.shadowColor || textShadowColor;
                if (sColor !== 'transparent') {
                    ctx.shadowColor = sColor;
                    if (textShadowOpacity < 1 && sColor.startsWith('#')) {
                        const r = parseInt(sColor.slice(1,3), 16);
                        const g = parseInt(sColor.slice(3,5), 16);
                        const b = parseInt(sColor.slice(5,7), 16);
                        ctx.shadowColor = `rgba(${r},${g},${b},${textShadowOpacity})`;
                    } else if (sColor.startsWith('rgba')) {
                         // Already RGBA, use directly but modulate alpha if needed, or rely on sColor's alpha
                         ctx.shadowColor = sColor; 
                    }
                    ctx.shadowBlur = textShadowBlur;
                    ctx.shadowOffsetX = textShadowOffsetX;
                    ctx.shadowOffsetY = textShadowOffsetY;
                }

                // Stroke
                const stColor = style?.strokeColor || textStrokeColor;
                const stWidth = textStrokeWidth;
                if (stWidth > 0 && stColor !== 'transparent') {
                     ctx.strokeStyle = stColor;
                     ctx.lineWidth = stWidth;
                     ctx.globalAlpha = textStrokeOpacity;
                     ctx.strokeText(char, textCursorX, lineY);
                     ctx.globalAlpha = style?.opacity ?? textOpacity;
                }

                // Fill Logic: 1. Style Gradient -> 2. Global Gradient -> 3. Style Color -> 4. Global Color
                if (style?.gradient) {
                    const g = style.gradient;
                    const grad = ctx.createLinearGradient(textCursorX, lineY - fontSize, textCursorX, lineY);
                    g.colors.forEach((c, idx) => grad.addColorStop(idx / Math.max(g.colors.length - 1, 1), c));
                    ctx.fillStyle = grad;
                } else if (textFillType !== 'solid') {
                    // Global Gradient Fill
                    // For text gradients, we generally want them relative to the line height (top to bottom) or character width
                    // Let's do line-relative gradient for cleaner look
                    const top = lineY - fontSize;
                    const bottom = lineY;
                    const left = textCursorX;
                    const right = textCursorX + charWidth;
                    
                    if (textFillType === 'radial') {
                        const cx = left + charWidth/2;
                        const cy = top + fontSize/2;
                        const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, fontSize);
                        gr.addColorStop(0, textGradientStartColor ?? '#fff');
                        gr.addColorStop(1, textGradientEndColor ?? '#000');
                        ctx.fillStyle = gr;
                    } else {
                        // Linear
                        // Simplified angular calculation for text:
                        // 0deg = Left->Right, 90deg = Bottom->Top? CSS is Bottom->Top
                        // We will map: 0 = L->R, 90 = B->T, 180 = R->L, 270 = T->B
                        const rad = (textGradientAngle ?? 90) * (Math.PI / 180);
                        const cx = left + charWidth/2;
                        const cy = top + fontSize/2;
                        const r = Math.max(charWidth, fontSize);
                        
                        // Small Gradient Box
                        const x0 = cx - Math.cos(rad) * r;
                        const y0 = cy + Math.sin(rad) * r; // y flips in canvas
                        const x1 = cx + Math.cos(rad) * r;
                        const y1 = cy - Math.sin(rad) * r;

                        const gr = ctx.createLinearGradient(x0, y0, x1, y1);
                        gr.addColorStop(0, textGradientStartColor ?? '#fff');
                        gr.addColorStop(1, textGradientEndColor ?? '#000');
                        ctx.fillStyle = gr;
                    }

                } else if (style?.color) {
                    ctx.fillStyle = style.color;
                } else {
                    ctx.fillStyle = textColor;
                }

                ctx.fillText(char, textCursorX, lineY);
                ctx.restore();
                
                textCursorX += charWidth + letterSpacing;
            }
        });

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
      fontFamily, baseFontSize, 
      textFillType, textColor, textGradientStartColor, textGradientEndColor, textGradientAngle, textOpacity,
      textYOffset, textXOffset, textAlign, letterSpacing, lineHeight, 
      textShadowColor, textShadowBlur, textShadowOffsetX, textShadowOffsetY, textShadowOpacity,
      textStrokeColor, textStrokeWidth, textStrokeOpacity,
      textBackdrop, textBackdropColor, textBackdropOpacity, textBackdropPadding, textBackdropCornerRadius,
      textBackdropGradientType, textBackdropGradientStart, textBackdropGradientEnd, textBackdropGradientAngle,
      textStyles, textEffect
    ]);

  // --- Interaction Logic (Same as before) ---
  const getMousePos = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    let clientX, clientY;
    if ('touches' in e) { clientX = e.touches[0].clientX; clientY = e.touches[0].clientY; } 
    else { clientX = (e as React.MouseEvent).clientX; clientY = (e as React.MouseEvent).clientY; }
    return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
  };
  const isHit = (pos: {x: number, y: number}, bounds: {x: number, y: number, w: number, h: number} | null) => {
      if (!bounds) return false;
      return (pos.x >= bounds.x && pos.x <= bounds.x + bounds.w && pos.y >= bounds.y && pos.y <= bounds.y + bounds.h);
  };
  const handleMouseDown = (e: React.MouseEvent | React.TouchEvent) => {
    const pos = getMousePos(e);
    if (textBoundsRef.current && isHit(pos, textBoundsRef.current) && onTextDragStart) {
        isDraggingRef.current = true; draggingTargetRef.current = 'text'; lastPosRef.current = pos; onTextDragStart(); setCursor('grabbing'); return;
    }
    if (imageBoundsRef.current && isHit(pos, imageBoundsRef.current) && onMainImageDragStart) {
        isDraggingRef.current = true; draggingTargetRef.current = 'image'; lastPosRef.current = pos; onMainImageDragStart(); setCursor('move'); return;
    }
  };
  const handleMouseMove = (e: React.MouseEvent | React.TouchEvent) => {
    const pos = getMousePos(e);
    if (!isDraggingRef.current) {
        if (isHit(pos, textBoundsRef.current)) setCursor('grab');
        else if (isHit(pos, imageBoundsRef.current)) setCursor('move');
        else setCursor('default');
    }
    if (isDraggingRef.current && lastPosRef.current) {
        const dx = pos.x - lastPosRef.current.x; const dy = pos.y - lastPosRef.current.y;
        if (draggingTargetRef.current === 'text' && onTextDrag) onTextDrag(dx, dy);
        else if (draggingTargetRef.current === 'image' && onMainImageDrag) onMainImageDrag(dx, dy);
        lastPosRef.current = pos;
    }
  };
  const handleMouseUp = () => {
    if (isDraggingRef.current) {
        if (draggingTargetRef.current === 'text' && onTextDragEnd) onTextDragEnd();
        else if (draggingTargetRef.current === 'image' && onMainImageDragEnd) onMainImageDragEnd();
        isDraggingRef.current = false; draggingTargetRef.current = null; lastPosRef.current = null; setCursor('default'); 
    }
  };

  return (
    <canvas 
      ref={canvasRef} width={width} height={height} style={{ cursor }}
      onMouseDown={handleMouseDown} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}
      onTouchStart={handleMouseDown} onTouchMove={handleMouseMove} onTouchEnd={handleMouseUp}
      className="shadow-2xl rounded-lg border border-zinc-700 bg-black max-w-full h-auto touch-none"
    />
  );
});

export default CanvasPreview;