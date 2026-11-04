import { describe, it } from 'node:test';
import assert from 'node:assert';
import router from '../src/routes/intelligence.js';

describe('Intelligence Express Router', () => {
  it('exports an Express router with defined stack', () => {
    assert.ok(router);
    assert.strictEqual(typeof router, 'function');
    assert.ok(router.stack.length >= 4);
  });
});

