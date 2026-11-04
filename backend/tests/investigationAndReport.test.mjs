import { describe, it } from 'node:test';
import assert from 'node:assert';
import { investigateRisk } from '../src/intelligence/investigation.js';
import { buildFleetReport } from '../src/intelligence/reportBuilder.js';

describe('AI Investigation & Fleet Report', () => {
  it('investigates a fuel anomaly risk item', async () => {
    const mockPrisma = {
      fuelLog: { findMany: async () => [{ quantityLitres: 50, cost: 4500, refuelledAt: new Date() }] },
      trip: { findMany: async () => [] },
      maintenance: { findMany: async () => [] },
      trafficIncident: { findMany: async () => [] },
    };

    const risk = {
      id: 'fuel-anomaly-1-10',
      category: 'FUEL_ANOMALY',
      severity: 'HIGH',
      title: 'Fuel Price / Efficiency Anomaly: KA-01-AB-1234',
      entityType: 'Vehicle',
      entityId: 1,
      entityName: 'KA-01-AB-1234',
      description: 'Latest refuel cost per litre is 45% higher than baseline.',
      metrics: { latestCostPerLitre: 90, baselineCostPerLitre: 62, percentageIncrease: 45 },
      suggestedAction: 'Audit fuel receipt.',
    };

    const result = await investigateRisk(risk, mockPrisma);
    assert.ok(result);
    assert.ok(result.whatHappened);
    assert.ok(Array.isArray(result.contributingFactors));
    assert.ok(result.contributingFactors.length > 0);
    assert.ok(Array.isArray(result.recommendedActions));
    assert.ok(result.recommendedActions.length > 0);
  });

  it('builds a fleet intelligence report structure', async () => {
    const mockPrisma = {
      vehicle: {
        count: async () => 12,
        groupBy: async () => [{ status: 'AVAILABLE', _count: { id: 10 } }],
        findMany: async () => [],
      },
      driver: {
        count: async () => 15,
        groupBy: async () => [{ status: 'AVAILABLE', _count: { id: 12 } }],
        findMany: async () => [],
      },
      trip: {
        count: async () => 48,
        groupBy: async () => [{ status: 'COMPLETED', _count: { id: 45 } }],
        aggregate: async () => ({ _avg: { delayMinutes: 12.5 } }),
        findMany: async () => [],
      },
      fuelLog: {
        aggregate: async () => ({ _sum: { cost: 125000, quantityLitres: 1300 } }),
        groupBy: async () => [],
        findMany: async () => [],
      },
      trafficIncident: {
        count: async () => 2,
        findMany: async () => [],
      },
      maintenance: {
        findMany: async () => [],
      },
      route: {
        findMany: async () => [],
      },
    };

    const report = await buildFleetReport(mockPrisma);
    assert.ok(report);
    assert.ok(report.kpis);
    assert.strictEqual(report.kpis.totalVehicles, 12);
    assert.ok(report.aiExecutiveSummary);
    assert.ok(Array.isArray(report.aiStrategicRecommendations));
  });
});

