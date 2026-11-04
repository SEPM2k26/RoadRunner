import { describe, it } from 'node:test';
import assert from 'node:assert';
import { generateText, isGeminiConfigured } from '../src/intelligence/geminiClient.js';

describe('Gemini Client', () => {
  it('exports generateText and isGeminiConfigured', () => {
    assert.strictEqual(typeof generateText, 'function');
    assert.strictEqual(typeof isGeminiConfigured, 'function');
  });

  it('handles absent API key gracefully without throwing', async () => {
    const res = await generateText('Hello world', { fallbackText: 'Fallback response' });
    assert.ok(typeof res === 'string');
    assert.ok(res.length > 0);
  });
});

