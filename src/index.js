/*
 * Created on Fri Oct 24 2025
 *
 * Copyright (c) 2025 Your Company
 */

import express from "express";
import dotenv from "dotenv";
import helmet from "helmet";
import cors from "cors";
import bodyParser from "body-parser";
import morgan from "morgan";
import os from "os"; // to get local IP
import { connectDB } from "./db.js";
import ingestRouter from "./routes/ingest.js";
import sessionsRouter from "./routes/sessions.js";
import analyticsRouter from "./routes/analytics.js";

dotenv.config();
const app = express();
const PORT = process.env.PORT || 4000;

// Middleware
app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: "5mb" }));
app.use(morgan("dev"));

// Routes
app.use("/api/v1/ingest", ingestRouter);
app.use("/api/v1/sessions", sessionsRouter);

// Add after other routes
app.use("/api/v1/analytics", analyticsRouter);



connectDB();

// Helper to get local network IP
function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === "IPv4" && !iface.internal) {
        return iface.address;
      }
    }
  }
  return "localhost";
}

const LOCAL_IP = getLocalIP();

app.listen(PORT, '0.0.0.0',() => {
  console.log(`🚀 Server running at:`);
  console.log(`   Local:   http://localhost:${PORT}`);
  console.log(`   Network: http://${LOCAL_IP}:${PORT}`);
});
