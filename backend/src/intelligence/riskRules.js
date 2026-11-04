/**
 * Deterministic Fleet Risk Detection Engine
 * Uses SQL aggregations and domain thresholds to proactively identify operational risks.
 */

/**
 * @typedef {Object} RiskItem
 * @property {string} id
 * @property {'MAINTENANCE_OVERDUE' | 'ROUTE_RISK' | 'FUEL_ANOMALY' | 'DRIVER_RISK' | 'COST_ANOMALY'} category
 * @property {'HIGH' | 'MEDIUM' | 'LOW'} severity
 * @property {string} title
 * @property {string} entityType
 * @property {number|string} entityId
 * @property {string} entityName
 * @property {string} description
 * @property {object} metrics
 * @property {string} suggestedAction
 * @property {string} detectedAt
 */

async function detectFleetRisks(prisma) {
  const risks = [];
  const now = new Date();

  // 1. Maintenance Overdue / Impending Service
  try {
    const upcomingCutoff = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const maintenanceRecords = await prisma.maintenance.findMany({
      where: {
        status: { not: 'COMPLETED' },
        nextServiceDate: { not: null },
      },
      include: {
        vehicle: {
          select: { id: true, registrationNo: true, make: true, model: true },
        },
      },
    });

    for (const record of maintenanceRecords) {
      if (!record.nextServiceDate) continue;
      const dueDate = new Date(record.nextServiceDate);
      const isPast = dueDate < now;
      const diffDays = Math.round(Math.abs(now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));

      if (isPast) {
        const severity = diffDays > 7 ? 'HIGH' : 'MEDIUM';
        const reg = record.vehicle?.registrationNo || `Vehicle #${record.vehicleId}`;
        risks.push({
          id: `maint-overdue-${record.id}`,
          category: 'MAINTENANCE_OVERDUE',
          severity,
          title: `Service Overdue: ${reg}`,
          entityType: 'Vehicle',
          entityId: record.vehicleId,
          entityName: reg,
          description: `Scheduled maintenance (${record.maintenanceType || 'Inspection'}) is ${diffDays} days past due date.`,
          metrics: {
            daysOverdue: diffDays,
            maintenanceType: record.maintenanceType,
            nextServiceDate: record.nextServiceDate,
          },
          suggestedAction: 'Immediately ground or schedule vehicle for bay inspection.',
          detectedAt: now.toISOString(),
        });
      } else if (dueDate <= upcomingCutoff) {
        const reg = record.vehicle?.registrationNo || `Vehicle #${record.vehicleId}`;
        risks.push({
          id: `maint-due-soon-${record.id}`,
          category: 'MAINTENANCE_OVERDUE',
          severity: 'LOW',
          title: `Service Due Soon: ${reg}`,
          entityType: 'Vehicle',
          entityId: record.vehicleId,
          entityName: reg,
          description: `Upcoming maintenance (${record.maintenanceType || 'Inspection'}) is due in ${diffDays} days.`,
          metrics: {
            daysUntilDue: diffDays,
            maintenanceType: record.maintenanceType,
            nextServiceDate: record.nextServiceDate,
          },
          suggestedAction: 'Pre-allocate shop resources and replacement vehicle.',
          detectedAt: now.toISOString(),
        });
      }
    }
  } catch (err) {
    console.warn('[RiskRules] Maintenance check error:', err.message);
  }

  // 2. Route Risks (Chronic Delays)
  try {
    const routeStats = await prisma.trip.groupBy({
      by: ['routeId'],
      _avg: { delayMinutes: true },
      _count: { id: true },
    });

    const routeIds = routeStats
      .filter(r => (r._avg?.delayMinutes || 0) >= 15 && (r._count?.id || 0) >= 2)
      .map(r => r.routeId);

    if (routeIds.length > 0) {
      const routes = await prisma.route.findMany({
        where: { id: { in: routeIds } },
        select: { id: true, name: true, source: true, destination: true },
      });
      const routeMap = Object.fromEntries(routes.map(r => [r.id, r]));

      for (const stat of routeStats) {
        const avgDelay = stat._avg?.delayMinutes || 0;
        const count = stat._count?.id || 0;
        if (avgDelay >= 15 && count >= 2) {
          const route = routeMap[stat.routeId];
          const routeName = route ? `${route.name} (${route.source} ➔ ${route.destination})` : `Route #${stat.routeId}`;
          const severity = avgDelay >= 25 || count >= 5 ? 'HIGH' : 'MEDIUM';

          risks.push({
            id: `route-delay-${stat.routeId}`,
            category: 'ROUTE_RISK',
            severity,
            title: `Severe Route Congestion: ${route?.name || `Route #${stat.routeId}`}`,
            entityType: 'Route',
            entityId: stat.routeId,
            entityName: routeName,
            description: `Route has an average delay of ${Math.round(avgDelay)} mins across ${count} recorded trips.`,
            metrics: {
              avgDelayMinutes: Math.round(avgDelay * 10) / 10,
              tripCount: count,
            },
            suggestedAction: 'Review corridor bottlenecks and calibrate expected dispatch windows or alternate routing.',
            detectedAt: now.toISOString(),
          });
        }
      }
    }
  } catch (err) {
    console.warn('[RiskRules] Route risk check error:', err.message);
  }

  // 3. Fuel Anomalies (Consumption / Cost Spikes)
  try {
    const fuelLogs = await prisma.fuelLog.findMany({
      include: {
        vehicle: { select: { id: true, registrationNo: true, make: true, model: true } },
      },
      orderBy: { refuelledAt: 'desc' },
    });

    // Group logs per vehicle
    const vehicleFuel = new Map();
    for (const log of fuelLogs) {
      if (!vehicleFuel.has(log.vehicleId)) {
        vehicleFuel.set(log.vehicleId, []);
      }
      vehicleFuel.get(log.vehicleId).push(log);
    }

    for (const [vehicleId, logs] of vehicleFuel.entries()) {
      if (logs.length < 2) continue;
      const latest = logs[0];
      const previous = logs.slice(1);

      const latestCostPerLitre = Number(latest.quantityLitres) > 0 ? Number(latest.cost) / Number(latest.quantityLitres) : 0;
      const prevTotalCost = previous.reduce((sum, l) => sum + Number(l.cost || 0), 0);
      const prevTotalLitres = previous.reduce((sum, l) => sum + Number(l.quantityLitres || 0), 0);
      const prevAvgCostPerLitre = prevTotalLitres > 0 ? prevTotalCost / prevTotalLitres : 0;

      if (prevAvgCostPerLitre > 0 && latestCostPerLitre > prevAvgCostPerLitre * 1.35) {
        const pctIncrease = Math.round(((latestCostPerLitre - prevAvgCostPerLitre) / prevAvgCostPerLitre) * 100);
        const reg = latest.vehicle?.registrationNo || `Vehicle #${vehicleId}`;
        const severity = pctIncrease > 50 ? 'HIGH' : 'MEDIUM';

        risks.push({
          id: `fuel-anomaly-${vehicleId}-${latest.id}`,
          category: 'FUEL_ANOMALY',
          severity,
          title: `Fuel Price / Efficiency Anomaly: ${reg}`,
          entityType: 'Vehicle',
          entityId: vehicleId,
          entityName: reg,
          description: `Latest refuel cost per litre is ${pctIncrease}% higher than vehicle baseline (₹${latestCostPerLitre.toFixed(2)}/L vs ₹${prevAvgCostPerLitre.toFixed(2)}/L).`,
          metrics: {
            latestCostPerLitre: Number(latestCostPerLitre.toFixed(2)),
            baselineCostPerLitre: Number(prevAvgCostPerLitre.toFixed(2)),
            percentageIncrease: pctIncrease,
            fuelQuantity: Number(latest.quantityLitres),
          },
          suggestedAction: 'Audit fuel station invoice and verify tank volume against odometer entry.',
          detectedAt: now.toISOString(),
        });
      }
    }
  } catch (err) {
    console.warn('[RiskRules] Fuel anomaly check error:', err.message);
  }

  // 4. Driver Risk (Repeated Delays)
  try {
    const driverStats = await prisma.trip.groupBy({
      by: ['driverId'],
      _avg: { delayMinutes: true },
      _count: { id: true },
    });

    const riskyDriverIds = driverStats
      .filter(d => (d._avg?.delayMinutes || 0) > 20 && (d._count?.id || 0) >= 3)
      .map(d => d.driverId);

    if (riskyDriverIds.length > 0) {
      const drivers = await prisma.driver.findMany({
        where: { id: { in: riskyDriverIds } },
        select: { id: true, firstName: true, lastName: true, licenceNumber: true },
      });
      const driverMap = Object.fromEntries(drivers.map(d => [d.id, d]));

      for (const stat of driverStats) {
        const avgDelay = stat._avg?.delayMinutes || 0;
        const count = stat._count?.id || 0;
        if (avgDelay > 20 && count >= 3) {
          const d = driverMap[stat.driverId];
          const driverName = d ? `${d.firstName || ''} ${d.lastName || ''}`.trim() : `Driver #${stat.driverId}`;

          risks.push({
            id: `driver-risk-${stat.driverId}`,
            category: 'DRIVER_RISK',
            severity: avgDelay > 30 ? 'HIGH' : 'MEDIUM',
            title: `Chronic Driver Schedule Variance: ${driverName}`,
            entityType: 'Driver',
            entityId: stat.driverId,
            entityName: driverName,
            description: `Driver averages ${Math.round(avgDelay)} mins delay over ${count} trips.`,
            metrics: {
              avgDelayMinutes: Math.round(avgDelay),
              totalTrips: count,
            },
            suggestedAction: 'Conduct route debrief and review staging/dispatch adherence.',
            detectedAt: now.toISOString(),
          });
        }
      }
    }
  } catch (err) {
    console.warn('[RiskRules] Driver risk check error:', err.message);
  }

  // 5. Cost Anomalies (Vehicle vs Fleet Avg)
  try {
    const fuelPerVehicle = await prisma.fuelLog.groupBy({
      by: ['vehicleId'],
      _sum: { cost: true },
    });

    if (fuelPerVehicle.length >= 3) {
      const totalFleetCost = fuelPerVehicle.reduce((acc, f) => acc + Number(f._sum?.cost || 0), 0);
      const fleetAvgCost = totalFleetCost / fuelPerVehicle.length;

      const outliers = fuelPerVehicle.filter(f => Number(f._sum?.cost || 0) > fleetAvgCost * 1.8);
      if (outliers.length > 0) {
        const vehicleIds = outliers.map(o => o.vehicleId);
        const vehicles = await prisma.vehicle.findMany({
          where: { id: { in: vehicleIds } },
          select: { id: true, registrationNo: true, make: true, model: true },
        });
        const vMap = Object.fromEntries(vehicles.map(v => [v.id, v]));

        for (const out of outliers) {
          const v = vMap[out.vehicleId];
          const reg = v?.registrationNo || `Vehicle #${out.vehicleId}`;
          const vehicleCost = Number(out._sum?.cost || 0);

          risks.push({
            id: `cost-anomaly-${out.vehicleId}`,
            category: 'COST_ANOMALY',
            severity: 'MEDIUM',
            title: `Excessive Operating Cost: ${reg}`,
            entityType: 'Vehicle',
            entityId: out.vehicleId,
            entityName: reg,
            description: `Cumulative fuel spend (₹${vehicleCost.toLocaleString()}) is 80%+ higher than fleet average (₹${Math.round(fleetAvgCost).toLocaleString()}).`,
            metrics: {
              vehicleCost,
              fleetAvgCost: Math.round(fleetAvgCost),
            },
            suggestedAction: 'Evaluate vehicle engine efficiency or re-balance high-mileage duty cycles.',
            detectedAt: now.toISOString(),
          });
        }
      }
    }
  } catch (err) {
    console.warn('[RiskRules] Cost anomaly check error:', err.message);
  }

  // Sort: HIGH first, then MEDIUM, then LOW
  const order = { HIGH: 1, MEDIUM: 2, LOW: 3 };
  risks.sort((a, b) => (order[a.severity] || 99) - (order[b.severity] || 99));

  const summary = {
    high: risks.filter(r => r.severity === 'HIGH').length,
    medium: risks.filter(r => r.severity === 'MEDIUM').length,
    low: risks.filter(r => r.severity === 'LOW').length,
    total: risks.length,
  };

  return { summary, risks };
}

module.exports = {
  detectFleetRisks,
};

