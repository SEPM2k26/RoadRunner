import { describe, it } from 'node:test';
import assert from 'node:assert';
import { detectFleetRisks } from '../src/intelligence/riskRules.js';

describe('Fleet Risk Rules Engine', () => {
  it('handles empty database gracefully', async () => {
    const mockPrisma = {
      fuelLog: { findMany: async () => [], groupBy: async () => [] },
      trip: { groupBy: async () => [], findMany: async () => [] },
      maintenance: { findMany: async () => [] },
      vehicle: { findMany: async () => [] },
      driver: { findMany: async () => [] },
      route: { findMany: async () => [] },
    };

    const result = await detectFleetRisks(mockPrisma);
    assert.ok(result);
    assert.deepStrictEqual(result.summary, { high: 0, medium: 0, low: 0, total: 0 });
    assert.strictEqual(Array.isArray(result.risks), true);
    assert.strictEqual(result.risks.length, 0);
  });

  it('detects maintenance overdue risks', async () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 10);

    const mockPrisma = {
      fuelLog: { findMany: async () => [], groupBy: async () => [] },
      trip: { groupBy: async () => [], findMany: async () => [] },
      maintenance: {
        findMany: async () => [
          {
            id: 1,
            vehicleId: 101,
            nextServiceDate: pastDate,
            status: 'SCHEDULED',
            maintenanceType: 'Brake inspection',
            vehicle: { registrationNo: 'KA-01-AB-1234', make: 'Tata', model: 'Prima' },
          },
        ],
      },
      vehicle: { findMany: async () => [] },
      driver: { findMany: async () => [] },
      route: { findMany: async () => [] },
    };

    const result = await detectFleetRisks(mockPrisma);
    assert.strictEqual(result.risks.length, 1);
    assert.strictEqual(result.risks[0].category, 'MAINTENANCE_OVERDUE');
    assert.strictEqual(result.risks[0].severity, 'HIGH');
    assert.strictEqual(result.summary.high, 1);
  });

  it('detects route delay risks', async () => {
    const mockPrisma = {
      fuelLog: { findMany: async () => [], groupBy: async () => [] },
      trip: {
        groupBy: async () => [
          { routeId: 5, _avg: { delayMinutes: 32 }, _count: { id: 4 } },
        ],
        findMany: async () => [],
      },
      maintenance: { findMany: async () => [] },
      vehicle: { findMany: async () => [] },
      driver: { findMany: async () => [] },
      route: {
        findMany: async () => [
          { id: 5, name: 'Mumbai Express', source: 'Mumbai', destination: 'Pune' },
        ],
      },
    };

    const result = await detectFleetRisks(mockPrisma);
    const routeRisk = result.risks.find(r => r.category === 'ROUTE_RISK');
    assert.ok(routeRisk);
    assert.strictEqual(routeRisk.severity, 'HIGH');
    assert.strictEqual(routeRisk.entityId, 5);
  });
});

