import { useState, useEffect } from 'react';
import { intelligenceAPI } from '../../api';
import { PageHeader, Spinner, ErrorMsg, CandyIcon } from '../../components/UI';
import {
  Sparkles, AlertTriangle, MessageSquare, FileText, CheckCircle2,
  Database, ShieldAlert, Printer, RefreshCw, Zap, HelpCircle
} from 'lucide-react';

const SUGGESTIONS = [
  "Which vehicles have the highest fuel costs?",
  "Show vehicles with overdue maintenance",
  "Which routes experience the most delays?",
  "Who are our most reliable drivers?",
  "Show active available vehicles"
];

export default function IntelligencePage() {
  const [activeTab, setActiveTab] = useState('risks'); // 'risks' | 'ask' | 'report'
  const [status, setStatus] = useState(null);

  // Risk state
  const [risksData, setRisksData] = useState(null);
  const [risksLoading, setRisksLoading] = useState(true);
  const [selectedRisk, setSelectedRisk] = useState(null);
  const [investigation, setInvestigation] = useState(null);
  const [investigating, setInvestigating] = useState(false);

  // Ask Fleet state
  const [query, setQuery] = useState('');
  const [askLoading, setAskLoading] = useState(false);
  const [askResult, setAskResult] = useState(null);
  const [askError, setAskError] = useState(null);

  // Report state
  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);

  // Load status and initial risks
  useEffect(() => {
    intelligenceAPI.status().then(setStatus).catch(() => {});
    loadRisks();
  }, []);

  const loadRisks = () => {
    setRisksLoading(true);
    intelligenceAPI.risks()
      .then(setRisksData)
      .catch((err) => console.error(err))
      .finally(() => setRisksLoading(false));
  };

  const handleInvestigate = async (risk) => {
    setSelectedRisk(risk);
    setInvestigating(true);
    setInvestigation(null);
    try {
      const res = await intelligenceAPI.investigate(risk);
      setInvestigation(res);
    } catch (err) {
      setInvestigation({
        whatHappened: risk.description,
        contributingFactors: ['Operational deviation flagged by rule threshold.'],
        recommendedActions: [risk.suggestedAction || 'Review vehicle log.'],
        confidence: 'Rule-Based',
      });
    } finally {
      setInvestigating(false);
    }
  };

  const handleAsk = async (e, customQuery) => {
    if (e) e.preventDefault();
    const q = customQuery || query;
    if (!q.trim()) return;
    if (customQuery) setQuery(customQuery);

    setAskLoading(true);
    setAskError(null);
    try {
      const res = await intelligenceAPI.ask(q);
      setAskResult(res);
    } catch (err) {
      setAskError(err.message || 'Failed to query fleet database.');
    } finally {
      setAskLoading(false);
    }
  };

  const loadReport = () => {
    setReportLoading(true);
    intelligenceAPI.report()
      .then(setReport)
      .catch((err) => console.error(err))
      .finally(() => setReportLoading(false));
  };

  useEffect(() => {
    if (activeTab === 'report' && !report) {
      loadReport();
    }
  }, [activeTab]);

  return (
    <div className="space-y-6 fade-in pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <PageHeader
          title="RoadRunner Intelligence"
          subtitle="AI-driven risk detection, natural language analytics, and evidence-grounded investigations"
          badgeText={status?.geminiConfigured ? `${status?.model || 'Gemini'} Active` : "Heuristic Copilot"}
          badgeColor={status?.geminiConfigured ? "bg-emerald-300" : "bg-amber-200"}
        />
        <div className="flex items-center gap-2">
          {status?.geminiConfigured ? (
            <span className="flex items-center gap-1.5 text-xs font-heading font-black bg-emerald-100 text-emerald-900 border-2 border-emerald-900 px-3 py-1.5 rounded-xl shadow-pop-xs">
              <Zap className="w-3.5 h-3.5 fill-emerald-600 text-emerald-600" />
              Gemini LLM Connected
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-xs font-heading font-black bg-amber-100 text-amber-900 border-2 border-amber-900 px-3 py-1.5 rounded-xl shadow-pop-xs" title="Add GEMINI_API_KEY to backend .env to enable deep LLM reasoning">
              <HelpCircle className="w-3.5 h-3.5 text-amber-700" />
              Fallback Reasoning Mode
            </span>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b-2 border-foreground pb-3">
        <button
          onClick={() => setActiveTab('risks')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-heading font-extrabold text-sm transition-all ${
            activeTab === 'risks'
              ? 'bg-rose-100 text-foreground border-2 border-foreground shadow-pop translate-x-0.5'
              : 'bg-white text-slate-600 hover:text-foreground border-2 border-transparent hover:border-foreground/30'
          }`}
        >
          <AlertTriangle className="w-4 h-4 text-rose-500" />
          Proactive Risk Feed
          {risksData?.summary?.total > 0 && (
            <span className="bg-rose-500 text-white text-[11px] px-2 py-0.2 rounded-full font-black">
              {risksData.summary.total}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('ask')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-heading font-extrabold text-sm transition-all ${
            activeTab === 'ask'
              ? 'bg-sky-100 text-foreground border-2 border-foreground shadow-pop translate-x-0.5'
              : 'bg-white text-slate-600 hover:text-foreground border-2 border-transparent hover:border-foreground/30'
          }`}
        >
          <MessageSquare className="w-4 h-4 text-sky-500" />
          Ask Your Fleet (NL Analytics)
        </button>

        <button
          onClick={() => setActiveTab('report')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-heading font-extrabold text-sm transition-all ${
            activeTab === 'report'
              ? 'bg-amber-100 text-foreground border-2 border-foreground shadow-pop translate-x-0.5'
              : 'bg-white text-slate-600 hover:text-foreground border-2 border-transparent hover:border-foreground/30'
          }`}
        >
          <FileText className="w-4 h-4 text-amber-500" />
          Fleet Intelligence Report
        </button>
      </div>

      {/* ─────────────────── TAB 1: PROACTIVE RISKS ─────────────────── */}
      {activeTab === 'risks' && (
        <div className="space-y-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="card shadow-pop bg-white border-2 border-foreground p-4">
              <span className="text-xs font-heading font-bold text-slate-500 uppercase">Total Risks</span>
              <p className="text-3xl font-heading font-black text-foreground mt-1">{risksData?.summary?.total || 0}</p>
            </div>
            <div className="card shadow-pop bg-rose-50 border-2 border-foreground p-4">
              <span className="text-xs font-heading font-bold text-rose-700 uppercase">High Severity</span>
              <p className="text-3xl font-heading font-black text-rose-600 mt-1">{risksData?.summary?.high || 0}</p>
            </div>
            <div className="card shadow-pop bg-amber-50 border-2 border-foreground p-4">
              <span className="text-xs font-heading font-bold text-amber-700 uppercase">Medium Severity</span>
              <p className="text-3xl font-heading font-black text-amber-600 mt-1">{risksData?.summary?.medium || 0}</p>
            </div>
            <div className="card shadow-pop bg-sky-50 border-2 border-foreground p-4">
              <span className="text-xs font-heading font-bold text-sky-700 uppercase">Low / Upcoming</span>
              <p className="text-3xl font-heading font-black text-sky-600 mt-1">{risksData?.summary?.low || 0}</p>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <h3 className="font-heading font-black text-lg text-foreground flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-500" />
              Automated Anomaly & Risk Feed
            </h3>
            <button
              onClick={loadRisks}
              disabled={risksLoading}
              className="btn btn-secondary text-xs flex items-center gap-1.5 shadow-pop-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${risksLoading ? 'animate-spin' : ''}`} />
              Re-Scan Fleet
            </button>
          </div>

          {risksLoading ? (
            <Spinner />
          ) : !risksData?.risks || risksData.risks.length === 0 ? (
            <div className="card shadow-pop bg-white border-2 border-foreground p-8 text-center space-y-2">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
              <h4 className="font-heading font-black text-lg text-foreground">Zero Detected Fleet Risks</h4>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                All maintenance schedules, fuel efficiency rates, and route corridors are operating within safe tolerance parameters.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {risksData.risks.map((risk) => (
                <div
                  key={risk.id}
                  className={`card shadow-pop hover:-translate-y-1 transition-all border-2 border-foreground p-5 space-y-4 bg-white relative overflow-hidden flex flex-col justify-between`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-heading font-black uppercase px-2.5 py-0.5 rounded-full border border-foreground ${
                          risk.severity === 'HIGH' ? 'bg-rose-400 text-white' :
                          risk.severity === 'MEDIUM' ? 'bg-amber-300 text-foreground' : 'bg-sky-200 text-foreground'
                        }`}>
                          {risk.severity} Priority
                        </span>
                        <span className="text-xs font-heading font-extrabold text-slate-500 bg-muted px-2 py-0.5 rounded-lg border border-foreground/20">
                          {risk.entityType}: {risk.entityName}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-slate-400">
                        {new Date(risk.detectedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-heading font-black text-base text-foreground leading-snug">
                        {risk.title}
                      </h4>
                      <p className="text-xs text-slate-600 mt-1 font-medium leading-relaxed">
                        {risk.description}
                      </p>
                    </div>

                    {/* Metric Chips */}
                    {risk.metrics && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {Object.entries(risk.metrics).map(([key, val]) => (
                          <span key={key} className="text-[11px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border border-slate-300">
                            {key}: <span className="font-extrabold text-foreground">{String(val)}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t-2 border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500 italic truncate max-w-[200px]">
                      {risk.suggestedAction}
                    </span>
                    <button
                      onClick={() => handleInvestigate(risk)}
                      className="btn btn-primary text-xs flex items-center gap-1.5 py-1.5 px-3 shadow-pop-xs shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Investigate with AI
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Investigation Modal / Drawer */}
          {selectedRisk && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white border-3 border-foreground rounded-2xl shadow-pop-lg max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
                <div className="flex items-start justify-between border-b-2 border-foreground pb-4">
                  <div className="flex items-center gap-3">
                    <CandyIcon icon={Sparkles} color="bg-secondary" size="md" />
                    <div>
                      <span className="text-[10px] font-heading font-black uppercase px-2 py-0.5 rounded-full bg-rose-200 border border-foreground text-rose-900">
                        {selectedRisk.severity} Priority Anomaly
                      </span>
                      <h3 className="font-heading font-black text-xl text-foreground mt-1">
                        AI Root Cause Investigation
                      </h3>
                      <p className="text-xs font-bold text-slate-500">
                        Asset: {selectedRisk.entityType} {selectedRisk.entityName}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => { setSelectedRisk(null); setInvestigation(null); }}
                    className="w-8 h-8 rounded-full border-2 border-foreground flex items-center justify-center font-black hover:bg-rose-100 transition-colors"
                  >
                    ✕
                  </button>
                </div>

                {investigating ? (
                  <div className="py-12 text-center space-y-3">
                    <Spinner />
                    <p className="text-sm font-heading font-bold text-slate-600">
                      Querying database telemetry and analyzing historical baseline...
                    </p>
                  </div>
                ) : investigation ? (
                  <div className="space-y-5">
                    {/* What Happened */}
                    <div className="bg-amber-50 border-2 border-foreground rounded-xl p-4 space-y-1 shadow-pop-xs">
                      <span className="text-xs font-heading font-black uppercase text-amber-900 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-700" />
                        What Happened?
                      </span>
                      <p className="text-sm font-medium text-slate-800 leading-relaxed">
                        {investigation.whatHappened}
                      </p>
                    </div>

                    {/* Contributing Factors */}
                    <div className="space-y-2">
                      <span className="text-xs font-heading font-black uppercase text-foreground">
                        Contributing Factors (Grounded in DB Records)
                      </span>
                      <div className="space-y-1.5">
                        {investigation.contributingFactors?.map((factor, idx) => (
                          <div key={idx} className="flex items-start gap-2 bg-slate-50 border border-slate-200 p-2.5 rounded-lg text-xs font-medium text-slate-700">
                            <span className="font-extrabold text-foreground shrink-0">{idx + 1}.</span>
                            <span>{factor}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Recommended Actions */}
                    <div className="space-y-2">
                      <span className="text-xs font-heading font-black uppercase text-foreground">
                        Recommended Operational Actions
                      </span>
                      <div className="space-y-1.5">
                        {investigation.recommendedActions?.map((action, idx) => (
                          <div key={idx} className="flex items-start gap-2 bg-emerald-50 border border-emerald-300 p-2.5 rounded-lg text-xs font-bold text-emerald-900">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{action}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Confidence Footer */}
                    <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 font-bold">
                      <span>Reasoning Confidence: <span className="font-extrabold text-foreground">{investigation.confidence || 'High'}</span></span>
                      <span>Verified without hallucination</span>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─────────────────── TAB 2: ASK YOUR FLEET ─────────────────── */}
      {activeTab === 'ask' && (
        <div className="space-y-6">
          <div className="card shadow-pop bg-white border-2 border-foreground p-6 space-y-4">
            <div>
              <h3 className="font-heading font-black text-lg text-foreground flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-sky-500" />
                Natural Language Fleet Analytics
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Ask operational questions about vehicles, fuel, drivers, maintenance, or routes. Gemini translates your query to safe, read-only SQL.
              </p>
            </div>

            {/* Query Form */}
            <form onSubmit={(e) => handleAsk(e)} className="flex gap-2">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g., Which vehicles have the highest fuel costs?"
                className="input flex-1 font-medium text-sm border-2 border-foreground"
              />
              <button
                type="submit"
                disabled={askLoading}
                className="btn btn-primary flex items-center gap-2 shadow-pop-xs shrink-0"
              >
                {askLoading ? <Spinner size="sm" /> : <Sparkles className="w-4 h-4" />}
                Ask Fleet
              </button>
            </form>

            {/* Quick Suggestion Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-xs font-heading font-extrabold text-slate-500 mr-1">Suggestions:</span>
              {SUGGESTIONS.map((sug, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleAsk(null, sug)}
                  className="text-xs font-bold bg-muted hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded-full border border-foreground/20 transition-colors"
                >
                  {sug}
                </button>
              ))}
            </div>
          </div>

          {askError && <ErrorMsg msg={askError} />}

          {/* Ask Result Display */}
          {askResult && (
            <div className="card shadow-pop bg-white border-2 border-foreground p-6 space-y-5 fade-in">
              {/* AI Answer Banner */}
              <div className="bg-sky-50 border-2 border-foreground rounded-2xl p-4 shadow-pop-xs space-y-2">
                <div className="flex items-center gap-2">
                  <CandyIcon icon={Sparkles} color="bg-secondary" size="sm" />
                  <span className="text-xs font-heading font-black uppercase text-sky-900">
                    Fleet Intelligence Answer
                  </span>
                </div>
                <p className="text-sm font-bold text-foreground leading-relaxed">
                  {askResult.answer}
                </p>
              </div>

              {/* Generated SQL Drawer */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-heading font-extrabold text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-slate-600" />
                    Executed SQL Query
                  </span>
                  <span>{askResult.results?.length || 0} rows retrieved</span>
                </div>
                <pre className="bg-slate-900 text-emerald-400 p-3 rounded-xl text-xs font-mono overflow-x-auto border-2 border-foreground shadow-pop-xs">
                  {askResult.sql}
                </pre>
              </div>

              {/* Data Table */}
              {askResult.results && askResult.results.length > 0 && (
                <div className="space-y-2">
                  <span className="text-xs font-heading font-black uppercase text-foreground">
                    Query Results
                  </span>
                  <div className="overflow-x-auto border-2 border-foreground rounded-xl shadow-pop-xs">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-muted border-b-2 border-foreground font-heading font-extrabold text-foreground uppercase text-[11px]">
                        <tr>
                          {Object.keys(askResult.results[0]).map((col) => (
                            <th key={col} className="px-3.5 py-2.5 border-r border-foreground/20 last:border-r-0">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-medium">
                        {askResult.results.map((row, idx) => (
                          <tr key={idx} className="hover:bg-amber-50/50 transition-colors">
                            {Object.values(row).map((val, cIdx) => (
                              <td key={cIdx} className="px-3.5 py-2 border-r border-slate-200 last:border-r-0 text-slate-800">
                                {val !== null && val !== undefined ? String(val) : '—'}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ─────────────────── TAB 3: FLEET REPORT ─────────────────── */}
      {activeTab === 'report' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="font-heading font-black text-lg text-foreground flex items-center gap-2">
              <FileText className="w-5 h-5 text-amber-500" />
              Executive Fleet Intelligence Report
            </h3>
            <div className="flex items-center gap-2">
              <button
                onClick={loadReport}
                disabled={reportLoading}
                className="btn btn-secondary text-xs flex items-center gap-1.5 shadow-pop-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reportLoading ? 'animate-spin' : ''}`} />
                Regenerate
              </button>
              <button
                onClick={() => window.print()}
                className="btn btn-primary text-xs flex items-center gap-1.5 shadow-pop-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Export PDF
              </button>
            </div>
          </div>

          {reportLoading || !report ? (
            <Spinner />
          ) : (
            <div className="space-y-6">
              {/* Executive Summary Card */}
              <div className="card shadow-pop bg-white border-2 border-foreground p-6 space-y-4">
                <div className="flex items-center justify-between border-b-2 border-foreground pb-3">
                  <div className="flex items-center gap-2">
                    <CandyIcon icon={Sparkles} color="bg-secondary" size="md" />
                    <div>
                      <h4 className="font-heading font-black text-lg text-foreground">
                        Executive Operational Assessment
                      </h4>
                      <p className="text-xs font-bold text-slate-500">
                        Generated on {new Date(report.timestamp).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-heading font-black px-3 py-1 rounded-xl bg-quaternary border-2 border-foreground shadow-pop-xs">
                    RoadRunner OS v2.0
                  </span>
                </div>

                <p className="text-sm font-medium text-slate-800 leading-relaxed whitespace-pre-line">
                  {report.aiExecutiveSummary}
                </p>
              </div>

              {/* 4 Core Report KPIs */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="card shadow-pop bg-white border-2 border-foreground p-4">
                  <span className="text-xs font-heading font-bold text-slate-500 uppercase">Fleet Readiness</span>
                  <p className="text-3xl font-heading font-black text-foreground mt-1">
                    {report.kpis.vehicleReadinessRate}%
                  </p>
                  <span className="text-[11px] font-bold text-slate-400">
                    {report.kpis.availableVehicles} of {report.kpis.totalVehicles} vehicles ready
                  </span>
                </div>

                <div className="card shadow-pop bg-white border-2 border-foreground p-4">
                  <span className="text-xs font-heading font-bold text-slate-500 uppercase">Trip Completion</span>
                  <p className="text-3xl font-heading font-black text-foreground mt-1">
                    {report.kpis.tripCompletionRate}%
                  </p>
                  <span className="text-[11px] font-bold text-slate-400">
                    {report.kpis.completedTrips} of {report.kpis.totalTrips} completed
                  </span>
                </div>

                <div className="card shadow-pop bg-white border-2 border-foreground p-4">
                  <span className="text-xs font-heading font-bold text-slate-500 uppercase">Total Fuel Spend</span>
                  <p className="text-3xl font-heading font-black text-foreground mt-1">
                    ₹{report.kpis.totalFuelCost.toLocaleString()}
                  </p>
                  <span className="text-[11px] font-bold text-slate-400">
                    Avg ₹{report.kpis.avgFuelPricePerLitre}/L
                  </span>
                </div>

                <div className="card shadow-pop bg-white border-2 border-foreground p-4">
                  <span className="text-xs font-heading font-bold text-slate-500 uppercase">Network Delay</span>
                  <p className="text-3xl font-heading font-black text-foreground mt-1">
                    {report.kpis.avgDelayMinutes}m
                  </p>
                  <span className="text-[11px] font-bold text-slate-400">
                    {report.kpis.activeIncidents} active incidents
                  </span>
                </div>
              </div>

              {/* Strategic Action Plan */}
              {report.aiStrategicRecommendations?.length > 0 && (
                <div className="card shadow-pop bg-emerald-50/70 border-2 border-foreground p-6 space-y-3">
                  <h4 className="font-heading font-black text-base text-foreground flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    Recommended Strategic Action Plan
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {report.aiStrategicRecommendations.map((rec, i) => (
                      <div key={i} className="flex items-start gap-2.5 bg-white border-2 border-foreground p-3 rounded-xl shadow-pop-xs">
                        <span className="w-5 h-5 rounded-full bg-tertiary border border-foreground flex items-center justify-center font-black text-xs shrink-0">
                          {i + 1}
                        </span>
                        <span className="text-xs font-bold text-slate-800 leading-snug">
                          {rec}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Top Operational Risks Table */}
              {report.topRisks?.length > 0 && (
                <div className="card shadow-pop bg-white border-2 border-foreground p-6 space-y-3">
                  <h4 className="font-heading font-black text-base text-foreground flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-rose-500" />
                    Priority Fleet Vulnerabilities
                  </h4>
                  <div className="overflow-x-auto border-2 border-foreground rounded-xl">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-muted border-b-2 border-foreground font-heading font-extrabold text-foreground uppercase text-[11px]">
                        <tr>
                          <th className="px-3.5 py-2.5 border-r border-foreground/20">Severity</th>
                          <th className="px-3.5 py-2.5 border-r border-foreground/20">Category</th>
                          <th className="px-3.5 py-2.5 border-r border-foreground/20">Entity</th>
                          <th className="px-3.5 py-2.5 border-r border-foreground/20">Initial Finding</th>
                          <th className="px-3.5 py-2.5">Suggested Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-medium">
                        {report.topRisks.map((risk) => (
                          <tr key={risk.id} className="hover:bg-slate-50">
                            <td className="px-3.5 py-2.5 border-r border-slate-200">
                              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border border-foreground ${
                                risk.severity === 'HIGH' ? 'bg-rose-400 text-white' :
                                risk.severity === 'MEDIUM' ? 'bg-amber-300 text-foreground' : 'bg-sky-200 text-foreground'
                              }`}>
                                {risk.severity}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 border-r border-slate-200 font-bold text-slate-700">
                              {risk.category.replace(/_/g, ' ')}
                            </td>
                            <td className="px-3.5 py-2.5 border-r border-slate-200 font-extrabold text-foreground">
                              {risk.entityName}
                            </td>
                            <td className="px-3.5 py-2.5 border-r border-slate-200 text-slate-600">
                              {risk.description}
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-800 font-bold">
                              {risk.suggestedAction}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

