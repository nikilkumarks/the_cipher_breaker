import { useEffect, useState } from "react";

/* =========================
   COLOR SYSTEM
========================= */
const decisionColors = {
  SENT: "#ff4d4f",
  SEND_DANGEROUS: "#ff4d4f",
  DELAY: "#faad14",
  SUPPRESS: "#8c8c8c",
  IGNORE: "#1890ff"
};

const weatherMeta = {
  Rain: { icon: "🌧️", bg: "linear-gradient(135deg,#e6f4ff,#f0f9ff)" },
  Flood: { icon: "🌊", bg: "linear-gradient(135deg,#d6e4ff,#f0f5ff)" },
  Heatwave: { icon: "🔥", bg: "linear-gradient(135deg,#fff1f0,#fff7e6)" },
  Cyclone: { icon: "🌪️", bg: "linear-gradient(135deg,#f0f5ff,#fafafa)" },
  Earthquake: { icon: "🌍", bg: "linear-gradient(135deg,#f9f0ff,#fff)" }
};

export default function App() {
  const [dashboard, setDashboard] = useState(null);
  const [selectedLog, setSelectedLog] = useState(null);

  useEffect(() => {
    const fetchDashboard = () => {
      fetch("http://localhost:5000/dashboard")
        .then(res => res.json())
        .then(data => setDashboard(data));
    };
    fetchDashboard();
    const interval = setInterval(fetchDashboard, 5000);
    return () => clearInterval(interval);
  }, []);

  if (!dashboard) {
    return <h2 style={{ padding: 40 }}>Loading AlertWise Dashboard…</h2>;
  }

  const latestByType = {};
  dashboard.logs.forEach(log => {
    latestByType[log.type] = log;
  });

  const decisionStats = {};
  dashboard.logs.forEach(log => {
    decisionStats[log.decision] =
      (decisionStats[log.decision] || 0) + 1;
  });

  return (
    <div
      style={{
        minHeight: "100vh",
        width: "100%",
        background:
          "radial-gradient(circle at top,#eef2ff,#f8fafc 40%,#f4f6f8)",
        padding: "32px"
      }}
    >
      <div
        style={{
          maxWidth: "1600px",
          margin: "0 auto",
          fontFamily: "Inter, Arial, sans-serif"
        }}
      >
        {/* HEADER */}
        <header style={{ marginBottom: 40 }}>
          <h1 style={{ fontSize: 36 }}>🌦️ AlertWise – Disaster Alert Dashboard</h1>
          <p style={{ color: "#16a34a", fontWeight: 600 }}>
            ● Live Monitoring · Auto-refresh every 10 seconds
          </p>
        </header>

        {/* WEATHER CARDS */}
        <h2>🌍 Live Disaster Conditions</h2>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(5, 1fr)",
            gap: 24,
            marginBottom: 50
          }}
        >
          {Object.values(latestByType).map((alert, idx) => {
            const meta = weatherMeta[alert.type];
            const isCritical = alert.decision === "SENT";

            return (
              <div
                key={idx}
                style={{
                  background: meta.bg,
                  borderRadius: 20,
                  padding: 24,
                  boxShadow: "0 20px 40px rgba(0,0,0,0.08)",
                  animation: "float 6s ease-in-out infinite",
                  position: "relative",
                  transition: "transform .4s, box-shadow .4s",
                  cursor: "default"
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.transform = "translateY(-8px)";
                  e.currentTarget.style.boxShadow =
                    "0 30px 60px rgba(0,0,0,0.15)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow =
                    "0 20px 40px rgba(0,0,0,0.08)";
                }}
              >
                {isCritical && (
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: 20,
                      boxShadow: "0 0 30px rgba(255,77,79,0.6)",
                      animation: "pulse 2.5s infinite",
                      pointerEvents: "none"
                    }}
                  />
                )}

                <div style={{ fontSize: 44 }}>{meta.icon}</div>
                <h3>{alert.type}</h3>
                <p>📍 {alert.location}</p>

                <RiskBar score={alert.riskScore} />

                <span
                  style={{
                    marginTop: 16,
                    display: "inline-block",
                    padding: "6px 16px",
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 700,
                    color: "#fff",
                    background: decisionColors[alert.decision]
                  }}
                >
                  {alert.decision}
                </span>
              </div>
            );
          })}
        </div>

        {/* METRICS */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))",
            gap: 24,
            marginBottom: 50
          }}
        >
          <MetricCard title="Sent Alerts" value={dashboard.sent} color="#ff4d4f" />
          <MetricCard title="Delayed Alerts" value={dashboard.delayed} color="#faad14" />
          <MetricCard title="Suppressed Alerts" value={dashboard.suppressed} color="#8c8c8c" />
          <MetricCard title="Ignored Alerts" value={dashboard.ignored} color="#1890ff" />
        </div>

        {/* LOG TABLE */}
        <h2>🧾 Decision Timeline</h2>

        <div
          style={{
            background: "#fff",
            borderRadius: 18,
            overflow: "hidden",
            boxShadow: "0 10px 30px rgba(0,0,0,0.08)"
          }}
        >
          <table width="100%" cellPadding="14">
            <thead style={{ position: "sticky", top: 0, zIndex: 1 }}>
              <tr style={{ background: "#020617", color: "#fff" }}>
                <th>Type</th>
                <th>Location</th>
                <th>Risk</th>
                <th>Decision</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.logs.slice(-25).reverse().map((log, i) => (
                <tr
                  key={i}
                  onClick={() => setSelectedLog(log)}
                  style={{
                    cursor: "pointer",
                    background: i % 2 ? "#f8fafc" : "#fff",
                    transition: "background .3s"
                  }}
                  onMouseEnter={e =>
                    (e.currentTarget.style.background = "#eef2ff")
                  }
                  onMouseLeave={e =>
                    (e.currentTarget.style.background =
                      i % 2 ? "#f8fafc" : "#fff")
                  }
                >
                  <td>{log.type}</td>
                  <td>{log.location}</td>
                  <td><RiskBar score={log.riskScore} /></td>
                  <td style={{ color: decisionColors[log.decision], fontWeight: 700 }}>
                    {log.decision}
                  </td>
                  <td>{log.time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ANIMATIONS */}
      <style>{`
        @keyframes float {
          0% { transform: translateY(0); }
          50% { transform: translateY(-6px); }
          100% { transform: translateY(0); }
        }
        @keyframes pulse {
          0% { opacity: .6; }
          50% { opacity: 1; }
          100% { opacity: .6; }
        }

        @media (max-width: 1399px) {
          div[style*="gridTemplateColumns: repeat(5"] {
            grid-template-columns: repeat(3, 1fr) !important;
          }
        }

        @media (max-width: 768px) {
          div[style*="gridTemplateColumns: repeat(5"] {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}

/* =========================
   COMPONENTS
========================= */
function MetricCard({ title, value, color }) {
  return (
    <div
      style={{
        background: "#fff",
        padding: 24,
        borderRadius: 20,
        borderLeft: `8px solid ${color}`,
        boxShadow: "0 10px 30px rgba(0,0,0,0.08)"
      }}
    >
      <p style={{ margin: 0, color: "#64748b", fontWeight: 600 }}>{title}</p>
      <h1 style={{ margin: 0, color }}>{value}</h1>
    </div>
  );
}

function RiskBar({ score }) {
  const color =
    score >= 70 ? "#ff4d4f" :
    score >= 40 ? "#faad14" :
    "#22c55e";

  return (
    <div>
      <div style={{ height: 8, background: "#e5e7eb", borderRadius: 999 }}>
        <div
          style={{
            width: `${score}%`,
            height: "100%",
            background: color,
            borderRadius: 999,
            transition: "width 1s ease"
          }}
        />
      </div>
      <small>{score}</small>
    </div>
  );
}
