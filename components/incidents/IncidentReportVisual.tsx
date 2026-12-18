"use client";

import { forwardRef } from "react";

const NAVY = "#0E1A2C";
const LIME = "#C4DA00";
const FONT = "Calibri, Carlito, Arial, sans-serif";
const TITLE_FONT = "'BreveTitle-Black', Impact, 'Arial Black', sans-serif";

export type IncidentReportData = {
  code: string;
  siteName: string;
  siteLogoUrl: string | null;
  categoryName: string;
  incidentDateTime: string | null;
  locationFree: string | null;
  description: string | null;
  immediateAction: string | null;
  concernedParty: string | null;
  recommendations: string | null;
  reportedByName: string;
  reportedByTitle: string;
  receivedByName: string;
  receivedByTitle: string;
  preparerName: string;
  preparerTitle: string;
  projectManagerName: string;
  reportDate: string;
  photos: string[];
};

const sectionHeaderStyle: React.CSSProperties = {
  background: NAVY,
  color: "#fff",
  fontWeight: 700,
  fontSize: 14,
  padding: "5px 8px",
  border: "1px solid #000000",
  wordBreak: "break-word",
  textAlign: "center",
};

const LABEL_W = 92;

function SectionHeader({ ar, en, style }: { ar: string; en: string; style?: React.CSSProperties }) {
  return <div style={{ ...sectionHeaderStyle, ...style }}>{ar} — {en}</div>;
}

function FieldRow({ label, value, longText }: { label: string; value: string; longText?: boolean }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", border: "1px solid #000000", borderTop: "none", breakInside: "avoid" }}>
      <div style={{ background: LIME, color: NAVY, fontWeight: 700, fontSize: 12, padding: "5px 8px", width: LABEL_W, flexShrink: 0, wordBreak: "break-word", textAlign: "center" }}>
        {label}
      </div>
      <div style={{ flex: 1, minWidth: 120, fontSize: 12, fontWeight: 700, color: "#111827", padding: "5px 8px", wordBreak: "break-word", whiteSpace: longText ? "pre-line" : "normal", background: "#fff", textAlign: longText ? "right" : "center" }}>
        {value || "—"}
      </div>
    </div>
  );
}

function PairedFieldRow({ l1, v1, l2, v2 }: { l1: string; v1: string; l2: string; v2: string }) {
  const half: React.CSSProperties = { display: "flex", flex: "1 1 50%", minWidth: 150 };
  const lbl: React.CSSProperties = { background: LIME, color: NAVY, fontWeight: 700, fontSize: 12, padding: "5px 6px", width: LABEL_W, flexShrink: 0, wordBreak: "break-word", borderLeft: "1px solid #000000", textAlign: "center" };
  const val: React.CSSProperties = { flex: 1, minWidth: 60, fontSize: 12, fontWeight: 700, color: "#111827", padding: "5px 6px", wordBreak: "break-word", background: "#fff", textAlign: "center" };
  return (
    <div style={{ display: "flex", flexWrap: "wrap", border: "1px solid #000000", borderTop: "none", breakInside: "avoid" }}>
      <div style={half}>
        <div style={lbl}>{l1}</div>
        <div style={val}>{v1 || "—"}</div>
      </div>
      <div style={half}>
        <div style={lbl}>{l2}</div>
        <div style={val}>{v2 || "—"}</div>
      </div>
    </div>
  );
}

