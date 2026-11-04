/**
 * Natural Language Analytics Engine (Ask Your Fleet)
 * Translates natural language questions to read-only MySQL queries and generates conversational explanations.
 */
const { generateText, isGeminiConfigured } = require('./geminiClient');

const SCHEMA_PROMPT = `
You are the RoadRunner Fleet Intelligence SQL Generator.
Given a user's question, write a single read-only MySQL SELECT query.
Database Schema:
- vehicles(id, registrationNo, vin, make, model, manufactureYear, vehicleType, capacity, fuelType, status, odometerKm)
- drivers(id, firstName, lastName, phone, email, licenceNumber, licenceExpiry, status)
- fuel_logs(id, vehicleId, quantityLitres, cost, odometerKm, fuelStation, refuelledAt)
- maintenance(id, vehicleId, maintenanceType, description, cost, serviceDate, nextServiceDate, status)
- routes(id, name, source, destination, distanceKm, estimatedMinutes)
- trips(id, vehicleId, driverId, routeId, status, scheduledAt, departedAt, arrivedAt, delayMinutes, actualDistanceKm, passengerCount)
- traffic_incidents(id, routeId, incidentType, severity, estimatedDelay, reportedAt, resolvedAt)

RULES:
1. ONLY return the raw SQL SELECT query. Do not wrap in markdown or backticks. No explanation.
2. The query MUST be a SELECT statement.
3. NEVER use INSERT, UPDATE, DELETE, DROP, ALTER, TRUNCATE, or CREATE.
4. Do NOT include semicolons (;) or comments (-- or /*).
5. Always alias aggregations with clear names (e.g., totalCost, avgDelay).
6. Join tables using appropriate foreign keys (e.g., fuel_logs.vehicleId = vehicles.id).
7. Keep results concise, limit to 20 rows if unbounded.
`;

