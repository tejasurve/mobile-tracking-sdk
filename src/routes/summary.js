
/*
 * Created on Fri Oct 24 2025
 * 
 * Copyright (c) 2025 Tejas Surve
 */
import express from "express";
import Session from "../models/Session.js";

const router = express.Router();

router.get("/summary", async (req, res) => {
  try {
    const { fromDate, toDate, screenName } = req.query;

    const query = {};
    if (fromDate || toDate) query.createdAt = {};
    if (fromDate) query.createdAt.$gte = new Date(fromDate);
    if (toDate) query.createdAt.$lte = new Date(toDate);

    const sessions = await Session.find(query).lean();

    const summary = {};

    for (const session of sessions) {
      for (const [screen, events] of Object.entries(session.screens || {})) {
        if (screenName && screen !== screenName) continue;

        if (!summary[screen]) {
          summary[screen] = {
            totalInteractions: 0,
            totalApiCalls: 0,
            apiErrors: 0,
            apiSuccesses: 0,
            totalEvents: 0,
          };
        }

        for (const e of events) {
          summary[screen].totalEvents += 1;

          if (e.type && /button|navigation|card|container/i.test(e.type)) {
            summary[screen].totalInteractions += 1;
          }

          if (e.endpoint) {
            summary[screen].totalApiCalls += 1;
            if (e.status >= 400) summary[screen].apiErrors += 1;
            else summary[screen].apiSuccesses += 1;
          }
        }
      }
    }

    res.status(200).json({ summary });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

export default router;
