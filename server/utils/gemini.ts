import { GoogleGenAI } from "@google/genai";

interface RetryOptions {
  contents: any;
  config?: any;
  initialModel?: string;
}

/**
 * Executes a generateContent call with intelligent retries (for transient 503 / 429 errors)
 * and seamless model fallbacks in case a specific model is feeling overloaded.
 */
export async function generateContentWithRetry(
  ai: GoogleGenAI,
  options: RetryOptions
): Promise<any> {
  const primaryModel = options.initialModel || "gemini-3.5-flash";
  const modelsToTry = [
    primaryModel,
    "gemini-flash-latest",
    "gemini-3.1-flash-lite"
  ];

  // Remove duplicate entries if primary model matches one of fallbacks
  const uniqueModels = Array.from(new Set(modelsToTry));

  let lastError: any = null;

  for (const modelName of uniqueModels) {
    let retries = 2; // Attempt up to 2 retries per model
    while (retries >= 0) {
      try {
        console.log(`[Gemini Request] Attempting with model: ${modelName} (Retries left: ${retries})`);
        const response = await ai.models.generateContent({
          model: modelName,
          contents: options.contents,
          config: options.config
        });
        return response;
      } catch (err: any) {
        lastError = err;
        const errStr = String(err);
        const code = err?.status || err?.code || (err?.error && err.error.code);

        const isTransient = 
          code === 503 || 
          code === 429 || 
          errStr.includes("503") || 
          errStr.includes("429") || 
          errStr.includes("UNAVAILABLE") || 
          errStr.includes("high demand") || 
          errStr.includes("rate limit");

        if (isTransient && retries > 0) {
          retries--;
          const delay = 1000 * (2 - retries); // Exponential backoff (1s, 2s)
          console.log(
            `[Gemini Status] Model ${modelName} is heavily loaded (${code || "busy"}). Retrying in ${delay}ms...`
          );
          await new Promise(resolve => setTimeout(resolve, delay));
        } else {
          // Exit retry loop for this model and proceed to next fallback model
          break;
        }
      }
    }
    console.log(`[Gemini Status] Model ${modelName} fully busy. Trying another model...`);
  }

  // If all models failed, throw the last received error
  throw lastError;
}
