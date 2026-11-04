/**
 * AI Investigation Engine
 * Conducts evidence-grounded root-cause investigations on detected fleet risks.
 */
const { generateText, isGeminiConfigured } = require('./geminiClient');

/**
 * Investigates a specific operational risk using supporting database evidence.
 * @param {object} risk
 * @param {object} prisma
 * @returns {Promise<{ whatHappened: string, contributingFactors: string[], recommendedActions: string[], evidence: object, confidence: string }>}
 */
async function investigateRisk(risk, prisma) {
  if (!risk) {
    throw new Error('Risk object is required for investigation');
  }

  const { category, entityType, entityId, entityName, title, description, metrics } = risk;
  let supportingData = {};

  try {
    if (entityType === 'Vehicle') {
      const [fuelLogs, recentTrips, maintenance] = await Promise.all([
        prisma.fuelLog?.findMany({
          where: { vehicleId: Number(entityId) },
          take: 5,
          orderBy: { refuelledAt: 'desc' },
        }) || [],
        prisma.trip?.findMany({
          where: { vehicleId: Number(entityId) },
          take: 5,
          orderBy: { scheduledAt: 'desc' },
        }) || [],
        prisma.maintenance?.findMany({
          where: { vehicleId: Number(entityId) },
          take: 3,
          orderBy: { serviceDate: 'desc' },
        }) || [],
      ]);
      supportingData = { fuelLogs, recentTrips, maintenance };
    } else if (entityType === 'Route') {
      const [trips, incidents] = await Promise.all([
        prisma.trip?.findMany({
          where: { routeId: Number(entityId) },
          take: 8,
          orderBy: { scheduledAt: 'desc' },
        }) || [],
        prisma.trafficIncident?.findMany({
          where: { routeId: Number(entityId) },
          take: 5,
          orderBy: { reportedAt: 'desc' },
        }) || [],
      ]);
      supportingData = { trips, incidents };
    } else if (entityType === 'Driver') {
      const trips = await (prisma.trip?.findMany({
        where: { driverId: Number(entityId) },
        take: 8,
        orderBy: { scheduledAt: 'desc' },
      }) || []);
      supportingData = { trips };
    }
  } catch (err) {
    console.warn('[Investigation] Evidence retrieval error:', err.message);
  }

  // If Gemini is configured, generate an AI investigation
  if (isGeminiConfigured()) {
    try {
      const prompt = `
You are the Chief Fleet Operations Intelligence Officer for RoadRunner.
Investigate the following detected risk event:

Event: ${title}
Category: ${category}
Entity: ${entityType} - ${entityName} (ID: ${entityId})
Initial Finding: ${description}
Rule Metrics: ${JSON.stringify(metrics || {}, null, 2)}
Supporting Database Evidence:
${JSON.stringify(supportingData, null, 2)}

Provide your response strictly in the following JSON format without code fences:
{
  "whatHappened": "Clear, concise 2-sentence summary of the anomaly backed by the metrics",
  "contributingFactors": [
    "Factor 1 grounded strictly in the evidence",
    "Factor 2 grounded strictly in the evidence"
  ],
  "recommendedActions": [
    "Specific actionable recommendation 1 for the fleet manager",
    "Specific actionable recommendation 2 for the fleet manager"
  ],
  "confidence": "High"
}
Do not invent any mechanical faults or outside events not supported by the database evidence.
`;

      const raw = await generateText(prompt, { temperature: 0.2 });
      const cleanJson = raw.trim().replace(/^```json/i, '').replace(/^```/, '').replace(/```$/, '').trim();
      const parsed = JSON.parse(cleanJson);
      if (parsed.whatHappened && Array.isArray(parsed.contributingFactors)) {
        return {
          ...parsed,
          evidence: { metrics, supportingDataCount: Object.keys(supportingData).length },
        };
      }
    } catch (parseErr) {
      console.warn('[Investigation] Failed to parse Gemini response as JSON:', parseErr.message);
    }
  }

  // Deterministic fallback investigation
  let factors = [];
  let actions = [];

  switch (category) {
    case 'FUEL_ANOMALY':
      factors = [
        `Vehicle fuel rate deviated significantly from previous logs (baseline: ₹${metrics?.baselineCostPerLitre || 'N/A'}/L).`,
        'Possible driver idling, uncalibrated fuel sensor, or off-contract fuel station price variation.',
      ];
      actions = [
        'Review original fuel station receipt against odometer reading.',
        'Inspect fuel tank level sensor and check for physical leakage.',
      ];
      break;

    case 'ROUTE_RISK':
      factors = [
        `Historical average delay of ${metrics?.avgDelayMinutes || 0} minutes across ${metrics?.tripCount || 0} completed trips.`,
        'Recurring congestion or construction bottleneck during dispatch operating hours.',
      ];
      actions = [
        'Shift dispatch departure window 30 minutes earlier or evaluate alternative arterial route.',
        'Flag route for live incident monitoring during peak congestion hours.',
      ];
      break;

    case 'MAINTENANCE_OVERDUE':
      factors = [
        `Service interval elapsed: inspection was due on ${metrics?.nextServiceDate ? new Date(metrics.nextServiceDate).toLocaleDateString() : 'earlier date'}.`,
        `${metrics?.daysOverdue || 0} days past mandatory inspection window.`,
      ];
      actions = [
        'Ground vehicle immediately until certified mechanical sign-off is completed.',
        'Update workshop maintenance log once service is rendered.',
      ];
      break;

    case 'DRIVER_RISK':
      factors = [
        `Consistent schedule variance averaging ${metrics?.avgDelayMinutes || 0} minutes.`,
        'Potential route familiarity issues or loading dock turnaround delays.',
      ];
      actions = [
        'Hold route debrief with driver to review transit choke points.',
        'Review loading/unloading timestamps to verify warehouse dwell times.',
      ];
      break;

    default:
      factors = [
        'Operational metrics breached predefined fleet tolerance threshold.',
        'Anomalous pattern identified relative to peer fleet assets.',
      ];
      actions = [
        risk.suggestedAction || 'Conduct supervisor review of related operational logs.',
      ];
      break;
  }

  return {
    whatHappened: description,
    contributingFactors: factors,
    recommendedActions: actions,
    evidence: { metrics, supportingDataCount: Object.keys(supportingData).length },
    confidence: 'High',
  };
}

module.exports = {
  investigateRisk,
};

