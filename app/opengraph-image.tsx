import { ImageResponse } from "next/og";

/** Link preview for every page: black and white, like the site. */
export const alt = "AI Visibility Radar: how often AI models recommend AeroLeads";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const brands = ["Apollo", "AeroLeads", "Hunter", "Lusha"];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#ffffff", color: "#000000", padding: 72 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 30 }}>
          <div style={{ width: 36, height: 36, borderRadius: 18, border: "4px solid #000", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 10, height: 10, borderRadius: 5, background: "#000" }} />
          </div>
          AI Visibility Radar
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2, maxWidth: 960 }}>When buyers ask AI which tool to use, is AeroLeads in the answer?</div>
          <div style={{ display: "flex", gap: 28, fontSize: 30, color: "#525252" }}>
            {brands.map((b) => (
              <span key={b} style={{ color: "#000", fontWeight: b === "AeroLeads" ? 700 : 400, borderBottom: `${b === "AeroLeads" ? 4 : 2}px solid #000`, paddingBottom: 4 }}>
                {b}
              </span>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", borderTop: "2px solid #E5E5E5", paddingTop: 24, fontSize: 24, color: "#525252" }}>
          Share of voice, gaps and actions, measured with free AI models
        </div>
      </div>
    ),
    size,
  );
}