function validateSql(sql) {
  if (!sql || typeof sql !== 'string') {
    return { isValid: false, reason: 'Empty or invalid SQL' };
  }

  const clean = sql.trim().replace(/^```sql/i, '').replace(/^```/, '').replace(/```$/, '').trim();

  // Check for forbidden characters/constructs
  if (clean.includes(';')) {
    return { isValid: false, reason: 'Query chaining (semicolon) is not permitted' };
  }
  if (clean.includes('--') || clean.includes('/*') || clean.includes('*/')) {
    return { isValid: false, reason: 'SQL comments are not permitted' };
  }

  // Check statement type
  if (!/^SELECT\b/i.test(clean)) {
    return { isValid: false, reason: 'Only SELECT queries are permitted' };
  }

  // Check forbidden keywords
  const forbidden = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|REPLACE|EXEC|CREATE|GRANT|REVOKE|UNION\s+ALL|INTO\s+OUTFILE)\b/i;
  if (forbidden.test(clean)) {
    return { isValid: false, reason: 'Query contains prohibited SQL operations' };
  }

  // Ensure limit
  let finalSql = clean;
  if (!/\bLIMIT\b/i.test(finalSql)) {
    finalSql += ' LIMIT 50';
  }

  return { isValid: true, sql: finalSql };
}

function getFallbackSql(userQuery) {
  const q = (userQuery || '').toLowerCase();

  if (q.includes('fuel') || q.includes('cost') || q.includes('spend') || q.includes('expensive')) {
    return `
      SELECT v.registrationNo, v.make, v.model, 
             ROUND(SUM(f.cost), 2) AS totalFuelCost,
             ROUND(SUM(f.quantityLitres), 2) AS totalLitres
      FROM vehicles v
      JOIN fuel_logs f ON v.id = f.vehicleId
      GROUP BY v.id, v.registrationNo, v.make, v.model
      ORDER BY totalFuelCost DESC
      LIMIT 10
    `.trim();
  }

  if (q.includes('maint') || q.includes('service') || q.includes('repair') || q.includes('overdue')) {
    return `
      SELECT v.registrationNo, v.make, v.model, m.maintenanceType, m.nextServiceDate, m.status, m.cost
      FROM maintenance m
      JOIN vehicles v ON m.vehicleId = v.id
      WHERE m.status != 'COMPLETED'
      ORDER BY m.nextServiceDate ASC
      LIMIT 10
    `.trim();
  }

  if (q.includes('delay') || q.includes('late') || q.includes('congestion') || q.includes('route')) {
    return `
      SELECT r.name AS routeName, r.source, r.destination,
             ROUND(AVG(t.delayMinutes), 1) AS avgDelayMinutes,
             COUNT(t.id) AS totalTrips
      FROM trips t
      JOIN routes r ON t.routeId = r.id
      GROUP BY r.id, r.name, r.source, r.destination
      ORDER BY avgDelayMinutes DESC
      LIMIT 10
    `.trim();
  }

  if (q.includes('driver') || q.includes('pilot') || q.includes('reliable')) {
    return `
      SELECT d.firstName, d.lastName, d.phone,
             ROUND(AVG(t.delayMinutes), 1) AS avgDelayMinutes,
             COUNT(t.id) AS completedTrips
      FROM trips t
      JOIN drivers d ON t.driverId = d.id
      GROUP BY d.id, d.firstName, d.lastName, d.phone
      ORDER BY avgDelayMinutes ASC
      LIMIT 10
    `.trim();
  }

  // Default overview
  return `
    SELECT id, registrationNo, make, model, vehicleType, status, odometerKm
    FROM vehicles
    ORDER BY id ASC
    LIMIT 10
  `.trim();
}

/**
 * Executes a natural language query and synthesizes an answer.
 * @param {string} userQuery
 * @param {object} prisma
 * @returns {Promise<{ query: string, sql: string, results: Array<any>, answer: string }>}
 */
async function askFleet(userQuery, prisma) {
  if (!userQuery || !userQuery.trim()) {
    return {
      query: '',
      sql: '',
      results: [],
      answer: 'Please provide an operational question about your fleet.',
    };
  }

  let generatedSql = '';
  if (isGeminiConfigured()) {
    try {
      const prompt = `${SCHEMA_PROMPT}\nUser Question: "${userQuery}"\nSQL Query:`;
      const rawResponse = await generateText(prompt, { temperature: 0.1, fallbackText: '' });
      const cleaned = (rawResponse || '').trim().replace(/^```sql/i, '').replace(/^```/, '').replace(/```$/, '').trim();
      generatedSql = cleaned;
    } catch (err) {
      console.warn('[NLQuery] Gemini SQL generation error:', err.message);
    }
  }

  if (!generatedSql) {
    generatedSql = getFallbackSql(userQuery);
  }

  const validation = validateSql(generatedSql);
  if (!validation.isValid) {
    console.warn(`[NLQuery] Generated query failed validation (${validation.reason}): ${generatedSql}. Falling back.`);
    const fallback = validateSql(getFallbackSql(userQuery));
    generatedSql = fallback.sql;
  } else {
    generatedSql = validation.sql;
  }

  let results = [];
  try {
    results = await prisma.$queryRawUnsafe(generatedSql);
  } catch (dbErr) {
    console.error('[NLQuery] SQL execution failed:', dbErr.message);
    return {
      query: userQuery,
      sql: generatedSql,
      results: [],
      answer: `Unable to execute query against database (${dbErr.message}). Please verify that your MySQL database server is running and accessible.`,
    };
  }

  // Serialize BigInt / Decimal values from raw SQL
  const sanitizedResults = JSON.parse(
    JSON.stringify(results, (_, value) =>
      typeof value === 'bigint' ? Number(value) : value
    )
  );

  // Generate conversational answer
  let answer = '';
  if (sanitizedResults.length === 0) {
    answer = `No matching records found in the database for query: "${userQuery}".`;
  } else if (isGeminiConfigured()) {
    const summaryPrompt = `
You are the RoadRunner Fleet Intelligence Copilot.
The fleet manager asked: "${userQuery}"
The SQL query executed: ${generatedSql}
Query results (${sanitizedResults.length} rows):
${JSON.stringify(sanitizedResults.slice(0, 10), null, 2)}

Provide a direct, helpful, and concise operational answer (2-4 sentences). Mention specific numbers, registration numbers, or names directly from the data. Do not make up any facts not in the data.
`;
    answer = await generateText(summaryPrompt, {
      fallbackText: `Found ${sanitizedResults.length} records. Top record: ${JSON.stringify(sanitizedResults[0])}`,
      temperature: 0.3,
    });
  } else {
    // Deterministic plain-language synthesis
    const first = sanitizedResults[0];
    const preview = Object.entries(first)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ');
    answer = `Retrieved ${sanitizedResults.length} records from database. Primary result: ${preview}.`;
  }

  return {
    query: userQuery,
    sql: generatedSql,
    results: sanitizedResults,
    answer,
  };
}

module.exports = {
  validateSql,
  getFallbackSql,
  askFleet,
};

