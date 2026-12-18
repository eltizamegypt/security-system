"use client";

import { useState,useEffect,useCallback } from "react";
import { lightReady,resolveSiteLogo } from "@/lib/utils/logos";
import { X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Incident,incidentStatusBadge,severityBadge,fetchPhotosForIncidents } from "@/lib/utils/incidents";
import IncidentSendModal from "@/components/incidents/IncidentSendModal";
import type { IncidentReportData } from "@/components/incidents/IncidentReportVisual";
import { useScreenAccess } from "@/lib/access/useScreenAccess";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";

type IncidentJoined = Incident & {
  category_name: string | null;
  location_point_name: string | null;
  severity_name: string | null;
  severity_code: string | null;
  site_name: string;
  site_logo_url: string | null;
  reported_by_name: string; reported_by_title: string;
  received_by_name: string; received_by_title: string;
};

type Site = { id: string; name: string };
type Filter = "escalated" | "all";

export default function TopManagementIncidentsPage() {
  const supabase = createClient();
  const { can } = useScreenAccess();
  const isOps = can("incidents.tm_control");

  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>("all");

  const [filter, setFilter] = useState<Filter>("escalated");
  const [incidents, setIncidents] = useState<IncidentJoined[]>([]);
  const [photosMap, setPhotosMap] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editImmediateAction, setEditImmediateAction] = useState("");
  const [editConcernedParty, setEditConcernedParty] = useState("");
  const [editRecommendations, setEditRecommendations] = useState("");

  const [sendingBackId, setSendingBackId] = useState<string | null>(null);
  const [revisionNote, setRevisionNote] = useState("");

  const loadSites = useCallback(async () => {
    const { data } = await supabase.from("sites").select("id, name_ar").eq("status", "active").order("name_ar");
    setSites((data ?? []).map((s: { id: string; name_ar: string }) => ({ id: s.id, name: s.name_ar })));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadSites(); }, [loadSites]);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    let query = supabase
      .from("incidents")
      .select("*, ref_incident_categories(name_ar), ref_incident_severities(name_ar, code), deployment_points(name), sites(name_ar, logo_url, logo_dark_bg, logo_from_client, clients(logo_url, logo_dark_bg)), reporter:reported_by(full_name_ar, job_title), receiver:received_by(full_name_ar, job_title)")
      .order("created_at", { ascending: false })
      .limit(200);

    if (filter === "escalated") query = query.eq("status", "executive_review");
    if (selectedSiteId !== "all") query = query.eq("site_id", selectedSiteId);

    const { data } = await query;
    type Row = Incident & {
      ref_incident_categories: { name_ar: string } | null;
      ref_incident_severities: { name_ar: string; code: string } | null;
      deployment_points: { name: string } | null;
      sites: { name_ar: string; logo_url: string | null; logo_dark_bg: boolean | null; logo_from_client: boolean | null; clients: { logo_url: string | null; logo_dark_bg: boolean | null } | { logo_url: string | null; logo_dark_bg: boolean | null }[] | null } | null;
      reporter: { full_name_ar: string; job_title: string | null } | null;
      receiver: { full_name_ar: string; job_title: string | null } | null;
    };
    const rows = ((data ?? []) as unknown as Row[]).map((r) => ({
      ...r,
      category_name: r.ref_incident_categories?.name_ar ?? r.category_free_text ?? null,
      location_point_name: r.deployment_points?.name ?? null,
      severity_name: r.ref_incident_severities?.name_ar ?? null,
      severity_code: r.ref_incident_severities?.code ?? null,
      site_name: r.sites?.name_ar ?? "—",
      site_logo_url: null as string | null,
      reported_by_name: r.reporter?.full_name_ar ?? "—",
      reported_by_title: r.reporter?.job_title ?? "",
      received_by_name: r.receiver?.full_name_ar ?? "—",
      received_by_title: r.receiver?.job_title ?? "",
    }));
    const rawRows = (data ?? []) as unknown as Row[];
    await Promise.all(rows.map(async (r, i) => {
      const st = rawRows[i]?.sites;
      const cl = Array.isArray(st?.clients) ? st?.clients[0] : st?.clients;
      const ref = resolveSiteLogo(st ?? null, cl ?? null);
      r.site_logo_url = ref ? await lightReady(ref) : null;
    }));
    setIncidents(rows);
    setPhotosMap(await fetchPhotosForIncidents(supabase, rows.map((r) => r.id)));
    if (!silent) setLoading(false);
  }, [filter, selectedSiteId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  useLiveRefresh({
    name: "tm-incidents",
    tables: ["incidents", "attachments"],
    onRefresh: () => load(true),
  });

  async function handleMarkOnly(inc: IncidentJoined) {
    setSaving(true);
    await supabase.from("incidents").update({ executive_action: "mark", status: "approved" }).eq("id", inc.id);
    setSaving(false);
    setOpenId(null);
    load();
  }

  async function handleSendBackForRevision(inc: IncidentJoined) {
    setSaving(true);
    await supabase.from("incidents").update({
      status: "reviewed",
      top_management_note: revisionNote || null,
      executive_action: null,
    }).eq("id", inc.id);
    setSaving(false);
    setSendingBackId(null);
    setRevisionNote("");
    setOpenId(null);
    load();
  }

  function startEdit(inc: IncidentJoined) {
    setEditingId(inc.id);
    setEditDescription(inc.description ?? "");
    setEditImmediateAction(inc.immediate_action ?? "");
    setEditConcernedParty(inc.concerned_party ?? "");
    setEditRecommendations(inc.recommendations ?? "");
  }

  async function confirmEditAndApprove(inc: IncidentJoined) {
    setSaving(true);
    await supabase.from("incidents").update({
      description: editDescription || null,
      immediate_action: editImmediateAction || null,
      concerned_party: editConcernedParty || null,
      recommendations: editRecommendations || null,
      executive_action: "edit_greenlight",
      status: "approved",
    }).eq("id", inc.id);
    setSaving(false);
    setEditingId(null);
    setOpenId(null);
    load();
  }

  function buildReportData(inc: IncidentJoined): IncidentReportData {
    return {
      code: inc.code,
      siteName: inc.site_name,
      siteLogoUrl: inc.site_logo_url,
      categoryName: inc.category_name ?? "—",
      incidentDateTime: inc.incident_datetime,
      locationFree: inc.location_point_name ?? inc.location_free,
      description: inc.description,
      immediateAction: inc.immediate_action,
      concernedParty: inc.concerned_party,
      recommendations: inc.recommendations,
      reportedByName: inc.reported_by_display_name || inc.reported_by_name,
      reportedByTitle: inc.reported_by_display_title || inc.reported_by_title || "—",
      receivedByName: inc.received_by_display_name || inc.received_by_name,
      receivedByTitle: (inc.received_by_display_name ? inc.received_by_display_title : "") || inc.received_by_title,
      preparerName: inc.preparer_name || inc.received_by_name,
      preparerTitle: inc.preparer_name ? (inc.preparer_title || "—") : inc.received_by_title,
      projectManagerName: inc.project_manager_name || "—",
      reportDate: new Date(inc.created_at).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" }),
      photos: photosMap[inc.id] ?? [],
    };
  }

  const openInc = incidents.find((i) => i.id === openId) ?? null;

  return (
    <div dir="rtl" className="px-4 pt-5 pb-24">
      <h1 className="text-lg font-bold text-gray-900 mb-3">تقارير الحوادث</h1>

      <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
        <button onClick={() => setSelectedSiteId("all")} className={`text-xs whitespace-nowrap px-3 py-1.5 rounded-lg font-medium ${selectedSiteId === "all" ? "bg-gray-800 text-white" : "border border-gray-200 text-gray-500"}`}>
          كل المواقع
        </button>
        {sites.map((s) => (
          <button key={s.id} onClick={() => setSelectedSiteId(s.id)} className={`text-xs whitespace-nowrap px-3 py-1.5 rounded-lg font-medium ${selectedSiteId === s.id ? "bg-gray-800 text-white" : "border border-gray-200 text-gray-500"}`}>
            {s.name}
          </button>
        ))}
      </div>

      <div className="flex gap-2 mb-4">
        <button onClick={() => setFilter("escalated")} className={`text-xs px-3 py-1.5 rounded-lg font-medium ${filter === "escalated" ? "bg-red-50 text-red-600" : "border border-gray-200 text-gray-500"}`}>
          مُصعّدة للإدارة العليا
        </button>
        <button onClick={() => setFilter("all")} className={`text-xs px-3 py-1.5 rounded-lg font-medium ${filter === "all" ? "bg-blue-50 text-blue-600" : "border border-gray-200 text-gray-500"}`}>
          كل التقارير (السجل الكامل)
        </button>
      </div>

      <div className="flex flex-col gap-2">
        {loading ? (
          <p className="text-sm text-gray-400 text-center py-6">جارٍ التحميل...</p>
        ) : incidents.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-6">{filter === "escalated" ? "مفيش حوادث مُصعّدة حالياً" : "لا توجد تقارير بعد"}</p>
        ) : (
          incidents.map((inc) => {
            const badge = incidentStatusBadge(inc.status);
            const isOpen = openId === inc.id;
            const isEditing = editingId === inc.id;
            return (
              <div key={inc.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3">
                <button onClick={() => { setOpenId(isOpen ? null : inc.id); setEditingId(null); }} className="w-full flex items-center gap-3 text-right">
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-800">{inc.category_name ?? "حادث"} — {inc.site_name}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {inc.incident_datetime ? new Date(inc.incident_datetime).toLocaleDateString("ar-EG", { day: "numeric", month: "long" }) : "—"}
                      {inc.severity_name && <span className={`inline-block mr-2 px-2 py-0.5 rounded-full text-[10px] ${severityBadge(inc.severity_code ?? undefined).className}`}>{inc.severity_name}</span>}
                    </p>
                  </div>
                  <span className={`text-[11px] px-2.5 py-1 rounded-full ${badge.className}`}>{badge.label}</span>
                </button>

                {isOpen && (
                  <div className="mt-4 pt-4 border-t border-gray-100">
                    {!isEditing ? (
                      <>
                        <p className="text-xs text-gray-600 mb-2 leading-relaxed">{inc.description}</p>
                        {inc.immediate_action && <p className="text-xs text-gray-500 mb-1"><span className="font-medium">الإجراءات الفورية:</span> {inc.immediate_action}</p>}
                        {inc.concerned_party && <p className="text-xs text-gray-500 mb-1"><span className="font-medium">الجهة المعنية:</span> {inc.concerned_party}</p>}
                        {inc.recommendations && <p className="text-xs text-gray-500 mb-3"><span className="font-medium">التوصيات:</span> {inc.recommendations}</p>}

                        <button onClick={() => setShowPreview(true)} className="w-full border border-gray-300 text-gray-700 text-sm font-medium py-2.5 rounded-xl mb-2">
                          📄 معاينة التقرير بالشكل الرسمي
                        </button>

                        {inc.status === "executive_review" && (
                          isOps ? (
                          <div className="flex flex-col gap-2">
                            <div className="flex gap-2">
                              <button onClick={() => handleMarkOnly(inc)} disabled={saving} className="flex-1 border border-gray-300 text-gray-700 text-sm font-medium py-2.5 rounded-xl disabled:opacity-50">
                                تأشير فقط
                              </button>
                              <button onClick={() => startEdit(inc)} disabled={saving} className="flex-1 bg-blue-600 text-white text-sm font-bold py-2.5 rounded-xl disabled:opacity-50">
                                تعديل واعتماد
                              </button>
                            </div>
                            {sendingBackId === inc.id ? (
                              <div className="flex flex-col gap-2">
                                <textarea
                                  rows={2}
                                  value={revisionNote}
                                  onChange={(e) => setRevisionNote(e.target.value)}
                                  placeholder="اكتب ملاحظتك لمدير الموقع (اختياري)"
                                  className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 resize-none"
                                />
                                <div className="flex gap-2">
                                  <button onClick={() => { setSendingBackId(null); setRevisionNote(""); }} aria-label="إلغاء" className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all shrink-0"><X size={16} className="text-white" strokeWidth={2.5} /></button>
                                  <button onClick={() => handleSendBackForRevision(inc)} disabled={saving} className="flex-1 bg-orange-500 text-white text-sm font-bold py-2.5 rounded-xl disabled:opacity-50">تأكيد الإرسال</button>
                                </div>
                              </div>
                            ) : (
                              <button onClick={() => setSendingBackId(inc.id)} disabled={saving} className="w-full border border-orange-300 text-orange-600 text-sm font-medium py-2.5 rounded-xl disabled:opacity-50">
                                🔄 إرسال لمدير الموقع للتعديل
                              </button>
                            )}
                          </div>
                          ) : null
                        )}
                        {inc.status !== "executive_review" && (
                          <p className="text-[11px] text-gray-400">القرار التنفيذي: {inc.executive_action === "mark" ? "تم التأشير" : inc.executive_action === "edit_greenlight" ? "تم التعديل والاعتماد" : "—"}</p>
                        )}
                      </>
                    ) : (
                      <div className="flex flex-col gap-3">
                        <div>
                          <label className="text-xs text-gray-500 block mb-1.5">وصف الحادث</label>
                          <textarea rows={3} value={editDescription} onChange={(e) => setEditDescription(e.target.value)} className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 resize-none" />
                        </div>
                        <div>
                          <label className="text-xs text-gray-500 block mb-1.5">الإجراءات العاجلة / الفورية</label>
                          <textarea rows={2} value={editImmediateAction} onChange={(e) => setEditImmediateAction(e.target.value)} className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 resize-none" />
                        </div>
                        <div>
                          <label className="text-xs text-gray-500 block mb-1.5">الجهة المعنية بالحادث</label>
                          <input value={editConcernedParty} onChange={(e) => setEditConcernedParty(e.target.value)} className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2" />
                        </div>
                        <div>
                          <label className="text-xs text-gray-500 block mb-1.5">التوصيات</label>
                          <textarea rows={2} value={editRecommendations} onChange={(e) => setEditRecommendations(e.target.value)} className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 resize-none" />
                        </div>
                        <div className="flex gap-2">
                          <button onClick={() => setEditingId(null)} aria-label="إلغاء" className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all shrink-0"><X size={16} className="text-white" strokeWidth={2.5} /></button>
                          <button onClick={() => confirmEditAndApprove(inc)} disabled={saving} className="flex-1 bg-blue-600 text-white text-sm font-bold py-2.5 rounded-xl disabled:opacity-50">
                            {saving ? "..." : "اعتماد"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {showPreview && openInc && (
        <IncidentSendModal
          data={buildReportData(openInc)}
          toEmail=""
          ccEmails={[]}
          onClose={() => setShowPreview(false)}
          onSent={() => {}}
        />
      )}
    </div>
  );
}
