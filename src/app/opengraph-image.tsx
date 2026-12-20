import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Gonal — Home Appliances & Electronics Showroom, Sakoli";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background:
            "linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #1e1b4b 100%)",
          color: "#f8fafc",
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
          }}
        >
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "14px",
              background: "#f59e0b",
              color: "#0f172a",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "32px",
              fontWeight: 800,
            }}
          >
            G
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                fontSize: "28px",
                fontWeight: 800,
                letterSpacing: "-0.02em",
              }}
            >
              GONAL
            </span>
            <span
              style={{
                fontSize: "16px",
                color: "#cbd5e1",
                letterSpacing: "0.14em",
                textTransform: "uppercase",
              }}
            >
              Home Appliances &amp; Electronics
            </span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "58px",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              maxWidth: "960px",
            }}
          >
            Dependable appliances for every Indian home.
          </div>
          <div
            style={{
              fontSize: "24px",
              color: "#cbd5e1",
              maxWidth: "880px",
              lineHeight: 1.4,
            }}
          >
            Refrigerators · Washing Machines · Air Conditioners · Smart TVs ·
            Fans · Air Coolers
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid rgba(255,255,255,0.16)",
            paddingTop: "24px",
            fontSize: "20px",
            color: "#e2e8f0",
          }}
        >
          <span>Sakoli Showroom (near Bhandara, Maharashtra)</span>
          <span style={{ color: "#fbbf24", fontWeight: 700 }}>
            Sakoli · Bhandara · Nagpur
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
