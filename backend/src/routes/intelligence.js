/**
 * RoadRunner Intelligence API Router
 * Endpoints for Ask Your Fleet (NL), Proactive Risk Detection, AI Investigations, and Fleet Reports.
 */
const express = require('express');
const router = express.Router();
const prisma = require('../prisma');
const { isGeminiConfigured } = require('../intelligence/geminiClient');
const { detectFleetRisks } = require('../intelligence/riskRules');
const { askFleet } = require('../intelligence/nlQuery');
const { investigateRisk } = require('../intelligence/investigation');
const { buildFleetReport } = require('../intelligence/reportBuilder');

// ─── GET /api/intelligence/status ────────────────────────────
// Reports whether Gemini API key is configured
router.get('/status', (req, res) => {
  res.json({
    geminiConfigured: isGeminiConfigured(),
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    features: ['ask-fleet', 'risk-detection', 'ai-investigation', 'fleet-report'],
  });
});

// ─── POST /api/intelligence/ask ──────────────────────────────
// Natural Language Analytics against the fleet database
router.post('/ask', async (req, res) => {
  try {
    const { query } = req.body;
    if (!query || typeof query !== 'string' || !query.trim()) {
      return res.status(400).json({ error: 'A query string is required in the request body.' });
    }

    const response = await askFleet(query.trim(), prisma);
    res.json(response);
  } catch (err) {
    console.error('[Intelligence Route /ask]', err);
    res.status(500).json({ error: err.message || 'Failed to process natural language query' });
  }
});

// ─── GET /api/intelligence/risks ─────────────────────────────
// Proactive operational risk detection across 5 classes
router.get('/risks', async (req, res) => {
  try {
    const data = await detectFleetRisks(prisma);
    res.json(data);
  } catch (err) {
    console.error('[Intelligence Route /risks]', err);
    res.status(500).json({ error: err.message || 'Failed to detect fleet risks' });
  }
});

// ─── POST /api/intelligence/investigate ──────────────────────
// Evidence-grounded root cause investigation of a specific risk
router.post('/investigate', async (req, res) => {
  try {
    const { risk } = req.body;
    if (!risk || !risk.category) {
      return res.status(400).json({ error: 'A valid risk object is required in the request body.' });
    }

    const investigation = await investigateRisk(risk, prisma);
    res.json(investigation);
  } catch (err) {
    console.error('[Intelligence Route /investigate]', err);
    res.status(500).json({ error: err.message || 'Failed to investigate risk event' });
  }
});

// ─── GET /api/intelligence/report ───────────────────────────
// Executive-level fleet intelligence report
router.get('/report', async (req, res) => {
  try {
    const report = await buildFleetReport(prisma);
    res.json(report);
  } catch (err) {
    console.error('[Intelligence Route /report]', err);
    res.status(500).json({ error: err.message || 'Failed to generate fleet report' });
  }
});

module.exports = router;

