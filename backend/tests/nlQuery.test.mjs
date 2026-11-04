import { describe, it } from 'node:test';
import assert from 'node:assert';
import { validateSql, askFleet } from '../src/intelligence/nlQuery.js';

describe('Natural Language Query Engine', () => {
  describe('SQL Validation & Sanitization', () => {
    it('accepts safe SELECT queries', () => {
      const valid = validateSql('SELECT id, registrationNo FROM vehicles LIMIT 10');
      assert.strictEqual(valid.isValid, true);
    });

    it('rejects destructive commands (DROP, DELETE, UPDATE, INSERT)', () => {
      assert.strictEqual(validateSql('DROP TABLE vehicles').isValid, false);
      assert.strictEqual(validateSql('DELETE FROM trips').isValid, false);
      assert.strictEqual(validateSql('UPDATE vehicles SET status = "MAINTENANCE"').isValid, false);
      assert.strictEqual(validateSql('INSERT INTO drivers VALUES (1, "A")').isValid, false);
    });

    it('rejects query chaining with semicolons', () => {
      const res = validateSql('SELECT * FROM vehicles; DROP TABLE trips');
      assert.strictEqual(res.isValid, false);
    });

    it('rejects comments and DDL', () => {
      assert.strictEqual(validateSql('SELECT * FROM vehicles -- comment').isValid, false);
      assert.strictEqual(validateSql('SELECT * FROM vehicles /* block */').isValid, false);
    });
  });

  describe('askFleet Execution', () => {
    it('handles query execution against mock Prisma', async () => {
      const mockPrisma = {
        $queryRawUnsafe: async (sql) => [
          { registrationNo: 'KA-01-AB-1234', totalCost: 15400 },
        ],
      };

      const result = await askFleet('Which vehicle has highest fuel cost?', mockPrisma);
      assert.ok(result);
      assert.ok(result.sql);
      assert.ok(Array.isArray(result.results));
      assert.strictEqual(result.results.length, 1);
      assert.ok(typeof result.answer === 'string');
    });
  });
});

