"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Network,ChevronRight,Pointer } from "lucide-react";
import type { HomeDataV2 } from "./TmOpsHome";
import PartnerStrip from "@/components/partners/PartnerStrip";

const SitesMap = dynamic(() => import("@/components/dashboard/SitesMap"), {
  ssr: false,
  loading: () => (
    <div className="rounded-2xl bg-white/[0.05] p-3">
      <p className="text-[11px] font-bold text-white/50 mb-1">Site distribution</p>
      <p className="text-[10px] text-white/35">تحميل الخريطة…</p>
    </div>
  ),
});

function GhostMark() {
  return (
    <span aria-hidden="true" className="absolute -bottom-12 -right-12 flex items-center gap-3 opacity-[0.10] pointer-events-none">
      <span className="w-56 h-56 rotate-45 rounded-3xl bg-brand-sky" />
      <span className="w-56 h-56 rotate-45 rounded-3xl bg-brand-lime" />
    </span>
  );
}

function TapHint() {
  return (
    <span aria-hidden="true" className="absolute top-2 right-2 pointer-events-none">
      <span className="absolute inset-0 rounded-full border border-brand-lime/40 animate-ping" />
      <span className="relative flex items-center justify-center w-6 h-6 rounded-full border border-dashed border-white/35 bg-brand-900/40">
        <Pointer size={12} className="text-brand-lime" strokeWidth={2.5} />
      </span>
    </span>
  );
}

type Props = {
  data: HomeDataV2;
  shift: "day" | "night";
  overallRequired: number;
  topH: number;
  navH: number;
  onOrgOpen: () => void;
  onContractsOpen: () => void;
  onSitesOpen: () => void;
  onManpowerOpen: () => void;
  onGoToAttendance?: () => void;
  onGoToIncidents?: () => void;
  onGoToEventsModule?: () => void;
  onGoToReport?: () => void;
  onEventPreview: (p: { siteId: string; siteName: string }) => void;
};

