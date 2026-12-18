"use client";

import { forwardRef } from "react";
import type { ExportData } from "@/lib/utils/attendanceExport";
import { useCardLogo } from "@/lib/utils/cardLogo";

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
      fontSize: 10,
      fontWeight: 700,
      letterSpacing: 0.5,
      padding: "4px 10px",
      borderRadius: 6,
      marginBottom: 8,
      display: "block",
    }}>
      {children}
    </div>
  );
}

const AttendanceCardVisual = forwardRef<HTMLDivElement, { data: ExportData; compact?: boolean; flushBottom?: boolean }>(
  function AttendanceCardVisual({ data, compact, flushBottom }, ref) {
    const { logo, ratio, pending } = useCardLogo(data);
    const totalReq  = data.roles.reduce((s, r) => s + r.required, 0);
    const totalPres = data.roles.reduce((s, r) => s + r.present, 0);
    const totalShort = Math.max(0, totalReq - totalPres);

    const supervisors = data.roles.filter((r) =>
      r.name.toLowerCase().includes("مشرف") || r.name.toLowerCase().includes("supervisor")
    );
    const supervisorCount = supervisors.reduce((s, r) => s + r.present, 0);
    const guardsPresent = data.roles
      .filter((r) => {
        const n = r.name.toLowerCase();
        return !n.includes("مشرف") && !n.includes("supervisor") && !n.includes("مدير") && !n.includes("manager");
      })
      .reduce((s, r) => s + r.present, 0);
    const perSupervisor = supervisorCount > 0 ? String(Math.round(guardsPresent / supervisorCount)) : "—";

    const zeroSupervisor = supervisorCount === 0 && supervisors.length > 0;
    const highShortage   = totalReq > 0 && (totalShort / totalReq) >= 0.5;
    const showAlert      = zeroSupervisor || highShortage;
    const alertMsg       = zeroSupervisor ? "No supervisor on duty" : `High shortage: ${totalShort} of ${totalReq}`;

    const coveragePct = data.coverage;
    const coverageColor = coveragePct >= 100 ? "#97C459" : coveragePct >= 75 ? "#C4DA00" : "#F09595";

    const dateStr = new Date(data.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const dayName = new Date(data.date).toLocaleDateString("en-GB", { weekday: "long" });
    const shiftEn = data.shiftLabel.includes("نهاري") ? "Day shift" : data.shiftLabel.includes("ليلي") ? "Night shift" : data.shiftLabel;

    const raisedTime  = data.submittedAt
      ? new Date(data.submittedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
      : data.approvedAt
      ? new Date(new Date(data.approvedAt).getTime() - 90 * 60000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
      : "—";
    const approvedTime = data.approvedAt
      ? new Date(data.approvedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
      : "—";

    const notYetSubmitted = data.code === "";

    return (
      <div ref={ref} dir="ltr" data-logo-pending={pending ? "1" : undefined} style={{
        width: "100%", maxWidth: 380, borderRadius: flushBottom ? "16px 16px 0 0" : 16,
        background: "linear-gradient(135deg,#0E1A2C 0%,#172339 55%,#1d2d47 100%)",
        overflow: "hidden",
        boxShadow: flushBottom ? "none" : "0 8px 24px rgba(0,0,0,0.35)",
        fontFamily: "'Segoe UI', system-ui, sans-serif",
      }}>
        <div style={{ padding: "18px 20px" }}>

          <div style={{ position:"relative" }}>
          <div style={{ position:"relative", display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:10, gap:8 }}>
            <div style={{ minWidth:0 }}>
              <div style={{ fontSize:14.5, fontWeight:600, color:"#FFFFFF", whiteSpace:"nowrap" }}>Eltizam Egypt</div>
              <div style={{ fontSize:9, fontWeight:500, color:"rgba(255,255,255,0.5)", letterSpacing:0.5, marginTop:2, whiteSpace:"nowrap" }}>SECURITY MANAGEMENT</div>
            </div>
            <div style={{ padding:2, flexShrink:0 }}>
              <img src="/eltizam-logo-white.png" alt="" style={{ height:42, width:58, objectFit:"contain", display:"block" }} />
            </div>
          </div>

          <div style={{ position:"relative", display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:12 }}>
            <div style={{ display:"flex", alignItems:"center", gap:8, minWidth:0 }}>
              {logo && ratio ? (() => {
                const r = ratio;
                let h = Math.sqrt(1000 / r), w = h * r;
                if (w > 64) { w = 64; h = w / r; }
                if (h > 28) { h = 28; w = h * r; }
                return <img src={logo} alt="" style={{ width: Math.round(w), height: Math.round(h), objectFit:"contain", display:"block", flexShrink:0 }} />;
              })() : null}
              <div style={{
                fontSize:15, fontWeight:700, letterSpacing:0.2, color:"#C4DA00",
              }}>{data.siteName}</div>
            </div>
            <div style={{ textAlign:"right" }}>
              <div style={{
                background:"#C4DA00", color:"#11192B",
                fontSize:10, fontWeight:600,
                padding:"3px 10px", borderRadius:20, display:"inline-block",
              }}>
                {shiftEn}
              </div>
              <div style={{ fontSize:10, color:"#8891A3", marginTop:4, whiteSpace:"nowrap" }}><span style={{ color:"#FFFFFF", fontWeight:600 }}>{dayName}</span> · {dateStr}</div>
            </div>
          </div>

          </div>

          <div style={{ ...gradLine, marginBottom:12 }} />

          {notYetSubmitted ? (
            <div style={{ padding: "24px 0", textAlign: "center" }}>
              <div style={{ fontSize: 12, color: "#8891A3" }}>لم يُسجَّل بعد</div>
            </div>
          ) : (
            <>
              {showAlert && (
                <div style={{
                  background:"rgba(240,149,149,0.12)", border:"0.5px solid rgba(240,149,149,0.3)",
                  borderRadius:8, padding:"7px 12px", marginBottom:10,
                  display:"flex", alignItems:"center", gap:8,
                }}>
                  <span style={{ fontSize:10, color:"#F7C1C1", fontWeight:600, letterSpacing:0.3 }}>ALERT</span>
                  <span style={{ fontSize:11, color:"#FCEBEB" }}>{alertMsg}</span>
                </div>
              )}

              <div style={{ display:"flex", gap:8, marginBottom:16 }}>
                {[
                  { label:"COVERAGE",       value:`${coveragePct}%`,       color: coverageColor,                sub: null, labelSize: 9 },
                  { label:"SHORTAGE",       value:String(totalShort),      color:"#F09595",                    sub: null, labelSize: 9 },
                  { label:"GUARD/SUPERVISOR", value: perSupervisor === "—" ? "—" : `${perSupervisor} / 1`, color:"#C9CFDB", sub: "guards per 1 supervisor", labelSize: 6.5 },
                ].map((kpi) => (
                  <div key={kpi.label} style={{
                    flex:1, background:"rgba(255,255,255,0.05)", border:"0.5px solid rgba(255,255,255,0.1)",
                    borderRadius:10, padding:"6px 6px",
                  }}>
                    <div style={{ fontSize:kpi.labelSize, color:"#8891A3", marginBottom:2, letterSpacing:0, whiteSpace:"nowrap" }}>{kpi.label}</div>
                    <div style={{ fontSize:16, fontWeight:500, color:kpi.color }}>{kpi.value}</div>
                    {kpi.sub && <div style={{ fontSize:6.5, color:"#6B7280", marginTop:1 }}>{kpi.sub}</div>}
                  </div>
                ))}
              </div>

              {!compact && (
                <>
                  <GradientBar>MANPOWER</GradientBar>
                  <table style={{ width:"100%", borderCollapse:"collapse", marginBottom:14 }}>
                    <thead>
                      <tr>
                        {["ROLE","REQ.","PRESENT","SHORT"].map((h, i) => (
                          <td key={h} style={{ padding:"3px 0", fontSize:10, color:"#8891A3", letterSpacing:0.3, textAlign: i === 0 ? "left" : "right" }}>{h}</td>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.roles.map((r) => {
                        const short = Math.max(0, r.required - r.present);
                        return (
                          <tr key={r.name} style={{ borderTop:"0.5px solid rgba(255,255,255,0.07)" }}>
                            <td style={{ padding:"6px 0", fontSize:12, color:"#FFFFFF", fontWeight:500 }}>{r.name}</td>
                            <td style={{ padding:"6px 0", fontSize:12, color:"#C9CFDB", textAlign:"right" }}>{r.required}</td>
                            <td style={{ padding:"6px 0", fontSize:12, color:"#97C459", fontWeight:500, textAlign:"right" }}>{r.present}</td>
                            <td style={{ padding:"6px 0", fontSize:12, textAlign:"right", fontWeight: short>0 ? 500 : 400, color: short>0 ? "#F09595" : "#C9CFDB" }}>{short}</td>
                          </tr>
                        );
                      })}
                      <tr><td colSpan={4} style={{ padding:"2px 0" }}><div style={{ height:1, background:"linear-gradient(90deg,#42C8D3,#C4DA00)", opacity:0.7 }} /></td></tr>
                      <tr>
                        <td style={{ padding:"5px 0", fontSize:12, color:"#FFFFFF", fontWeight:500 }}>Total</td>
                        <td style={{ padding:"5px 0", fontSize:12, color:"#FFFFFF", fontWeight:500, textAlign:"right" }}>{totalReq}</td>
                        <td style={{ padding:"5px 0", fontSize:12, color:"#97C459", fontWeight:500, textAlign:"right" }}>{totalPres}</td>
                        <td style={{ padding:"5px 0", fontSize:12, color: totalShort>0?"#F09595":"#C9CFDB", fontWeight: totalShort>0?500:400, textAlign:"right" }}>{totalShort}</td>
                      </tr>
                    </tbody>
                  </table>

                  {data.equipment.length > 0 && (
                    <>
                      <GradientBar>EQUIPMENT</GradientBar>
                      <table style={{ width:"100%", borderCollapse:"collapse", marginBottom:16 }}>
                        <tbody>
                          {data.equipment.map((e) => {
                            const short = Math.max(0, e.contractual - e.available);
                            return (
                              <tr key={e.name} style={{ borderTop:"0.5px solid rgba(255,255,255,0.07)" }}>
                                <td style={{ padding:"5px 0", fontSize:12, color:"#FFFFFF", fontWeight:500 }}>{e.name}{e.damaged ? " ⚠️" : ""}</td>
                                <td style={{ padding:"5px 0", fontSize:12, color:"#C9CFDB", textAlign:"right" }}>{e.contractual}</td>
                                <td style={{ padding:"5px 0", fontSize:12, color:"#97C459", fontWeight:500, textAlign:"right" }}>{e.available}</td>
                                <td style={{ padding:"5px 0", fontSize:12, textAlign:"right", color: short>0?"#F09595":"#C9CFDB" }}>{short}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </>
                  )}
                </>
              )}

              <div style={{ height:1, background:"linear-gradient(90deg,#42C8D3,#C4DA00)", opacity:0.7, marginBottom:10 }} />
              <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                  <span style={{ fontSize:10, color:"#8891A3" }}>Raised — {data.siteName} OPC</span>
                  <span style={{ fontSize:10, color:"#8891A3" }}>{raisedTime}</span>
                </div>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                  <span style={{ fontSize:10, color: data.code ? "#C4DA00" : "#8891A3", fontWeight:500 }}>
                    {data.approvedAt ? "Approved" : "Pending"} — Site Manager
                  </span>
                  <span style={{ fontSize:10, color: data.code ? "#C4DA00" : "#8891A3", fontWeight:500 }}>{approvedTime}</span>
                </div>
              </div>
            </>
          )}

          <div style={{ textAlign:"center", marginTop:14, fontSize:8, color:"rgba(255,255,255,0.22)", whiteSpace:"nowrap" }}>
            Developed &amp; Architect by Major Ahmed Hadhoud
          </div>
        </div>
      </div>
    );
  }
);

export default AttendanceCardVisual;
