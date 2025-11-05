// models/Session.js

import mongoose from "mongoose";

const eventSchema = new mongoose.Schema({
  timestamp: Date,
  type: String,
  screen: String,
  description: String,
  endpoint: String,
  status: { type: String }, // ✅ changed from Number → String
  response: mongoose.Schema.Types.Mixed,
  device_info: mongoose.Schema.Types.Mixed,
  battery_status: Number,
  network_type: String,
  geolocation: {
    lat: Number,
    lng: Number,
  },
  last_activity: Date,
});

const sessionSchema = new mongoose.Schema({
  session_id: { type: String, unique: true },
  msisdn: String,
  customer_id: String,
  ip_address: String,
  session_start: Date,
  events: [eventSchema],
});

const Session = mongoose.model("Session", sessionSchema);
export default Session;
