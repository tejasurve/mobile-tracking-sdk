/*
 * Created on Fri Oct 24 2025
 *
 * Copyright (c) 2025 Tejas Surve
 *
 * Optimized for batched event ingestion with safe atomic updates
 */

import express from "express";
import Session from "../models/Session.js";

const router = express.Router();

router.post("/", async (req, res) => {
  try {
    // ✅ Log the raw request body first
    console.log("🛰️ Incoming /api/v1/ingest payload:");
    console.log(JSON.stringify(req.body, null, 2));
    process.stdout.write("\n"); // force flush

    const events = req.body;

    console.log(`📥 Received ${events.length || 0} events`);

    if (!Array.isArray(events) || events.length === 0) {
      console.warn("⚠️ Invalid or empty payload");
      return res.status(400).json({ error: "Invalid or empty payload" });
    }

    // Group events by session_id
    const grouped = events.reduce((acc, event) => {
      if (!event.session_id) return acc;
      acc[event.session_id] = acc[event.session_id] || [];
      acc[event.session_id].push(event);
      return acc;
    }, {});

    console.log(
      `🗂 Grouped events by session: ${Object.keys(grouped).length} sessions`
    );

    // Process each session
    for (const [sessionId, evts] of Object.entries(grouped)) {
      console.log(
        `🔹 Processing session: ${sessionId} (${evts.length} events)`
      );

      const formattedEvents = evts.map((e) => ({
        timestamp: e.timestamp ? new Date(e.timestamp) : new Date(),
        type: e.type || "unknown",
        screen: e.screen || null,
        description: e.description || "",
        endpoint: e.endpoint || "",
        status: e.status || "unknown",
        response: e.response || {},
        device_info: e.device_info || {},
        battery_status: e.battery_status ?? null,
        network_type: e.network_type || null,
        geolocation: e.geolocation || { lat: 0, lng: 0 },
        last_activity: e.last_activity ? new Date(e.last_activity) : new Date(),
      }));

      // Build $set dynamically to only update non-null fields
      const updateFields = { last_activity: new Date() };

      const firstEvent = evts[0];

      if (firstEvent.msisdn) updateFields.msisdn = firstEvent.msisdn;
      if (firstEvent.customer_id) updateFields.customer_id = firstEvent.customer_id;
      if (firstEvent.ip_address) updateFields.ip_address = firstEvent.ip_address;
      if (firstEvent.device_info) updateFields.device_info = firstEvent.device_info;
      if (firstEvent.battery_status != null) updateFields.battery_status = firstEvent.battery_status;
      if (firstEvent.network_type) updateFields.network_type = firstEvent.network_type;
      if (firstEvent.geolocation) updateFields.geolocation = firstEvent.geolocation;
      if (firstEvent.last_activity) updateFields.last_activity = new Date(firstEvent.last_activity);

      await Session.updateOne(
        { session_id: sessionId },
        {
          $setOnInsert: {
            session_id: sessionId,
            session_start: new Date(),
          },
          $set: updateFields,
          $push: { events: { $each: formattedEvents } },
        },
        { upsert: true }
      );

      console.log(
        `💾 Saved ${formattedEvents.length} events for session ${sessionId}`
      );
    }

    res.status(200).json({
      success: true,
      message: `Processed ${events.length} events across ${
        Object.keys(grouped).length
      } sessions`,
    });
  } catch (err) {
    console.error("❌ Error saving events:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

export default router;