const IncidentReportVisual = forwardRef<HTMLDivElement, { data: IncidentReportData }>(
  function IncidentReportVisual({ data }, ref) {
    const dt = data.incidentDateTime ? new Date(data.incidentDateTime) : null;
    const dateStr = dt ? dt.toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" }) : "—";
    const timeStr = dt ? dt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }) : "—";

    const sectionWrap: React.CSSProperties = { breakInside: "avoid" };

    return (
      <div ref={ref} dir="rtl" style={{ background: "#ffffff", width: "100%", maxWidth: "100%", color: "#111827", fontFamily: FONT, overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 14px", background: "#fff", gap: 10 }}>
          {data.siteLogoUrl ? <img src={data.siteLogoUrl} alt="" style={{ height: 40, flexShrink: 0 }} crossOrigin="anonymous" /> : <div style={{ width: 40 }} />}
          <div style={{ flex: 1, textAlign: "center", border: "2px solid #000000", padding: "4px 10px", minWidth: 0 }}>
            <p style={{ fontSize: 28, fontWeight: 400, color: "#333", margin: 0, letterSpacing: 1, fontFamily: TITLE_FONT, lineHeight: 1.15 }}>INCIDENT REPORT</p>
            <p style={{ fontSize: 26, fontWeight: 900, color: "#333", margin: "2px 0 0", fontFamily: FONT, lineHeight: 1.2 }}>تقرير حادث</p>
          </div>
          <img src="/eltizam-logo.png" alt="" style={{ height: 118, flexShrink: 0 }} />
        </div>

        <div style={{ padding: "8px 10px 0", display: "flex", justifyContent: "center", ...sectionWrap }}>
          <div style={{ width: "58%", minWidth: 230 }}>
            <SectionHeader ar="بيانات التقرير" en="Report Information" />
            <FieldRow label="رقم التقرير" value={data.code} />
            <FieldRow label="التقرير بواسطة" value={data.preparerName} />
            <FieldRow label="المسمى الوظيفى" value={data.preparerTitle} />
            <FieldRow label="تاريخ التقرير" value={data.reportDate} />
            <FieldRow label="الموقــــــع" value={data.siteName} />
          </div>
        </div>

        <div style={{ padding: "10px 10px 0", ...sectionWrap }}>
          <SectionHeader ar="تفاصيل الحادث" en="Incident Details" />
          <PairedFieldRow l1="نوع الحادث" v1={data.categoryName} l2="تاريخ الحادث" v2={dateStr} />
          <PairedFieldRow l1="مكان الحادث" v1={data.locationFree ?? ""} l2="توقيت الحادث" v2={timeStr} />
          <FieldRow label="وصف الحادث" value={data.description ?? ""} longText />
          <PairedFieldRow l1="اسم المبلغ" v1={data.reportedByName} l2="وظيفته" v2={data.reportedByTitle} />
          <PairedFieldRow l1="اسم متلقي البلاغ" v1={data.receivedByName} l2="وظيفته" v2={data.receivedByTitle} />
          <FieldRow label="الجهة المعنية بالحادث" value={data.concernedParty ?? ""} longText />
        </div>

        <div style={{ padding: "10px 10px 0", ...sectionWrap }}>
          <div style={{ display: "flex", flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 50%", minWidth: 130 }}>
              <SectionHeader ar="الإجراءات العاجلة / الفورية" en="Immediate Action" style={{ borderLeft: "none" }} />
            </div>
            <div style={{ flex: "1 1 50%", minWidth: 130 }}>
              <SectionHeader ar="التوصيات" en="Recommendation" />
            </div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 50%", minWidth: 130, border: "1px solid #000000", borderTop: "none", borderLeft: "none", padding: "6px 8px", fontSize: 12, fontWeight: 700, background: "#fff", wordBreak: "break-word", whiteSpace: "pre-line", textAlign: "center", display: "flex", flexDirection: "column", justifyContent: "center" }}>
              {data.immediateAction || "—"}
            </div>
            <div style={{ flex: "1 1 50%", minWidth: 130, border: "1px solid #000000", borderTop: "none", padding: "6px 8px", fontSize: 12, fontWeight: 700, background: "#fff", wordBreak: "break-word", whiteSpace: "pre-line", textAlign: "center", display: "flex", flexDirection: "column", justifyContent: "center" }}>
              {data.recommendations || "—"}
            </div>
          </div>
        </div>

        <div style={{ padding: "8px 10px 0", ...sectionWrap }}>
          <SectionHeader ar="صور الحادث" en="Incident Photos" />
          <div style={{ border: "1px solid #000000", borderTop: "none", padding: "8px 10px", background: "#fff" }}>
            {data.photos.length > 0 ? (
              <div style={{ display: "flex", flexWrap: "nowrap", gap: 6 }}>
                {data.photos.slice(0, 4).map((url, i) => (
                  <img key={i} src={url} alt="" crossOrigin="anonymous" loading="lazy" style={{ flex: "1 1 0", minWidth: 0, height: 150, objectFit: "contain", background: "#f3f4f6", borderRadius: 4, border: "1px solid #000000" }} />
                ))}
              </div>
            ) : <span style={{ fontSize: 12, color: "#6b7280" }}>—</span>}
          </div>
        </div>

        <div style={{ padding: "10px 10px 12px", ...sectionWrap }}>
          <div style={{ display: "grid", gridTemplateColumns: "max-content 1fr 1fr 1fr" }}>
            <div style={{ border: "1px solid #000000" }} />
            <div style={{ ...sectionHeaderStyle, fontSize: 11, border: "1px solid #000000", borderRight: "none", whiteSpace: "nowrap" }}>Prepared by — مقدم الطلب</div>
            <div style={{ ...sectionHeaderStyle, fontSize: 11, border: "1px solid #000000", borderRight: "none", whiteSpace: "nowrap" }}>Security site manager — مدير أمن الموقع</div>
            <div style={{ ...sectionHeaderStyle, fontSize: 11, border: "1px solid #000000", borderRight: "none", whiteSpace: "nowrap" }}>Project manager — مدير المشروع</div>
            {([
              ["Name — الإسم", data.projectManagerName, data.preparerName, data.reportedByName],
              ["Signature — التوقيع", data.projectManagerName, data.preparerName, data.reportedByName],
              ["Date — التاريخ", data.reportDate, data.reportDate, data.reportDate],
            ] as [string, string, string, string][]).flatMap(([rowLabel, pm, sm, prep], i) => [
              <div key={`l-${i}`} style={{ background: LIME, color: NAVY, fontWeight: 700, fontSize: 11, border: "1px solid #000000", borderTop: "none", display: "flex", alignItems: "center", justifyContent: "center", padding: "4px 8px", whiteSpace: "nowrap" }}>
                {rowLabel}
              </div>,
              <div key={`p-${i}`} style={{ border: "1px solid #000000", borderTop: "none", borderRight: "none", padding: "4px 6px", textAlign: "center", breakInside: "avoid" }}>
                <p style={{ fontSize: 12, fontWeight: 700, margin: 0, wordBreak: "break-word" }}>{prep}</p>
              </div>,
              <div key={`s-${i}`} style={{ border: "1px solid #000000", borderTop: "none", borderRight: "none", padding: "4px 6px", textAlign: "center", breakInside: "avoid" }}>
                <p style={{ fontSize: 12, fontWeight: 700, margin: 0, wordBreak: "break-word" }}>{sm}</p>
              </div>,
              <div key={`pm-${i}`} style={{ border: "1px solid #000000", borderTop: "none", borderRight: "none", padding: "4px 6px", textAlign: "center", breakInside: "avoid" }}>
                <p style={{ fontSize: 12, fontWeight: 700, margin: 0, wordBreak: "break-word" }}>{pm}</p>
              </div>,
            ])}
          </div>
        </div>
      </div>
    );
  }
);

export default IncidentReportVisual;
