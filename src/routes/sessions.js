
/*
 * Created on Fri Oct 24 2025
 * 
 * Copyright (c) 2025 Tejas Surve
 */

import express from "express";
import Session from "../models/Session.js";

const router = express.Router();

// GET all sessions (with filters)
// GET all sessions with session-level properties
router.get("/", async (req, res) => {
  try {
    console.log("🛰️ Incoming GET /api/v1/sessions request (no filters)");

    const sessions = await Session.find()
      .sort({ created_at: -1 })
      .select(
        "session_id msisdn customer_id ip_address created_at device_info battery_status network_type geolocation last_activity events"
      );

    console.log(`📦 Found ${sessions.length} session(s)`);

    const data = sessions.map((s) => {
      const hasApiError = s.events.some((e) => e.type === "api_error");

      // Determine last_activity: prefer session-level, fallback to last event
      const lastActivity =
        s.last_activity ||
        (s.events.length ? s.events[s.events.length - 1].last_activity : null);

      return {
        session_id: s.session_id,
        msisdn: s.msisdn,
        customer_id: s.customer_id,
        ip_address: s.ip_address,
        created_at: s.created_at,
        last_activity: lastActivity,
        hasError: hasApiError,
        totalEvents: s.events.length,
      };
    });

    console.log(`✅ Returning ${data.length} sessions\n`);
    console.log(data); // print actual data

    res.json(data);
  } catch (err) {
    console.error("❌ Error fetching sessions:", err);
    res.status(500).json({ error: "Server error" });
  }
});




// GET one session (journey view)
router.get("/:sessionId", async (req, res) => {
  try {
    console.log(`🛰️ GET /api/v1/sessions/${req.params.sessionId} called`);

    const session = await Session.findOne({
      session_id: req.params.sessionId,
    }).select(
      "session_id msisdn customer_id ip_address created_at device_info battery_status network_type geolocation last_activity events"
    );

    console.log("📄 Raw session from DB:", JSON.stringify(session, null, 2));

    if (!session) return res.status(404).json({ error: "Session not found" });

    // Organize events per screen
    const screens = {};
    for (const e of session.events) {
      const screenName = e.screen || "Unknown";
      if (!screens[screenName]) screens[screenName] = [];

      screens[screenName].push({
        timestamp: e.timestamp,
        type: e.type,
        description: e.description,
        endpoint: e.endpoint,
        status: e.status,
        response: e.response,
        device_info: e.device_info || session.device_info || null,
        battery_status: e.battery_status ?? session.battery_status ?? null,
        network_type: e.network_type || session.network_type || null,
        geolocation: e.geolocation || session.geolocation || { lat: 0, lng: 0 },
        last_activity: e.last_activity || session.last_activity || null,
      });
    }

    // Compute last_activity at session level
    const lastActivity =
      session.last_activity ||
      (session.events.length
        ? session.events[session.events.length - 1].last_activity
        : null);

    const responseData = {
      session_id: session.session_id,
      msisdn: session.msisdn,
      customer_id: session.customer_id,
      ip_address: session.ip_address,
      created_at: session.created_at,
      device_info: session.device_info || null,
      battery_status: session.battery_status ?? null,
      network_type: session.network_type || null,
      geolocation: session.geolocation || { lat: 0, lng: 0 },
      last_activity: lastActivity,
      screens,
      total_events: session.events.length,
      has_error: session.events.some((e) => e.status !== "success"),
    };

    console.log("✅ Returning session data:", JSON.stringify(responseData, null, 2));
    res.json(responseData);
  } catch (err) {
    console.error("❌ Error fetching session:", err);
    res.status(500).json({ error: "Server error" });
  }
});


export default router;
