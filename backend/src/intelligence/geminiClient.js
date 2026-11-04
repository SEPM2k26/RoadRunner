const { GoogleGenerativeAI } = require('@google/generative-ai');

function getApiKey() {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
}

function isGeminiConfigured() {
  const key = getApiKey();
  return Boolean(key && key.trim() !== '' && !key.includes('your_gemini_api_key'));
}

function getCandidateModels() {
  const configured = process.env.GEMINI_MODEL;
  const defaults = ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-pro', 'gemini-1.5-flash'];
  return configured ? [configured, ...defaults.filter(m => m !== configured)] : defaults;
}

let genAIInstance = null;
function getGenAI() {
  if (!isGeminiConfigured()) return null;
  if (!genAIInstance) {
    genAIInstance = new GoogleGenerativeAI(getApiKey());
  }
  return genAIInstance;
}

/**
 * Generates text via Gemini API with automatic candidate model failover.
 * @param {string} prompt
 * @param {object} [options]
 * @returns {Promise<string>}
 */
async function generateText(prompt, options = {}) {
  const { fallbackText = '', modelName, temperature = 0.2 } = options;
  if (!isGeminiConfigured()) {
    return fallbackText;
  }

  const candidateModels = modelName
    ? [modelName, ...getCandidateModels().filter(m => m !== modelName)]
    : getCandidateModels();

  const ai = getGenAI();

  for (const candidate of candidateModels) {
    try {
      const model = ai.getGenerativeModel({ model: candidate });
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature },
      });
      const response = await result.response;
      const text = response.text();
      if (text) return text;
    } catch (err) {
      console.warn(`[GeminiClient] Model ${candidate} call failed: ${err.message}`);
      // Continue to next candidate if model not found / unsupported
      if (err.message.includes('404') || err.message.includes('not found') || err.message.includes('supported methods')) {
        continue;
      }
      break;
    }
  }

  return fallbackText;
}

module.exports = {
  generateText,
  isGeminiConfigured,
  getApiKey,
  getCandidateModels,
};
