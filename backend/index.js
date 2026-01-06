const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors({
  origin: "*"
}));

app.use(express.json());

const PORT = process.env.PORT || 5000;

/* =========================
   CONFIG
========================= */
const ALERT_COOLDOWN = 10 * 1000;
const CHECK_INTERVAL = 10 * 1000;
const SENT_IGNORE_WINDOW = 5 * 60 * 1000; // 🔥 5 minutes after SEND

const SEVERITY_INTERVALS = {
  Critical: 5000,
  High: 15000,
  Medium: 30000,
  Low: 60000
};

/* =========================
   MOCK DISASTER TYPES
========================= */
const disasterAlerts = [
  { id: 1, type: "Rain", location: "Bangalore", riskLevel: 2 },
  { id: 2, type: "Flood", location: "Bangalore", riskLevel: 5 },
  { id: 3, type: "Heatwave", location: "Bangalore", riskLevel: 3 },
  { id: 4, type: "Cyclone", location: "Chennai", riskLevel: 5 },
  { id: 5, type: "Earthquake", location: "Delhi", riskLevel: 5 }
];

/* =========================
   SYSTEM MEMORY
========================= */
let decisionLogs = [];
let lastSentAlerts = {};
let lastProcessedTime = {};      // per alertKey
let alertLifecycle = {};         // per alertKey { attempts, state }
let alertStats = {};             // escalation memory

let metrics = {
  delayed: 0,
  sent: 0,
  suppressed: 0,
  ignored: 0
};

/* =========================
   HELPERS
========================= */
function getAlertKey(alert) {
  return `${alert.type}-${alert.location}`;
}

function classifySeverity(alert) {
  if (["Earthquake", "Flood", "Cyclone"].includes(alert.type)) return "Critical";
  if (alert.riskLevel >= 4) return "High";
  if (alert.riskLevel >= 2) return "Medium";
  return "Low";
}

function calculateRiskScore(alert, severity) {
  const weight = { Critical: 20, High: 15, Medium: 10, Low: 5 };
  return Math.min(weight[severity] * alert.riskLevel, 100);
}

/* =========================
   HUMAN REASONS
========================= */
function humanReason(decision, riskScore) {
  switch (decision) {
    case "SEND_DANGEROUS":
      return `High danger (${riskScore}/100). Immediate alert sent.`;
    case "SEND":
      return "Risk persisted after monitoring. Alert sent.";
    case "DELAY":
      return `Risk moderate (${riskScore}/100). Monitoring before alerting.`;
    case "SUPPRESS":
      return "Risk remained low after repeated checks. Alert suppressed.";
    case "IGNORE":
      return "Alert already sent. Ignoring repeats for 5 minutes.";
    default:
      return "Decision made by system rules.";
  }
}

/* =========================
   DECISION LOGIC
========================= */
function decideAlertAction(alert) {
  const key = getAlertKey(alert);

  if (!alertLifecycle[key]) {
    alertLifecycle[key] = { attempts: 0, state: "NEW" };
  }

  const life = alertLifecycle[key];
  life.attempts += 1;

  if (alert.riskScore >= 80) {
    life.state = "SENT";
    return "SEND_DANGEROUS";
  }

  if (life.attempts <= 2) {
    life.state = "DELAYED";
    return "DELAY";
  }

  if (life.attempts >= 3 && alert.riskScore >= 60) {
    life.state = "SENT";
    return "SEND";
  }

  if (life.attempts >= 3 && alert.riskScore < 60) {
    life.state = "SUPPRESSED";
    return "SUPPRESS";
  }

  return "DELAY";
}

/* =========================
   ESCALATION
========================= */
function shouldEscalate(alertKey, severity, riskScore) {
  if (!alertStats[alertKey]) {
    alertStats[alertKey] = {
      lastRiskScore: riskScore,
      lastSeverity: severity,
      count: 1
    };
    return false;
  }

  const stats = alertStats[alertKey];
  stats.count += 1;
  if (stats.count < 2) return false;

  const rank = { Low: 1, Medium: 2, High: 3, Critical: 4 };

  if (
    riskScore - stats.lastRiskScore >= 25 ||
    rank[severity] > rank[stats.lastSeverity]
  ) {
    stats.lastRiskScore = riskScore;
    stats.lastSeverity = severity;
    return true;
  }

  stats.lastRiskScore = riskScore;
  stats.lastSeverity = severity;
  return false;
}

/* =========================
   SEND NOTIFICATION
========================= */
function sendNotification(alert) {
  const key = getAlertKey(alert);
  const now = Date.now();

  if (lastSentAlerts[key] && now - lastSentAlerts[key] < SENT_IGNORE_WINDOW) {
    metrics.ignored += 1;
    return "IGNORE";
  }

  lastSentAlerts[key] = now;
  metrics.sent += 1;
  return "SENT";
}

/* =========================
   AUTO PROCESSOR
========================= */
function processAlertsAutomatically() {
  const now = Date.now();

  disasterAlerts.forEach(alert => {
    const severity = classifySeverity(alert);
    const alertKey = getAlertKey(alert);

    // ⛔ HARD IGNORE WINDOW (5 minutes after SEND)
    if (
      lastSentAlerts[alertKey] &&
      now - lastSentAlerts[alertKey] < SENT_IGNORE_WINDOW
    ) {
      metrics.ignored += 1;

      decisionLogs.push({
        type: alert.type,
        location: alert.location,
        severity,
        riskScore: calculateRiskScore(alert, severity),
        decision: "IGNORE",
        reason: humanReason("IGNORE"),
        flow: alertLifecycle[alertKey]?.state || "SENT",
        time: new Date().toLocaleTimeString()
      });
      return;
    }

    // ⏱️ Per-alert interval
    if (
      lastProcessedTime[alertKey] &&
      now - lastProcessedTime[alertKey] < SEVERITY_INTERVALS[severity]
    ) return;

    lastProcessedTime[alertKey] = now;

    const riskScore = calculateRiskScore(alert, severity);
    let action = decideAlertAction({ ...alert, severity, riskScore });

    if (
      action === "DELAY" &&
      shouldEscalate(alertKey, severity, riskScore)
    ) {
      action = "SEND_DANGEROUS";
      alertLifecycle[alertKey].state = "SENT";
    }

    let finalDecision = action;

    if (action === "SEND" || action === "SEND_DANGEROUS") {
      finalDecision = sendNotification({ ...alert, severity, riskScore });
    }

    if (finalDecision === "DELAY") metrics.delayed += 1;
    if (finalDecision === "SUPPRESS") metrics.suppressed += 1;

    decisionLogs.push({
      type: alert.type,
      location: alert.location,
      severity,
      riskScore,
      decision: finalDecision,
      reason: humanReason(finalDecision, riskScore),
      flow: alertLifecycle[alertKey].state,
      time: new Date().toLocaleTimeString()
    });
  });
}

setInterval(processAlertsAutomatically, CHECK_INTERVAL);

/* =========================
   DASHBOARD API
========================= */
app.get("/dashboard", (req, res) => {
  res.json({
    sent: metrics.sent,
    delayed: metrics.delayed,
    suppressed: metrics.suppressed,
    ignored: metrics.ignored,
    logs: decisionLogs,
    lifecycle: alertLifecycle
  });
});

/* =========================
   START SERVER
========================= */
app.listen(PORT, () => {
  console.log(`🚀 AlertWise Backend Running (FINAL WITH 5-MIN IGNORE) ${PORT}`);
});
