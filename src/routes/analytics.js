/*
 * Created on Fri Oct 25 2025
 *
 * Enhanced per-screen analytics & summary endpoint
 */

import express from "express";
import Session from "../models/Session.js";

const router = express.Router();

// Helper: normalize events to per-screen structure
function normalizeEvents(session) {
  // If already in screens format, return as-is
  if (session.screens && Object.keys(session.screens).length)
    return session.screens;

  // Else, map flat events array to screens
  const screens = {};
  (session.events || []).forEach((e) => {
    const screenName = e.screen || "Unknown";
    if (!screens[screenName]) screens[screenName] = [];
    screens[screenName].push(e);
  });
  return screens;
}

// Helper: compute metrics per screen
function computeScreenMetrics(session, screenNameFilter = null) {
  const metrics = {};
  const screens = normalizeEvents(session);

  for (const [screenName, events] of Object.entries(screens)) {
    if (screenNameFilter && screenName !== screenNameFilter) continue;

    const screenMetrics = {
      totalInteractions: 0,
      totalApiCalls: 0,
      apiErrors: 0,
      apiSuccesses: 0,
      avgApiResponseTimeMs: 0,
      apiSuccessRate: 0,
      mostFrequentInteraction: null,
      timeSpentMs: 0,
      totalEvents: events.length,
      interactionCounts: {},
    };

    let totalApiTime = 0;
    let apiCountForAvg = 0;
    let timestamps = [];

    for (const e of events) {
      if (e.timestamp) timestamps.push(new Date(e.timestamp).getTime());

      // Interaction events
      if (
        e.type &&
        /button|navigation|card|container|subscription/i.test(e.type)
      ) {
        screenMetrics.totalInteractions += 1;
        screenMetrics.interactionCounts[e.type] =
          (screenMetrics.interactionCounts[e.type] || 0) + 1;
      }

      // API calls
      if (e.endpoint) {
        screenMetrics.totalApiCalls += 1;

        if (e.status >= 400) screenMetrics.apiErrors += 1;
        else screenMetrics.apiSuccesses += 1;

        if (e.responseTimeMs) {
          totalApiTime += e.responseTimeMs;
          apiCountForAvg += 1;
        }
      }
    }

    // Compute averages & success rates
    screenMetrics.avgApiResponseTimeMs = apiCountForAvg
      ? totalApiTime / apiCountForAvg
      : 0;
    screenMetrics.apiSuccessRate = screenMetrics.totalApiCalls
      ? (screenMetrics.apiSuccesses / screenMetrics.totalApiCalls) * 100
      : 0;

    const sortedInteractions = Object.entries(
      screenMetrics.interactionCounts
    ).sort((a, b) => b[1] - a[1]);
    screenMetrics.mostFrequentInteraction = sortedInteractions.length
      ? sortedInteractions[0][0]
      : null;

    if (timestamps.length)
      screenMetrics.timeSpentMs =
        Math.max(...timestamps) - Math.min(...timestamps);

    metrics[screenName] = screenMetrics;
  }

  return metrics;
}

// GET summary (aggregated across sessions OR per-session)
router.get("/summary", async (req, res) => {
  try {
    const { fromDate, toDate, screenName, sessionId } = req.query;

    if (!fromDate || !toDate) {
      return res
        .status(400)
        .json({ error: "fromDate and toDate are required" });
    }

    const query = {
      created_at: { $gte: new Date(fromDate), $lte: new Date(toDate) },
    };
    if (sessionId) query.session_id = sessionId;

    const sessions = await Session.find(query).lean();
    if (!sessions.length)
      return res.status(404).json({ error: "No sessions found" });

    const aggregatedMetrics = {};

    sessions.forEach((session) => {
      const metrics = computeScreenMetrics(session, screenName);
      for (const [screen, data] of Object.entries(metrics)) {
        if (!aggregatedMetrics[screen]) {
          aggregatedMetrics[screen] = { ...data };
        } else {
          // Aggregate counts
          aggregatedMetrics[screen].totalInteractions += data.totalInteractions;
          aggregatedMetrics[screen].totalApiCalls += data.totalApiCalls;
          aggregatedMetrics[screen].apiErrors += data.apiErrors;
          aggregatedMetrics[screen].apiSuccesses += data.apiSuccesses;
          aggregatedMetrics[screen].totalEvents += data.totalEvents;
          aggregatedMetrics[screen].timeSpentMs += data.timeSpentMs;

          // Merge interaction counts
          for (const [key, val] of Object.entries(data.interactionCounts)) {
            aggregatedMetrics[screen].interactionCounts[key] =
              (aggregatedMetrics[screen].interactionCounts[key] || 0) + val;
          }
        }
      }
    });

    // Recompute averages & success rate
    for (const screen of Object.keys(aggregatedMetrics)) {
      const m = aggregatedMetrics[screen];
      m.apiSuccessRate = m.totalApiCalls
        ? (m.apiSuccesses / m.totalApiCalls) * 100
        : 0;
      const sortedInteractions = Object.entries(m.interactionCounts).sort(
        (a, b) => b[1] - a[1]
      );
      m.mostFrequentInteraction = sortedInteractions.length
        ? sortedInteractions[0][0]
        : null;
    }

    res.status(200).json({
      sessionId: sessionId || null,
      fromDate,
      toDate,
      screenName: screenName || null,
      screens: aggregatedMetrics,
    });
  } catch (err) {
    console.error("❌ Error fetching summary:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// GET analytics for a session by sessionId
router.get("/:sessionId", async (req, res) => {
  try {
    console.log(`\n✅ Fetching session: ${req.params.sessionId}`);

    const session = await Session.findOne({ session_id: req.params.sessionId })
      .select(
        "session_id msisdn customer_id ip_address session_start device_info battery_status network_type geolocation last_activity events"
      )
      .lean();

    if (!session) {
      console.warn(`⚠️ Session not found: ${req.params.sessionId}`);
      return res.status(404).json({ error: "Session not found" });
    }

    console.log("📄 Raw session from DB:", session);

    const screenMetrics = computeScreenMetrics(session);
  const networkFailures = (session.events || [])
  .filter(e => e.status != null) // exclude null or undefined status
  .filter(e => {
    const status = parseInt(e.status); // safe now, status is not null
    return status < 200 || status >= 300;
  })
  .map(e => ({
    endpoint: e.endpoint,
    statusCode: e.status, // keep as string
    responseBody: e.response || null,
    timestamp: e.timestamp || null
  }));



    const response = {
      session_id: session.session_id,
      msisdn: session.msisdn,
      customer_id: session.customer_id,
      ip_address: session.ip_address,
      session_start: session.session_start,
      device_info:
        session.device_info || session.events?.[0]?.device_info || null,
      battery_status:
        session.battery_status ?? session.events?.[0]?.battery_status ?? null,
      network_type:
        session.network_type || session.events?.[0]?.network_type || null,
      geolocation: session.geolocation ||
        session.events?.[0]?.geolocation || { lat: 0, lng: 0 },

      last_activity: session.last_activity || (session.events?.length ? session.events[session.events.length - 1].last_activity : null),
      screens: screenMetrics,
      total_events: session.events?.length || 0,
      has_error: session.events?.some((e) => e.status !== "success") || false,
      networkFailures,
      
    };

    console.log(
      `✅ Returning session with ${session.events?.length || 0} events`
    );
    console.log(response);

    res.status(200).json(response);
  } catch (err) {
    console.error("❌ Error fetching session analytics:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

export default router;
