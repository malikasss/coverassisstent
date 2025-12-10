import { GoogleGenAI, Type } from "@google/genai";
import { AspectRatio, ImageSize } from "../types";

// Ensure API key is present
const apiKey = process.env.API_KEY;
if (!apiKey) {
  console.error("API_KEY is missing from environment variables.");
}

const ai = new GoogleGenAI({ apiKey: apiKey || 'dummy-key-for-build' });

/**
 * Edits an existing image using Gemini 2.5 Flash Image based on a prompt.
 * Great for style transfer, color correction, and adding effects.
 */
export const editImageWithAI = async (
  imageBase64: string,
  prompt: string
): Promise<string> => {
  try {
    // Remove header if present
    const cleanBase64 = imageBase64.replace(/^data:image\/(png|jpeg|jpg|webp);base64,/, '');

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'image/png',
              data: cleanBase64,
            },
          },
          {
            text: `Edit this image: ${prompt}. Return only the edited image.`,
          },
        ],
      },
      config: {
        // No responseMimeType for image editing on flash-image usually, 
        // but we expect an image part in return.
      }
    });

    // Extract image from response
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData && part.inlineData.data) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
    
    throw new Error("No image data returned from Gemini.");
  } catch (error) {
    console.error("Error editing image:", error);
    throw error;
  }
};

/**
 * Generates a new image from scratch using Gemini 3 Pro Image Preview.
 * Supports high resolution and specific aspect ratios.
 */
export const generateImageWithAI = async (
  prompt: string,
  aspectRatio: AspectRatio,
  size: ImageSize
): Promise<string> => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-pro-image-preview',
      contents: {
        parts: [{ text: prompt }],
      },
      config: {
        imageConfig: {
          aspectRatio: aspectRatio,
          imageSize: size,
        },
      },
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData && part.inlineData.data) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
    
    throw new Error("No image generated.");
  } catch (error) {
    console.error("Error generating image:", error);
    throw error;
  }
};

/**
 * Analyzes an image to provide design recommendations (colors, composition).
 * Uses Gemini 3 Pro Preview.
 */
export const analyzeImageContent = async (
  imageBase64: string
): Promise<{ suggestions: string; colors: string[] }> => {
  try {
    const cleanBase64 = imageBase64.replace(/^data:image\/(png|jpeg|jpg|webp);base64,/, '');

    const response = await ai.models.generateContent({
      model: 'gemini-3-pro-preview',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'image/png',
              data: cleanBase64,
            },
          },
          {
            text: `Analyze this image for a graphic design context. 
            1. Suggest a 3-color palette (hex codes) that matches the vibe.
            2. Provide brief advice on where to place text (top, bottom, center) to avoid obscuring the subject.
            Output JSON format.`,
          },
        ],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
            type: Type.OBJECT,
            properties: {
                colors: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: "List of hex color codes"
                },
                suggestions: {
                    type: Type.STRING,
                    description: "Design advice text"
                }
            }
        }
      },
    });

    const result = JSON.parse(response.text || '{}');
    return {
      colors: result.colors || ['#FFFFFF', '#000000'],
      suggestions: result.suggestions || 'No suggestions available.',
    };
  } catch (error) {
    console.error("Error analyzing image:", error);
    return { colors: [], suggestions: "Failed to analyze image." };
  }
};