export default function InsightsPanel({
  data, shift, overallRequired, topH, navH,
  onOrgOpen, onContractsOpen, onSitesOpen, onManpowerOpen,
  onGoToAttendance, onGoToIncidents, onGoToEventsModule, onGoToReport, onEventPreview,
}: Props) {
  const [insTab, setInsTab] = useState<"scale" | "manpower" | "incidents" | "events">("scale");

  const ins = data.insights!;

  const severityCounts: Record<string, { hex: string; count: number }> = {};
  data.sites.forEach((s) => s.incidentsList.forEach((i) => {
    if (i.severityLabel === "لم تُحدد بعد") return;
    if (!severityCounts[i.severityLabel]) severityCounts[i.severityLabel] = { hex: i.severityHex, count: 0 };
    severityCounts[i.severityLabel].count += 1;
  }));
  const totalIncidentsForDonut = Object.values(severityCounts).reduce((s, v) => s + v.count, 0);

  const contractedShift = shift === "day" ? ins.companyDay : ins.companyNight;
  const shiftLabel = shift === "day" ? "Day" : "Night";
  const shortage = Math.max(0, overallRequired - data.presentTotal);
  const shortagePct = overallRequired > 0 ? Math.round((shortage / overallRequired) * 100) : null;
  const covPct = overallRequired > 0 ? Math.round((data.presentTotal / overallRequired) * 100) : null;
  const covVsContracted = contractedShift > 0 ? Math.round((data.presentTotal / contractedShift) * 100) : null;
  const incDelta = ins.incidentsLast30 - ins.incidentsPrev30;
  const roleShortages = Object.entries(data.totalRequiredByRoleAllSites)
    .map(([name, req]) => ({ name, gap: req - (data.roleDeficit.find((r) => r.name === name)?.present ?? 0) }))
    .filter((r) => r.gap > 0)
    .sort((a, b) => b.gap - a.gap)
    .slice(0, 3);
  const yesterdayPct = data.weekTrend[data.weekTrend.length - 2]?.pct ?? null;
  const todayCovPct = data.weekTrend[data.weekTrend.length - 1]?.pct ?? covPct;
  const covTrend = yesterdayPct !== null && todayCovPct !== null ? todayCovPct - yesterdayPct : null;
  const typeMax = Math.max(1, ...ins.incidentTypes.map((t) => t.count));
  const evDelta = ins.eventsLast30 - ins.eventsPrev30;
  const evCatMax = Math.max(1, ...ins.eventCategories.map((c) => c.count));

  return (
      <section
        dir="ltr"
        className="h-dvh snap-start overflow-hidden relative flex flex-col"
        style={{ background: "linear-gradient(165deg,#0f1424,#1c3350 42%,#1b3b3a 78%,#13182B)" }}
      >
        <GhostMark />
        <div className="relative px-5 pb-1.5 shrink-0 flex items-center justify-between gap-2" style={{ paddingTop: topH + 8 }}>
          <div className="flex items-center gap-2 shrink-0">
            <p className="text-[24px] font-extrabold text-white leading-none tracking-tight">Insights</p>
            <button
              onClick={onOrgOpen}
              aria-label="Company org chart"
              className="w-8 h-8 rounded-full bg-white/10 text-brand-lime flex items-center justify-center hover:bg-brand-lime hover:text-brand-900 active:scale-90 transition-all"
            >
              <Network size={15} />
            </button>
          </div>
        </div>

        <div className="relative px-5 shrink-0 grid grid-cols-4 gap-1 mb-3">
          {([["scale", "Scale"], ["manpower", "Manpower"], ["incidents", "Incidents"], ["events", "Events"]] as const).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setInsTab(k)}
              className={`text-[10.5px] font-bold text-center py-2 rounded-xl transition-all ${insTab === k ? "text-brand-900" : "bg-white/[0.08] text-white/55"}`}
              style={insTab === k ? { background: "linear-gradient(to left, #7EC6EE, #CEDA51)" } : undefined}
            >
              {label}
            </button>
          ))}
        </div>

        <div dir="ltr" className="relative flex-1 px-4 overflow-y-auto" style={{ paddingBottom: navH + 16 + 140 }}>
          {insTab === "scale" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onContractsOpen}
                  className="relative text-left rounded-2xl bg-brand-sky/[0.10] border border-white/5 p-3 active:scale-[0.98] transition-transform"
                >
                  <TapHint />
                  <p className="text-[12.5px] font-bold text-white/60 mb-1">Contracts</p>
                  <p className="text-[26px] font-extrabold text-white leading-none">{ins.contractsActive}</p>
                </button>
                <button
                  type="button"
                  onClick={onSitesOpen}
                  className="relative text-left rounded-2xl bg-brand-lime/[0.10] border border-white/5 p-3 active:scale-[0.98] transition-transform"
                >
                  <TapHint />
                  <p className="text-[12.5px] font-bold text-white/60 mb-1">Sites</p>
                  <p className="text-[26px] font-extrabold text-white leading-none">{ins.contractedSiteCount}</p>
                </button>
              </div>

              <div className="-mx-4">
                <div className="px-4 mb-3">
                  <p className="text-[15px] font-extrabold text-white leading-tight">Development Partners</p>
                  <p className="text-[11px] text-white/40 mt-0.5">{ins.developerPartners.length} companies</p>
                </div>
                <PartnerStrip theme="dark" />
              </div>

              <SitesMap sites={ins.siteGeo} />
            </div>
          )}

          {insTab === "manpower" && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-brand-900/40 p-3.5" style={{ boxShadow: "inset 0 3px 8px rgba(0,0,0,0.45)" }}>
                <p className="text-[10px] text-white/45 text-center uppercase tracking-wide">Total Company Manpower · Contracted</p>
                <p className="text-[40px] font-extrabold text-white leading-none text-center mt-1">{ins.companyContracted}</p>
                <div className="flex justify-center gap-6 mt-2 mb-3">
                  <span className="text-[12px] text-white/45">Day <b className="text-white font-extrabold">{ins.companyDay}</b></span>
                  <span className="text-[12px] text-white/45">Night <b className="text-white font-extrabold">{ins.companyNight}</b></span>
                </div>
                <div className="h-px bg-white/10 mb-3" />
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                  {ins.companyRoles.map((r) => (
                    <div key={r.name} className="flex items-center justify-between">
                      <span className="text-[10px] text-white/55 truncate">{r.name}</span>
                      <span className="text-[11px] font-bold text-white/80 shrink-0">{r.total}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 items-stretch">
                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={onManpowerOpen}
                    className="relative text-left rounded-2xl bg-white/[0.06] p-3 active:scale-[0.98] transition-transform"
                  >
                    <TapHint />
                    <p className="text-[10px] text-white/45 mb-1">Present Today · Live</p>
                    <p className="text-[24px] font-extrabold text-brand-lime leading-none">{data.presentTotal}</p>
                    {covTrend !== null && (
                      <p className={`text-[10px] font-bold mt-1 ${covTrend > 0 ? "text-brand-lime" : covTrend < 0 ? "text-red-300" : "text-white/45"}`}>
                        {covTrend > 0 ? `▲ ${covTrend}%` : covTrend < 0 ? `▼ ${Math.abs(covTrend)}%` : "="} <span className="text-white/40 font-normal">vs yesterday</span>
                      </p>
                    )}
                    {covVsContracted !== null && (
                      <p className="text-[9.5px] text-white/40 mt-1">{covVsContracted}% of {contractedShift} contracted ({shiftLabel})</p>
                    )}
                  </button>
                  {onGoToAttendance && (
                  <button
                    type="button"
                    onClick={onGoToAttendance}
                    className="flex-1 rounded-2xl bg-white/[0.06] p-3 flex items-center justify-between gap-2 active:scale-[0.98] transition-transform"
                  >
                    <span className="text-[13px] font-extrabold text-white">Attendance</span>
                    <span className="w-6 h-6 rounded-full bg-brand-lime/15 text-brand-lime flex items-center justify-center shrink-0">
                      <ChevronRight size={14} strokeWidth={2.5} />
                    </span>
                  </button>
                  )}
                </div>
                <div className="rounded-2xl bg-white/[0.06] p-3">
                  <p className="text-[10px] text-white/45 mb-1">Shortage</p>
                  <p className="text-[24px] font-extrabold text-red-300 leading-none">{shortage}</p>
                  {shortagePct !== null && <p className="text-[9.5px] text-white/40 mt-1">{shortagePct}% of required ({shiftLabel})</p>}
                  {roleShortages.length > 0 && (
                    <div className="mt-1.5 pt-1.5 border-t border-white/10 space-y-0.5">
                      {roleShortages.map((r) => (
                        <p key={r.name} className="text-[9px] text-white/45 flex justify-between gap-2">
                          <span className="truncate">{r.name}</span>
                          <span className="text-red-300/80 font-bold shrink-0">−{r.gap}</span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {(() => {
                const last = data.weekTrend.length - 1;
                const days = data.weekTrend.map((w, i) => ({
                  dow: new Date(w.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short" }),
                  pct: i === last
                    ? covPct
                    : overallRequired > 0 && w.required > 0 ? Math.round((w.present / overallRequired) * 100) : null,
                  isToday: i === last,
                }));
                const vals = days.map((d) => d.pct).filter((v): v is number => v !== null);
                const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
                const reported = data.sites.filter((st) => st.status !== "not_reported").length;
                const tone = (p: number | null) =>
                  p === null ? "text-white/40" : p >= 90 ? "text-brand-lime" : p >= 60 ? "text-amber-300" : "text-red-300";
                const barBg = (p: number) => (p >= 90 ? "#CEDA51" : p >= 60 ? "#FBBF24" : "#F87171");
                const CH = 70;
                return (
                  <div className="rounded-2xl bg-white/[0.05] p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-white/60">Weekly coverage</p>
                        <p className="text-[9px] text-white/35 mt-0.5 leading-snug">
                          Present ÷ required · {shiftLabel} shift · all sites
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className={`text-[26px] font-black leading-none ${tone(covPct)}`}>{covPct === null ? "—" : `${covPct}%`}</p>
                        <p className="text-[9px] font-bold text-white/45 mt-1">today</p>
                      </div>
                    </div>
                    <p className="text-[10px] text-white/50 mt-2">
                      <span className="font-bold text-white/80">{data.presentTotal}</span> of {overallRequired} on duty ·{" "}
                      <span className="font-bold text-white/80">{reported}</span> of {data.sites.length} sites reported
                    </p>

                    <div className="relative mt-3" style={{ height: CH + 26 }}>
                      <div className="absolute left-0 right-6 border-t border-dashed border-white/25" style={{ bottom: 26 + CH * 0.9 }} />
                      <span className="absolute right-0 text-[8px] text-white/35" style={{ bottom: 26 + CH * 0.9 - 5 }}>90%</span>
                      <div className="absolute inset-x-0 bottom-0 flex items-end gap-1.5 pr-6">
                        {days.map((d, i) => (
                          <div key={i} className="flex-1 flex flex-col items-center justify-end min-w-0">
                            <span className={`text-[8.5px] font-bold mb-0.5 ${tone(d.pct)}`}>{d.pct === null ? "" : `${d.pct}%`}</span>
                            <div className="w-full flex items-end" style={{ height: CH }}>
                              {d.pct === null ? (
                                <div className="w-full h-px border-t border-dashed border-white/20" />
                              ) : (
                                <div
                                  className="w-full rounded-t-md"
                                  style={{
                                    height: `${Math.max(4, Math.min(d.pct, 100)) * CH / 100}px`,
                                    background: barBg(d.pct),
                                    opacity: d.isToday ? 1 : 0.55,
                                  }}
                                />
                              )}
                            </div>
                            <span className={`text-[8.5px] mt-1.5 ${d.isToday ? "font-extrabold text-white" : "text-white/40"}`}>
                              {d.isToday ? "Today" : d.dow}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[9px] text-white/40 mt-2">
                      <span>Week avg {avg === null ? "—" : `${avg}%`}</span>
                      <span className="flex items-center gap-2">
                        <span><span className="text-brand-lime">●</span> ≥90</span>
                        <span><span className="text-amber-300">●</span> 60–89</span>
                        <span><span className="text-red-300">●</span> &lt;60</span>
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="rounded-2xl bg-white/[0.05] p-3">
                <p className="text-[11px] font-bold text-white/50">Supervision ratio · officers per supervisor</p>
                <p className="text-[8px] text-white/30 mt-0.5 mb-2">Highest / lowest site</p>
                <div className="space-y-2.5">
                  {([["Contracted", ins.supervision.contracted, "—"], ["Present today", ins.supervision.actual, "No attendance"]] as const).map(([label, s, empty]) => (
                    <div key={label}>
                      <p className="text-[9.5px] text-white/45 mb-1">{label}</p>
                      {s ? (
                        <div className="space-y-0.5">
                          <p className="text-[11.5px] font-bold text-white/85 flex justify-between gap-2">
                            <span className="truncate">▲ {s.topName}</span><span className="shrink-0">{s.topRatio}:1</span>
                          </p>
                          <p className="text-[11.5px] font-bold text-white/55 flex justify-between gap-2">
                            <span className="truncate">▼ {s.lowName}</span><span className="shrink-0">{s.lowRatio}:1</span>
                          </p>
                        </div>
                      ) : <p className="text-[10px] text-white/35">{empty}</p>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {insTab === "incidents" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-white/[0.06] p-3">
                  <p className="text-[10px] text-white/45 mb-1">This month</p>
                  <p className="text-[24px] font-extrabold text-white leading-none">{ins.incidentsLast30}</p>
                  <p className={`text-[10px] font-bold mt-1 ${incDelta > 0 ? "text-red-300" : "text-brand-lime"}`}>
                    {incDelta > 0 ? "▲" : incDelta < 0 ? "▼" : "="} {Math.abs(incDelta)} vs last month
                  </p>
                </div>
                <div className="rounded-2xl bg-white/[0.06] p-3">
                  <p className="text-[10px] text-white/45 mb-1">Escalated / closed</p>
                  <p className="text-[24px] font-extrabold text-amber-300 leading-none">{ins.escalatedPct === null ? "—" : `${ins.escalatedPct}%`}</p>
                  <p className="text-[10px] text-white/35 mt-1">of open incidents</p>
                </div>
              </div>

              {totalIncidentsForDonut > 0 && (
                <div className="rounded-2xl bg-white/[0.05] p-3">
                  <p className="text-[11px] font-bold text-white/50 mb-2">By severity</p>
                  <div className="space-y-1">
                    {Object.entries(severityCounts).sort((a, b) => b[1].count - a[1].count).map(([label, v]) => (
                      <span key={label} className="text-[10.5px] text-white/70 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-sm shrink-0" style={{ background: v.hex }} /> {label} — {v.count}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-white/[0.05] p-3">
                <p className="text-[11px] font-bold text-white/50 mb-2">By type · this month</p>
                {ins.incidentTypes.length === 0 ? (
                  <p className="text-[10px] text-white/35">لا يوجد</p>
                ) : (
                  <div className="space-y-1.5">
                    {ins.incidentTypes.map((t) => (
                      <div key={t.label} className="flex items-center gap-2">
                        <span className="text-[10px] text-white/60 w-24 shrink-0 truncate">{t.label}</span>
                        <span className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                          <span className="block h-full rounded-full bg-red-400/80" style={{ width: `${(t.count / typeMax) * 100}%` }} />
                        </span>
                        <span className="text-[10px] font-bold text-white/70 w-4 text-right shrink-0">{t.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {([["Incidents board", onGoToIncidents], ["Report status", onGoToReport]] as const).filter(([, fn]) => !!fn).map(([label, fn]) => (
                <button
                  key={label}
                  type="button"
                  onClick={fn}
                  className="w-full rounded-2xl bg-white/[0.06] p-3 flex items-center justify-between gap-2 active:scale-[0.98] transition-transform"
                >
                  <span className="text-[12px] font-extrabold text-white">{label}</span>
                  <span className="w-6 h-6 rounded-full bg-brand-lime/15 text-brand-lime flex items-center justify-center shrink-0">
                    <ChevronRight size={14} strokeWidth={2.5} />
                  </span>
                </button>
              ))}
            </div>
          )}

          {insTab === "events" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-white/[0.06] p-3">
                  <p className="text-[10px] text-white/45 mb-1">This month</p>
                  <p className="text-[24px] font-extrabold text-white leading-none">{ins.eventsLast30}</p>
                  <p className={`text-[10px] font-bold mt-1 ${evDelta > 0 ? "text-brand-lime" : evDelta < 0 ? "text-red-300" : "text-white/45"}`}>
                    {evDelta > 0 ? "▲" : evDelta < 0 ? "▼" : "="} {Math.abs(evDelta)} <span className="text-white/40 font-normal">vs last month</span>
                  </p>
                </div>
                <div className="rounded-2xl bg-white/[0.06] p-3">
                  <p className="text-[10px] text-white/45 mb-1">Sites reporting</p>
                  <p className="text-[24px] font-extrabold text-brand-lime leading-none">{ins.eventSitesReporting}<span className="text-white/40 text-[14px]">/{data.sites.length}</span></p>
                  <p className="text-[10px] text-white/35 mt-1">logged an event this month</p>
                </div>
              </div>

              {(ins.eventCounters.cars > 0 || ins.eventCounters.units > 0) && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl bg-white/[0.05] p-3">
                    <p className="text-[10px] text-white/45 mb-1">Cars counted · this month</p>
                    <p className="text-[18px] font-extrabold text-white leading-none">{ins.eventCounters.cars}</p>
                  </div>
                  <div className="rounded-2xl bg-white/[0.05] p-3">
                    <p className="text-[10px] text-white/45 mb-1">Units finishing · this month</p>
                    <p className="text-[18px] font-extrabold text-white leading-none">{ins.eventCounters.units}</p>
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-white/[0.05] p-3">
                <p className="text-[11px] font-bold text-white/50 mb-2">By category · this month</p>
                {ins.eventCategories.length === 0 ? (
                  <p className="text-[10px] text-white/35">No events</p>
                ) : (
                  <div className="space-y-1.5">
                    {ins.eventCategories.map((c) => (
                      <div key={c.label} className="flex items-center gap-2">
                        <span className="text-[10px] text-white/60 w-24 shrink-0 truncate">{c.label}</span>
                        <span className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                          <span className="block h-full rounded-full bg-brand-sky/80" style={{ width: `${(c.count / evCatMax) * 100}%` }} />
                        </span>
                        <span className="text-[10px] font-bold text-white/70 w-6 text-right shrink-0">{c.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-white/[0.05] p-3">
                <p className="text-[11px] font-bold text-white/50 mb-2">Most active sites · this month</p>
                {ins.eventTopSites.length === 0 ? (
                  <p className="text-[10px] text-white/35">No events</p>
                ) : (
                  <div className="space-y-1">
                    {ins.eventTopSites.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onEventPreview({ siteId: s.id, siteName: s.name })}
                        className="w-full flex items-center justify-between gap-2 py-1.5 active:scale-[0.98] transition-transform text-left"
                      >
                        <span className="text-[12px] font-bold text-white/85 truncate">{s.name}</span>
                        <span className="flex items-center gap-1.5 shrink-0 text-white/50">
                          <span className="text-[12px] font-extrabold text-brand-lime">{s.count}</span>
                          <ChevronRight size={13} />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {onGoToEventsModule && (
              <button
                type="button"
                onClick={onGoToEventsModule}
                className="w-full rounded-2xl bg-white/[0.06] p-3 flex items-center justify-between gap-2 active:scale-[0.98] transition-transform"
              >
                <span className="text-[12px] font-extrabold text-white">Browse all sites</span>
                <span className="w-6 h-6 rounded-full bg-brand-lime/15 text-brand-lime flex items-center justify-center shrink-0">
                  <ChevronRight size={14} strokeWidth={2.5} />
                </span>
              </button>
              )}
            </div>
          )}
        </div>
      </section>
  );
}
