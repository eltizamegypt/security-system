"use client";

import { forwardRef } from "react";
import type { OrgTree } from "./CompanyOrgDrawer";

const gradLine = {
  height: "1.5px",
  background: "linear-gradient(90deg,#42C8D3,#C4DA00)",
  borderRadius: "2px",
};

function GradientBar({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      background: "linear-gradient(90deg,#42C8D3,#C4DA00)",
      color: "#0E1A2C",
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: 0.5,
      padding: "5px 10px",
      borderRadius: 6,
      marginTop: 18,
      marginBottom: 8,
      display: "block",
    }}>
      {children}
    </div>
  );
}

const OrgTreeVisual = forwardRef<HTMLDivElement, { tree: OrgTree }>(
  function OrgTreeVisual({ tree }, ref) {
    const totalSites = tree.reduce((n, c) => n + c.sites.length, 0);
    const totalRequired = tree.reduce(
      (n, c) => n + c.sites.reduce((s, site) => s + site.roles.reduce((r, role) => r + role.required, 0), 0),
      0
    );
    const dateStr = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

    return (
      <div ref={ref} dir="ltr" style={{
        width: "100%", maxWidth: 380, borderRadius: 16,
        background: "linear-gradient(135deg,#0E1A2C 0%,#172339 55%,#1d2d47 100%)",
        overflow: "hidden",
        boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
        fontFamily: "'Segoe UI', system-ui, sans-serif",
      }}>
        <div style={{ padding: "18px 20px" }}>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10, gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14.5, fontWeight: 700, color: "#FFFFFF", whiteSpace: "nowrap" }}>
                Eltizam Egypt<span style={{ fontSize: 10.5, fontWeight: 500, color: "#A9B0BE" }}> — Security Management</span>
              </div>
              <div style={{ fontSize: 9.5, color: "#8891A3", marginTop: 3, whiteSpace: "nowrap" }}>Developed &amp; Architect by Major Ahmed Hadhoud</div>
            </div>
            <div style={{ padding: 2, flexShrink: 0 }}>
              <img src="/eltizam-logo-white.png" alt="" style={{ height: 42, width: 58, objectFit: "contain", display: "block" }} />
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
            <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: 0.2, color: "#C4DA00" }}>Organization Structure</div>
            <div style={{ textAlign: "right" }}>
              <div style={{
                background: "#C4DA00", color: "#11192B", fontSize: 10, fontWeight: 600,
                padding: "3px 10px", borderRadius: 20, display: "inline-block",
              }}>
                {totalSites} sites
              </div>
              <div style={{ fontSize: 10, color: "#8891A3", marginTop: 4 }}>{dateStr}</div>
            </div>
          </div>

          <div style={{ ...gradLine, marginBottom: 4 }} />

          {tree.map((c) => (
            <div key={c.client}>
              <GradientBar>{c.client.toUpperCase()} · {c.sites.length} {c.sites.length === 1 ? "SITE" : "SITES"}</GradientBar>
              {c.sites.map((s) => {
                const required = s.roles.reduce((n, r) => n + r.required, 0);
                return (
                  <div key={s.id} style={{ marginBottom: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 600, color: "#FFFFFF" }}>{s.name}</span>
                      <span style={{ fontSize: 11, fontWeight: 600, color: "#C9CFDB" }}>{required}</span>
                    </div>
                    {s.roles.length === 0 ? (
                      <div style={{ fontSize: 10.5, color: "#8891A3" }}>لا يوجد هيكل معتمد</div>
                    ) : (
                      <table style={{ width: "100%", borderCollapse: "collapse" }}>
                        <tbody>
                          {s.roles.map((r) => (
                            <tr key={r.name} style={{ borderTop: "0.5px solid rgba(255,255,255,0.07)" }}>
                              <td style={{ padding: "4px 0", fontSize: 11, color: "#C9CFDB" }}>{r.name}</td>
                              <td style={{ padding: "4px 0", fontSize: 11, color: "#FFFFFF", fontWeight: 500, textAlign: "right" }}>{r.required}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                );
              })}
            </div>
          ))}

          <div style={{ height: 1, background: "linear-gradient(90deg,#42C8D3,#C4DA00)", opacity: 0.7, marginTop: 6, marginBottom: 10 }} />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 10, color: "#8891A3" }}>Total required headcount</span>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#C4DA00" }}>{totalRequired}</span>
          </div>
        </div>
      </div>
    );
  }
);

export default OrgTreeVisual;
