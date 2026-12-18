"use client";

import { forwardRef } from "react";
import { parseLessonContent } from "@/lib/utils/lessonContent";

const NAVY = "#13182B";
const LIME = "#CEDA51";
const SKY = "#7EC6EE";
const FONT = "Calibri, Carlito, Arial, sans-serif";

export type TrainingReportData = {
  siteName: string;
  siteLogoUrl: string | null;
  trainingTypeLabel: string;
  topicLabel: string;
  lessonTitle: string;
  sessionDateLabel: string;
  shiftLabel: string;
  trainerName: string;
  attendeeCount: number;
  notes: string | null;
  lessonContent: string | null;
  photos: string[];
};

function InfoTable({ rows }: { rows: [string, string][] }) {
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #EEF0F2", borderRadius: 8 }}>
      <tbody>
        {rows.map(([label, value], i) => (
          <tr key={i}>
            <td style={{ padding: "10px 14px", fontSize: 12, color: "#8A93A3", border: "1px solid #EEF0F2", width: "42%" }}>{label}</td>
            <td style={{ padding: "10px 14px", fontSize: 13, fontWeight: 700, color: NAVY, border: "1px solid #EEF0F2" }}>{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function splitLessonSections(raw: string) {
  const blocks = parseLessonContent(raw);
  const intro: string[] = [];
  const points: { label: string | null; text: string }[] = [];
  let currentLabel: string | null = null;
  let seenHeading = false;

  for (const b of blocks) {
    if (b.type === "heading") {
      currentLabel = b.text;
      seenHeading = true;
      continue;
    }
    if (!seenHeading) {
      if (b.type === "paragraph") intro.push(b.text);
      else if (b.type === "bullets") intro.push(...b.items);
      continue;
    }
    if (b.type === "paragraph") points.push({ label: currentLabel, text: b.text });
    else if (b.type === "bullets") b.items.forEach((it) => points.push({ label: currentLabel, text: it }));
  }
  return { intro, points };
}

const TrainingReportVisual = forwardRef<HTMLDivElement, { data: TrainingReportData }>(({ data }, ref) => {
  const { intro, points } = data.lessonContent ? splitLessonSections(data.lessonContent) : { intro: [], points: [] };

  return (
    <div ref={ref} dir="rtl" style={{ width: "100%", background: "#fff", fontFamily: FONT, color: "#111827" }}>
      <div style={{ background: NAVY, padding: "22px 36px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <img src="/eltizam-logo-white.svg" alt="Eltizam" style={{ height: 34 }} />
        <div style={{ textAlign: "left" }}>
          <div style={{ color: "#fff", fontWeight: 600, fontSize: 15 }}>Eltizam Egypt</div>
          <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 10, letterSpacing: 1, marginTop: 2 }}>SECURITY MANAGEMENT</div>
        </div>
      </div>
      <div style={{ height: 4, background: `linear-gradient(to left, ${LIME}, ${SKY}, ${NAVY})` }} />

      <div style={{ padding: "22px 36px 0", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 21, fontWeight: 700, color: NAVY }}>تقرير نجاح تدريب</div>
          <div style={{ fontSize: 12, color: "#8A93A3", marginTop: 3 }}>{data.siteName} · {data.trainingTypeLabel}</div>
        </div>
        {data.siteLogoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={data.siteLogoUrl} alt={data.siteName} crossOrigin="anonymous" style={{ height: 42, maxWidth: 150, objectFit: "contain" }} />
        )}
      </div>

      <div style={{ padding: "18px 36px 20px", marginTop: 14, borderTop: "1px solid #EEF0F2" }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, color: NAVY, margin: 0 }}>{data.lessonTitle}</h2>
        <div style={{ fontSize: 11, color: "#8A93A3", marginTop: 4 }}>الموضوع: {data.topicLabel}</div>
      </div>

      <div style={{ padding: "0 36px 28px" }}>
        <InfoTable
          rows={[
            ["التاريخ", data.sessionDateLabel],
            ["الوردية", data.shiftLabel],
            ["القائم بالتدريب", data.trainerName],
            ["إجمالي عدد الحضور", String(data.attendeeCount)],
          ]}
        />
        {data.notes && (
          <p style={{ fontSize: 12, color: "#4B5563", marginTop: 14, lineHeight: 1.7 }}>
            <strong style={{ color: NAVY }}>ملاحظات: </strong>{data.notes}
          </p>
        )}
      </div>

      {(intro.length > 0 || points.length > 0) && (
        <div style={{ padding: "0 36px 28px" }}>
          <div style={{ background: NAVY, color: "#fff", fontWeight: 700, fontSize: 13, padding: "9px 16px", borderRadius: 8, marginBottom: 18 }}>
            المحتوى التعليمي — {data.lessonTitle}
          </div>

          {intro.length > 0 && (
            <div style={{ marginBottom: 18 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: "#8A93A3", marginBottom: 6 }}>مقدمة</div>
              {intro.map((t, i) => (
                <p key={i} style={{ fontSize: 12.5, color: "#374151", lineHeight: 1.8, margin: "0 0 8px" }}>{t}</p>
              ))}
            </div>
          )}

          {points.length > 0 && (
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: "#8A93A3", marginBottom: 8 }}>المحتوى</div>
              <ul style={{ margin: 0, paddingRight: 20 }}>
                {points.map((p, i) => (
                  <li key={i} style={{ fontSize: 12.5, color: "#374151", lineHeight: 1.8, marginBottom: 8 }}>
                    {p.label && <strong style={{ color: NAVY }}>{p.label}: </strong>}
                    {p.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {data.photos.length > 0 && (
        <div style={{ padding: "0 36px 28px" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: NAVY, marginBottom: 10 }}>صور الجلسة</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {data.photos.map((url, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={url} alt="" crossOrigin="anonymous" style={{ width: "100%", height: 180, objectFit: "cover", borderRadius: 8 }} />
            ))}
          </div>
        </div>
      )}

      <div style={{ padding: "14px 36px", borderTop: "1px solid #EEF0F2", fontSize: 10, color: "#9CA3AF", textAlign: "center" }}>
        Eltizam Egypt — Security Management · تقرير مُصدر تلقائيًا من نظام إدارة الأمن
      </div>
    </div>
  );
});

TrainingReportVisual.displayName = "TrainingReportVisual";
export default TrainingReportVisual;
