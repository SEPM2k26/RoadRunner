/**
 * Fleet Intelligence Report Builder
 * Generates an executive-level summary and strategic action plan for fleet managers.
 */
const { generateText, isGeminiConfigured } = require('./geminiClient');
const { detectFleetRisks } = require('./riskRules');

async function buildFleetReport(prisma) {
  const timestamp = new Date().toISOString();

  // 1. Core KPIs
  let totalVehicles = 0;
  let availableVehicles = 0;
  let totalDrivers = 0;
  let availableDrivers = 0;
  let totalTrips = 0;
  let completedTrips = 0;
  let avgDelayMinutes = 0;
  let totalFuelCost = 0;
  let totalFuelLitres = 0;
  let activeIncidents = 0;

  try {
    const [
      vCount,
      vStatus,
      dCount,
      dStatus,
      tCount,
      tStatus,
      delayAgg,
      fuelAgg,
      incidentsCount,
    ] = await Promise.all([
      prisma.vehicle?.count() || 0,
      prisma.vehicle?.groupBy({ by: ['status'], _count: { id: true } }) || [],
      prisma.driver?.count() || 0,
      prisma.driver?.groupBy({ by: ['status'], _count: { id: true } }) || [],
      prisma.trip?.count() || 0,
      prisma.trip?.groupBy({ by: ['status'], _count: { id: true } }) || [],
      prisma.trip?.aggregate({ _avg: { delayMinutes: true } }) || {},
      prisma.fuelLog?.aggregate({ _sum: { cost: true, quantityLitres: true } }) || {},
      prisma.trafficIncident?.count() || 0,
    ]);

    totalVehicles = vCount;
    availableVehicles = vStatus.find(s => s.status === 'AVAILABLE')?._count?.id || 0;
    totalDrivers = dCount;
    availableDrivers = dStatus.find(s => s.status === 'AVAILABLE')?._count?.id || 0;
    totalTrips = tCount;
    completedTrips = tStatus.find(s => s.status === 'COMPLETED')?._count?.id || 0;
    avgDelayMinutes = Math.round((delayAgg?._avg?.delayMinutes || 0) * 10) / 10;
    totalFuelCost = Number(fuelAgg?._sum?.cost || 0);
    totalFuelLitres = Number(fuelAgg?._sum?.quantityLitres || 0);
    activeIncidents = incidentsCount;
  } catch (err) {
    console.warn('[ReportBuilder] KPI aggregation error:', err.message);
  }

  // 2. Proactive Risks
  let riskData = { summary: { high: 0, medium: 0, low: 0, total: 0 }, risks: [] };
  try {
    riskData = await detectFleetRisks(prisma);
  } catch (err) {
    console.warn('[ReportBuilder] Risk detection error:', err.message);
  }

  const kpis = {
    totalVehicles,
    availableVehicles,
    vehicleReadinessRate: totalVehicles > 0 ? Math.round((availableVehicles / totalVehicles) * 100) : 0,
    totalDrivers,
    availableDrivers,
    totalTrips,
    completedTrips,
    tripCompletionRate: totalTrips > 0 ? Math.round((completedTrips / totalTrips) * 100) : 0,
    avgDelayMinutes,
    totalFuelCost,
    totalFuelLitres,
    avgFuelPricePerLitre: totalFuelLitres > 0 ? Math.round((totalFuelCost / totalFuelLitres) * 10) / 10 : 0,
    activeIncidents,
  };

  // 3. AI Executive Synthesis
  let aiExecutiveSummary = '';
  let aiStrategicRecommendations = [];

  if (isGeminiConfigured()) {
    try {
      const prompt = `
You are the Chief Operating Officer of RoadRunner Fleet Logistics.
Generate an executive briefing from this current fleet performance snapshot:

Performance KPIs:
${JSON.stringify(kpis, null, 2)}

Active Operational Risks (${riskData.risks.length} total, ${riskData.summary.high} High Severity):
${JSON.stringify(riskData.risks.slice(0, 5), null, 2)}

Please output strictly valid JSON in this format:
{
  "executiveSummary": "A concise 2-paragraph executive overview discussing fleet operational health, fuel expenditure efficiency, and route bottlenecks.",
  "recommendations": [
    "Priority 1 operational recommendation",
    "Priority 2 operational recommendation",
    "Priority 3 operational recommendation",
    "Priority 4 operational recommendation"
  ]
}
`;
      const raw = await generateText(prompt, { temperature: 0.2 });
      const cleanJson = raw.trim().replace(/^```json/i, '').replace(/^```/, '').replace(/```$/, '').trim();
      const parsed = JSON.parse(cleanJson);
      if (parsed.executiveSummary && Array.isArray(parsed.recommendations)) {
        aiExecutiveSummary = parsed.executiveSummary;
        aiStrategicRecommendations = parsed.recommendations;
      }
    } catch (aiErr) {
      console.warn('[ReportBuilder] Gemini executive summary failed:', aiErr.message);
    }
  }

  // Fallback executive summary
  if (!aiExecutiveSummary) {
    aiExecutiveSummary = `
RoadRunner Fleet is currently operating with ${kpis.totalVehicles} registered vehicles (${kpis.availableVehicles} active, ${kpis.vehicleReadinessRate}% readiness rate) and ${kpis.totalDrivers} certified drivers. The fleet has logged ${kpis.totalTrips} total dispatches with a ${kpis.tripCompletionRate}% completion rate and an average delay of ${kpis.avgDelayMinutes} minutes. Total fuel expenditure stands at ₹${kpis.totalFuelCost.toLocaleString()} across ${kpis.totalFuelLitres.toLocaleString()} litres.

The system has identified ${riskData.summary.total} operational risks across the network (${riskData.summary.high} classified as High Severity). Immediate attention should focus on overdue maintenance inspections and chronic delay corridors to safeguard on-time transit performance and control fuel burn.
    `.trim();

    aiStrategicRecommendations = [
      'Prioritize high-severity maintenance work orders to avoid unplanned en-route breakdowns.',
      'Adjust corridor departure schedules on routes exceeding 20 minutes average delay.',
      'Conduct fuel consumption audits on vehicles showing significant cost deviations.',
      'Review driver rest periods and loading turnaround times at origin hubs.',
    ];
  }

  return {
    timestamp,
    kpis,
    riskSummary: riskData.summary,
    topRisks: riskData.risks.slice(0, 8),
    aiExecutiveSummary,
    aiStrategicRecommendations,
  };
}

module.exports = {
  buildFleetReport,
};

