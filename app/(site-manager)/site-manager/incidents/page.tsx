"use client";

import { useState,useEffect,useCallback } from "react";
import { lightReady,resolveSiteLogo } from "@/lib/utils/logos";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { createPortal } from "react-dom";
import { Plus,Eye,Flag,ArrowUpCircle,Trash2,Loader2,Pencil,Camera,ImagePlus,X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
Incident,
IncidentCategory,
DeploymentPoint,
ClientContact,
fetchIncidentCategories,
fetchDeploymentPointsForSite,
fetchClientContactsForSite,
fetchPrimaryClientContact,
fetchLastUsedClientContactId,
fetchPhotosForIncidents,fetchCurrentUserId,
incidentStatusBadge,
canDeleteIncident,
deleteIncident,
uploadIncidentPhoto,
attachPhotosToIncident,
deleteIncidentPhoto
} from "@/lib/utils/incidents";
import IncidentForm,{ ComboField } from "@/components/incidents/IncidentForm";
import EventHistoryCard from "@/components/daily-events/EventHistoryCard";
import { WordIcon,PdfIcon } from "@/components/icons/BrandIcons";
import IncidentReportVisual,{ type IncidentReportData } from "@/components/incidents/IncidentReportVisual";
import { IMMEDIATE_ACTION_PHRASES,RECOMMENDATION_PHRASES } from "@/lib/data/incidentSuggestions";
import { useCapability } from "@/lib/utils/useCapabilities";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";
const IncidentSendModal = dynamic(() => import("@/components/incidents/IncidentSendModal"), { ssr: false });

type Site = { id: string; name: string; logoUrl: string | null };

type IncidentJoined = Incident & {
  category_name: string | null;
  location_point_name: string | null;
  reported_by_name: string; reported_by_title: string;
  received_by_name: string; received_by_title: string;
};

export default function SiteManagerIncidentsPage() {
  const supabase = createClient();
  const canExportIncident = useCapability("incident.export");
  const canEscalateIncident = useCapability("incident.escalate");

  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSite, setSelectedSite] = useState<Site | null>(null);
  const [loadingSites, setLoadingSites] = useState(true);

  const [incidents, setIncidents] = useState<IncidentJoined[]>([]);
  const [photosMap, setPhotosMap] = useState<Record<string, string[]>>({});
  const [loadingList, setLoadingList] = useState(false);

  const [openId, setOpenId] = useState<string | null>(null);

  const [categories, setCategories] = useState<IncidentCategory[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [categoryFreeText, setCategoryFreeText] = useState("");
  const [deploymentPoints, setDeploymentPoints] = useState<DeploymentPoint[]>([]);
  const [locationPointId, setLocationPointId] = useState("");
  const [locationFree, setLocationFree] = useState("");
  const [description, setDescription] = useState("");
  const [immediateAction, setImmediateAction] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [concernedParty, setConcernedParty] = useState("");
  const [projectManagerName, setProjectManagerName] = useState("");
  const [reportedByDisplayName, setReportedByDisplayName] = useState("");
  const [reportedByDisplayTitle, setReportedByDisplayTitle] = useState("");
  const [receivedByDisplayTitle, setReceivedByDisplayTitle] = useState("");
  const [preparerName, setPreparerName] = useState("");
  const [preparerTitle, setPreparerTitle] = useState("");
  const [selfFiledReport, setSelfFiledReport] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [exportingWordId, setExportingWordId] = useState<string | null>(null);
  const [exportingPdfId, setExportingPdfId] = useState<string | null>(null);

  const [routeChoice, setRouteChoice] = useState<"send_client" | "show_top_management">("send_client");
  const [clientContacts, setClientContacts] = useState<ClientContact[]>([]);
  const [clientContactId, setClientContactId] = useState("");
  const [ccEmails, setCcEmails] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showSendModal, setShowSendModal] = useState(false);
  const [adding, setAdding] = useState(false);
  const [pendingOpenId, setPendingOpenId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showActionSuggestions, setShowActionSuggestions] = useState(false);
  const [showRecommendationSuggestions, setShowRecommendationSuggestions] = useState(false);
  const [escalatingId, setEscalatingId] = useState<string | null>(null);

  const MAX_INCIDENT_PHOTOS = 4;
  const [reviewPhotos, setReviewPhotos] = useState<{ url: string; uploading: boolean }[]>([]);
  const [uploadingIncidentPhoto, setUploadingIncidentPhoto] = useState(false);

  const loadSites = useCallback(async () => {
    setLoadingSites(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
    if (!meRow) { setSites([]); setLoadingSites(false); return; }
    const { data: assignRows } = await supabase.from("user_site_assignments").select("site_id").eq("user_id", meRow.id).eq("status", "active");
    const ids = (assignRows ?? []).map((r) => r.site_id as string);
    const { data: siteRows } = await supabase.from("sites").select("id, name_ar, logo_url, logo_dark_bg, logo_from_client, clients(logo_url, logo_dark_bg)").in("id", ids.length ? ids : ["__none__"]).eq("status", "active");
    type SRow = { id: string; name_ar: string; logo_url: string | null; logo_dark_bg: boolean | null; logo_from_client: boolean | null; clients: { logo_url: string | null; logo_dark_bg: boolean | null } | { logo_url: string | null; logo_dark_bg: boolean | null }[] | null };
    const list = await Promise.all(((siteRows ?? []) as unknown as SRow[]).map(async (s) => {
      const cl = Array.isArray(s.clients) ? s.clients[0] : s.clients;
      const ref = resolveSiteLogo(s, cl ?? null);
      return { id: s.id, name: s.name_ar, logoUrl: ref ? await lightReady(ref) : null };
    }));
    setSites(list);
    if (list.length >= 1) setSelectedSite((prev) => prev ?? list[0]);
    setLoadingSites(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadSites(); }, [loadSites]);
  useEffect(() => { fetchCurrentUserId(supabase).then(setCurrentUserId); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!exportingPdfId) return;
    const timer = setTimeout(() => {
      const doPrint = () => { window.print(); setExportingPdfId(null); };
      if (typeof document !== "undefined" && "fonts" in document) {
        (document as unknown as { fonts: { ready: Promise<unknown> } }).fonts.ready.then(doPrint).catch(doPrint);
      } else {
        doPrint();
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [exportingPdfId]);

  const loadIncidents = useCallback(async (silent = false) => {
    if (!selectedSite) return;
    if (!silent) setLoadingList(true);
    const { data } = await supabase
      .from("incidents")
      .select("*, ref_incident_categories(name_ar), deployment_points(name), reporter:reported_by(full_name_ar, job_title), receiver:received_by(full_name_ar, job_title)")
      .eq("site_id", selectedSite.id)
      .order("created_at", { ascending: false })
      .limit(50);

    type Row = Incident & {
      ref_incident_categories: { name_ar: string } | null;
      deployment_points: { name: string } | null;
      reporter: { full_name_ar: string; job_title: string | null } | null;
      receiver: { full_name_ar: string; job_title: string | null } | null;
    };
    const rows = ((data ?? []) as unknown as Row[]).map((r) => ({
      ...r,
      category_name: r.ref_incident_categories?.name_ar ?? r.category_free_text ?? null,
      location_point_name: r.deployment_points?.name ?? null,
      reported_by_name: r.reporter?.full_name_ar ?? "—",
      reported_by_title: r.reporter?.job_title ?? "",
      received_by_name: r.receiver?.full_name_ar ?? "—",
      received_by_title: r.receiver?.job_title ?? "",
    }));
    setIncidents(rows);
    setPhotosMap(await fetchPhotosForIncidents(supabase, rows.map((r) => r.id)));
    if (!silent) setLoadingList(false);
  }, [selectedSite]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadIncidents(); }, [loadIncidents]);

  const searchParams = useSearchParams();
  useEffect(() => {
    const openId = searchParams.get("open");
    if (openId) setPendingOpenId(openId);
  }, [searchParams]);

  useEffect(() => {
    if (!pendingOpenId || incidents.length === 0) return;
    const found = incidents.find((i) => i.id === pendingOpenId);
    if (found) {
      openReview(found);
      setPendingOpenId(null);
    }
  }, [pendingOpenId, incidents]); // eslint-disable-line react-hooks/exhaustive-deps

  useLiveRefresh({
    name: "sm-incidents",
    tables: ["incidents", "attachments"],
    onRefresh: () => loadIncidents(true),
  });

  async function openReview(inc: IncidentJoined) {
    setOpenId(inc.id);
    setCategoryId(inc.category_id ?? "");
    setCategoryFreeText(inc.category_id ? "" : (inc.category_free_text ?? ""));
    setLocationPointId(inc.location_point_id ?? "");
    setLocationFree(inc.location_point_id ? "" : (inc.location_free ?? ""));
    setDescription(inc.description ?? "");
    setImmediateAction(inc.immediate_action ?? "");
    setRecommendations(inc.recommendations ?? "");
    setConcernedParty(inc.concerned_party ?? "");
    const isSelfFiled = !!currentUserId && inc.reported_by === currentUserId;
    setSelfFiledReport(isSelfFiled);
    setReportedByDisplayName(isSelfFiled ? (inc.reported_by_display_name ?? "") : (inc.reported_by_name ?? ""));
    setReportedByDisplayTitle(inc.reported_by_display_title ?? "");
    setReceivedByDisplayTitle(inc.received_by_display_title ?? "");
    setPreparerName(inc.preparer_name ?? "");
    setPreparerTitle(inc.preparer_title ?? "");
    setProjectManagerName(inc.project_manager_name ?? "");
    setRouteChoice((inc.route_choice as "send_client" | "show_top_management") ?? "send_client");
    if (inc.client_contact_id) {
      setClientContactId(inc.client_contact_id);
    } else if (selectedSite) {
      const lastUsed = await fetchLastUsedClientContactId(supabase, selectedSite.id);
      setClientContactId(lastUsed ?? "");
    } else {
      setClientContactId("");
    }
    setCcEmails(inc.cc_emails ?? []);
    setReviewPhotos((photosMap[inc.id] ?? []).map((url) => ({ url, uploading: false })));
    setError("");
    if (!selectedSite) return;
    const [cats, points, contacts] = await Promise.all([
      fetchIncidentCategories(supabase),
      fetchDeploymentPointsForSite(supabase, selectedSite.id),
      fetchClientContactsForSite(supabase, selectedSite.id),
    ]);
    setCategories(cats);
    setDeploymentPoints(points);
    setClientContacts(contacts);
  }

  async function handleAddIncidentPhotos(incidentId: string, files: File[]) {
    if (files.length === 0) return;
    const remaining = MAX_INCIDENT_PHOTOS - reviewPhotos.length;
    if (remaining <= 0) { setError(`أقصى عدد صور للحادث ${MAX_INCIDENT_PHOTOS} صور`); return; }
    const accepted = files.slice(0, remaining);
    setError(files.length > remaining ? `اتقبل أول ${remaining} صور فقط` : "");
    const placeholders = accepted.map(() => ({ url: "", uploading: true }));
    setReviewPhotos((prev) => [...prev, ...placeholders]);
    setUploadingIncidentPhoto(true);
    const urls = await Promise.all(accepted.map((f) => uploadIncidentPhoto(supabase, f)));
    const ok = urls.filter((u): u is string => !!u);
    await attachPhotosToIncident(supabase, incidentId, ok, currentUserId);
    setReviewPhotos((prev) => {
      const withoutPlaceholders = prev.filter((p) => !p.uploading);
      return [...withoutPlaceholders, ...ok.map((url) => ({ url, uploading: false }))];
    });
    setPhotosMap((prev) => ({ ...prev, [incidentId]: [...(prev[incidentId] ?? []), ...ok] }));
    setUploadingIncidentPhoto(false);
  }

  async function handleRemoveIncidentPhoto(incidentId: string, url: string) {
    setReviewPhotos((prev) => prev.filter((p) => p.url !== url));
    setPhotosMap((prev) => ({ ...prev, [incidentId]: (prev[incidentId] ?? []).filter((u) => u !== url) }));
    await deleteIncidentPhoto(supabase, incidentId, url);
  }

  async function saveReviewFields(inc: IncidentJoined) {
    await supabase.from("incidents").update({
      category_id: categoryId || null,
      category_free_text: categoryId ? null : (categoryFreeText || null),
      location_point_id: locationPointId || null,
      location_free: locationPointId ? null : (locationFree || null),
      description: description || null,
      immediate_action: immediateAction || null,
      recommendations: recommendations || null,
      concerned_party: concernedParty || null,
      project_manager_name: projectManagerName || null,
      reported_by_display_name: selfFiledReport ? (reportedByDisplayName || null) : null,
      reported_by_display_title: reportedByDisplayTitle || null,
      received_by_display_title: receivedByDisplayTitle || null,
      preparer_name: preparerName || null,
      preparer_title: preparerTitle || null,
      route_choice: routeChoice,
      client_contact_id: routeChoice === "send_client" ? (clientContactId || null) : inc.client_contact_id,
      cc_emails: ccEmails,
    }).eq("id", inc.id);
  }

  function isIncidentComplete(inc: IncidentJoined): { complete: boolean; missing: string[] } {
    const missing: string[] = [];
    if (!(inc.category_name || inc.category_free_text)) missing.push("نوع الحادث");
    if (!(inc.location_point_name || inc.location_free)) missing.push("مكان الحادث");
    if (!inc.description?.trim()) missing.push("وصف الحادث");
    if (!inc.immediate_action?.trim()) missing.push("الإجراءات العاجلة");
    if (!inc.recommendations?.trim()) missing.push("التوصيات");
    return { complete: missing.length === 0, missing };
  }

  async function exportIncidentWord(inc: IncidentJoined) {
    if (exportingWordId) return;
    setExportingWordId(inc.id);
    try {
      const data = buildReportDataFromIncident(inc);
      const res = await fetch("/api/incidents/export-docx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const result = await res.json().catch(() => null);
        throw new Error(result?.message || "فشل توليد ملف الوورد");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `incident-${inc.code || "report"}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "فشل تصدير ملف الوورد");
    }
    setExportingWordId(null);
  }

  function appendPhrase(current: string, phrase: string) {
    const trimmed = current.trim();
    const bulletLine = `• ${phrase}`;
    if (!trimmed) return bulletLine;
    return trimmed + "\n" + bulletLine;
  }

  function addActionPhrase(phrase: string) {
    setImmediateAction((prev) => appendPhrase(prev, phrase));
  }

  function addRecommendationPhrase(phrase: string) {
    setRecommendations((prev) => appendPhrase(prev, phrase));
  }

  function convertToBullets(text: string): string {
    const trimmed = text.trim();
    if (!trimmed || trimmed.startsWith("•") || trimmed.includes("\n•")) return trimmed;
    const parts = trimmed
      .split(/(?<=[.\u061f!\u060c])\s+/)
      .map((s) => s.replace(/[.\u061f!\u060c]+$/, "").trim())
      .filter(Boolean);
    return parts.length > 1 ? parts.map((p) => `• ${p}`).join("\n") : `• ${trimmed}`;
  }

  async function handleDelete(incidentId: string) {
    setDeleting(true);
    setError("");
    const result = await deleteIncident(supabase, incidentId);
    setDeleting(false);
    if (!result.ok) { setError(result.message ?? "تعذر الحذف"); return; }
    setConfirmDeleteId(null);
    setOpenId(null);
    loadIncidents();
  }

  function buildReportData(inc: IncidentJoined): IncidentReportData {
    return {
      code: inc.code,
      siteName: selectedSite?.name ?? "",
      siteLogoUrl: selectedSite?.logoUrl ?? null,
      categoryName: categories.find((c) => c.id === categoryId)?.name_ar ?? categoryFreeText ?? "—",
      incidentDateTime: inc.incident_datetime,
      locationFree: deploymentPoints.find((p) => p.id === locationPointId)?.name ?? locationFree,
      description: description,
      immediateAction: immediateAction,
      concernedParty: concernedParty,
      recommendations: recommendations,
      reportedByName: reportedByDisplayName || inc.reported_by_name,
      reportedByTitle: reportedByDisplayTitle || inc.reported_by_title || "—",
      receivedByName: inc.received_by_display_name || inc.received_by_name,
      receivedByTitle: (inc.received_by_display_name ? receivedByDisplayTitle : "") || inc.received_by_title,
      preparerName: preparerName || inc.received_by_name,
      preparerTitle: preparerName ? preparerTitle : inc.received_by_title,
      projectManagerName: projectManagerName || "—",
      reportDate: new Date().toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" }),
      photos: photosMap[inc.id] ?? [],
    };
  }

  function buildReportDataFromIncident(inc: IncidentJoined): IncidentReportData {
    return {
      code: inc.code,
      siteName: selectedSite?.name ?? "",
      siteLogoUrl: selectedSite?.logoUrl ?? null,
      categoryName: inc.category_name ?? "—",
      incidentDateTime: inc.incident_datetime,
      locationFree: inc.location_point_name ?? inc.location_free ?? "—",
      description: inc.description ?? "",
      immediateAction: inc.immediate_action ?? "",
      concernedParty: inc.concerned_party ?? "",
      recommendations: inc.recommendations ?? "",
      reportedByName: inc.reported_by_display_name || inc.reported_by_name,
      reportedByTitle: inc.reported_by_display_title || inc.reported_by_title || "—",
      receivedByName: inc.received_by_display_name || inc.received_by_name,
      receivedByTitle: (inc.received_by_display_name ? inc.received_by_display_title : "") || inc.received_by_title,
      preparerName: inc.preparer_name || inc.received_by_name,
      preparerTitle: inc.preparer_name ? (inc.preparer_title || "—") : inc.received_by_title,
      projectManagerName: inc.project_manager_name || "—",
      reportDate: new Date().toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" }),
      photos: photosMap[inc.id] ?? [],
    };
  }

  const [previewIncident, setPreviewIncident] = useState<IncidentJoined | null>(null);
  const [previewToEmail, setPreviewToEmail] = useState("");
  async function handleQuickPreview(inc: IncidentJoined) {
    let email = "";
    if (inc.client_contact_id) {
      const { data } = await supabase.from("client_contacts").select("email").eq("id", inc.client_contact_id).maybeSingle();
      email = data?.email ?? "";
    }
    if (!email && selectedSite) {
      const pm = await fetchPrimaryClientContact(supabase, selectedSite.id);
      email = pm?.email ?? "";
    }
    setPreviewToEmail(email);
    setPreviewIncident(inc);
  }

  async function handleSent(inc: IncidentJoined) {
    await supabase.from("incidents").update({ status: "sent", sent_to_client_at: new Date().toISOString() }).eq("id", inc.id);
    loadIncidents();
  }

  async function handleEscalateDirect(inc: IncidentJoined) {
    if (escalatingId) return;
    setEscalatingId(inc.id);
    await supabase.from("incidents").update({ status: "executive_review", route_choice: "show_top_management" }).eq("id", inc.id);
    await loadIncidents();
    setEscalatingId(null);
  }

  if (loadingSites) return <div dir="rtl" className="px-4 pt-6"><p className="text-sm text-gray-400">جارٍ التحميل...</p></div>;
  if (sites.length === 0) return <div dir="rtl" className="px-4 pt-10 text-center"><p className="text-sm text-gray-500">مفيش مواقع معيّنة لك حالياً</p></div>;

  const openInc = incidents.find((i) => i.id === openId) ?? null;

  return (
    <div dir="rtl" className="relative min-h-screen px-4 pt-5 pb-28">
      {!adding && (
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-bold text-gray-900">تقارير الحوادث</h1>
        </div>
      )}

      {sites.length > 1 && !adding && (
        <div className="flex gap-2 mb-4 overflow-x-auto">
          {sites.map((s) => (
            <button key={s.id} onClick={() => setSelectedSite(s)}
              className={`text-xs whitespace-nowrap px-3 py-1.5 rounded-lg font-medium ${selectedSite?.id === s.id ? "bg-blue-50 text-blue-600" : "border border-gray-200 text-gray-500"}`}>
              {s.name}
            </button>
          ))}
        </div>
      )}

      {adding && selectedSite ? (
        <IncidentForm
          siteId={selectedSite.id}
          skipReview
          onSaved={async (id) => {
            setAdding(false);
            await loadIncidents();
            setPendingOpenId(id);
          }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <div className="flex flex-col gap-3">
        {loadingList ? (
          <p className="text-sm text-gray-400 text-center py-6">جارٍ التحميل...</p>
        ) : incidents.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-6">لا توجد تقارير بعد</p>
        ) : (
          incidents.map((inc) => {
            const badge = incidentStatusBadge(inc.status);
            const { complete: incComplete } = isIncidentComplete(inc);
            const badgeLabel = inc.status === "submitted" ? (incComplete ? "تمت المراجعة" : "بانتظار مراجعتك") : badge.label;
            const badgeTone: "success" | "warning" = inc.status === "approved" || inc.status === "sent" || (inc.status === "submitted" && incComplete) ? "success" : "warning";
            const isOpen = openId === inc.id;
            return (
              <div key={inc.id} className="flex flex-col gap-0">
                <div className="w-full text-right">
                  <EventHistoryCard
                    photoUrls={photosMap[inc.id] ?? []}
                    categoryLabel={inc.category_name ?? "حادث"}
                    caption={inc.description || inc.category_name || "حادث"}
                    timeLabel={inc.incident_datetime ? new Date(inc.incident_datetime).toLocaleString("ar-EG", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—"}
                    statusBadge={{ label: badgeLabel, tone: badgeTone }}
                    onBadgeClick={inc.status === "submitted" ? () => openReview(inc) : undefined}
                    placeLabel={inc.location_point_name ?? inc.location_free ?? null}
                    currentCategoryCode={inc.category_name ? "classified" : undefined}
                    photoOverlay={
                      (photosMap[inc.id]?.length ?? 0) > 0 ? (
                        <button
                          onClick={(e) => { e.stopPropagation(); handleQuickPreview(inc); }}
                          aria-label="معاينة سريعة"
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full shadow-lg active:scale-95 transition-transform"
                          style={{ background: "linear-gradient(to left, #7EC6EE, #CEDA51)" }}
                        >
                          <Eye size={15} className="text-brand-900" strokeWidth={2.5} />
                          <span className="text-[11px] font-bold text-brand-900">معاينة</span>
                        </button>
                      ) : undefined
                    }
                    footer={
                      <div className="flex items-center justify-between mt-1.5">
                        <div className="flex items-center gap-3">
                          {canDeleteIncident(inc.status) && (
                            <button
                              onClick={() => setConfirmDeleteId(inc.id)}
                              aria-label="حذف البلاغ نهائيًا"
                              className="flex items-center justify-center w-9 h-9 rounded-full bg-red-50 hover:bg-red-100"
                            >
                              <Trash2 size={17} className="text-red-500" />
                            </button>
                          )}
                          {canDeleteIncident(inc.status) && (
                            <button
                              onClick={() => openReview(inc)}
                              aria-label="تعديل تفاصيل البلاغ"
                              className={`flex items-center justify-center w-9 h-9 rounded-full hover:bg-gray-200 ${!incComplete ? "bg-amber-100 ring-2 ring-amber-400 animate-pulse" : "bg-gray-100"}`}
                            >
                              <Pencil size={17} className={!incComplete ? "text-amber-600" : "text-gray-600"} />
                            </button>
                          )}
                          {canEscalateIncident && (
                            inc.route_choice === "show_top_management" && (inc.status === "executive_review" || inc.status === "sent") ? (
                              <span
                                className="flex items-center gap-1 h-9 px-2.5 rounded-full bg-amber-50"
                                aria-label="تم الرفع للإدارة العليا للاعتماد"
                                title="تم الرفع للإدارة العليا للاعتماد"
                              >
                                <ArrowUpCircle size={15} className="text-amber-600" />
                                <span className="text-[10px] font-bold text-amber-700 whitespace-nowrap">رُفع للاعتماد</span>
                              </span>
                            ) : inc.status === "sent" ? null : (
                              <button
                                onClick={() => handleEscalateDirect(inc)}
                                disabled={escalatingId === inc.id}
                                aria-label="رفع للإدارة العليا"
                                title="علّم إنه محتاج قرار الإدارة العليا"
                                className="flex items-center justify-center w-9 h-9 rounded-full bg-amber-50 hover:bg-amber-100 disabled:opacity-50"
                              >
                                {escalatingId === inc.id ? <Loader2 size={17} className="text-amber-600 animate-spin" /> : <Flag size={17} className="text-amber-600" />}
                              </button>
                            )
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          {canExportIncident && (<>
                          <button
                            onClick={() => exportIncidentWord(inc)}
                            disabled={exportingWordId === inc.id}
                            aria-label="تصدير Word"
                            className="w-9 h-9 flex items-center justify-center active:scale-90 transition-transform disabled:opacity-50"
                          >
                            {exportingWordId === inc.id ? <Loader2 size={18} className="animate-spin text-gray-500" /> : <WordIcon size={26} />}
                          </button>
                          <button
                            onClick={() => setExportingPdfId(inc.id)}
                            aria-label="تصدير PDF"
                            className="w-9 h-9 flex items-center justify-center active:scale-90 transition-transform"
                          >
                            <PdfIcon size={26} />
                          </button>
                          </>)}
                        </div>
                      </div>
                    }
                  />
                </div>

                {isOpen && (
                  <div className="fixed inset-0 bg-black/50 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setOpenId(null)}>
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="bg-white rounded-t-2xl sm:rounded-2xl w-full sm:max-w-lg max-h-[90vh] overflow-y-auto p-4 flex flex-col gap-3 min-w-0"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-bold text-brand-900">تعديل تفاصيل البلاغ</span>
                      <button onClick={() => setOpenId(null)} className="w-7 h-7 rounded-full bg-red-500 flex items-center justify-center">
                        <span className="text-white text-xs">✕</span>
                      </button>
                    </div>
                    {inc.status === "reviewed" && inc.top_management_note && (
                      <div className="bg-orange-50 border border-orange-200 rounded-xl p-3">
                        <p className="text-xs font-bold text-orange-700 mb-1">🔄 الإدارة العليا رجّعت البلاغ للتعديل</p>
                        <p className="text-xs text-orange-700">{inc.top_management_note}</p>
                      </div>
                    )}

                    {!canDeleteIncident(inc.status) && (
                      <div className="bg-gray-100 border border-gray-200 rounded-xl p-3">
                        <p className="text-xs text-gray-600">
                          🔒 البلاغ ده {inc.status === "sent" ? "اتبعت للعميل بالفعل" : "مع الإدارة العليا حاليًا"} — مقفول للتعديل عشان مايحصلش فرق بين اللي اتبعت فعلاً واللي في النظام.
                        </p>
                      </div>
                    )}
                    <fieldset disabled={!canDeleteIncident(inc.status)} className="contents">
                    <div>
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <span className="w-[7px] h-[7px] bg-brand-900/70 rotate-45 rounded-[2px]" />
                        <span className="w-[7px] h-[7px] bg-brand-sky-dark/70 rotate-45 rounded-[2px]" />
                        <p className="text-sm font-bold text-brand-900">صور الحادث</p>
                      </div>
                      <div className="grid grid-cols-4 gap-2 mb-2">
                        {reviewPhotos.map((p, i) => (
                          <div key={p.url || `pending-${i}`} className="relative w-full aspect-square rounded-lg overflow-hidden border border-gray-200 bg-gray-100">
                            {p.url && <img src={p.url} alt="" className={`w-full h-full object-cover ${p.uploading ? "opacity-50" : ""}`} />}
                            {p.uploading && <div className="absolute inset-0 flex items-center justify-center"><Loader2 size={16} className="animate-spin text-gray-400" /></div>}
                            {!p.uploading && (
                              <button onClick={() => handleRemoveIncidentPhoto(inc.id, p.url)} className="absolute top-0.5 left-0.5 w-[18px] h-[18px] bg-black/60 rounded-full flex items-center justify-center" aria-label="حذف الصورة">
                                <X size={11} className="text-white" />
                              </button>
                            )}
                          </div>
                        ))}
                        {reviewPhotos.length < MAX_INCIDENT_PHOTOS && (
                          <>
                            <label className="relative flex flex-col items-center justify-center gap-1 w-full aspect-square rounded-lg border border-dashed border-gray-300 text-gray-400 cursor-pointer active:scale-95 transition-transform">
                              <input type="file" accept="image/*" capture="environment" className="hidden" disabled={uploadingIncidentPhoto} onChange={(e) => { handleAddIncidentPhotos(inc.id, Array.from(e.target.files ?? [])); e.target.value = ""; }} />
                              <Camera size={16} />
                              <span className="text-[9px] font-medium">تصوير</span>
                            </label>
                            <label className="relative flex flex-col items-center justify-center gap-1 w-full aspect-square rounded-lg border border-dashed border-gray-300 text-gray-400 cursor-pointer active:scale-95 transition-transform">
                              <input type="file" accept="image/*" multiple className="hidden" disabled={uploadingIncidentPhoto} onChange={(e) => { handleAddIncidentPhotos(inc.id, Array.from(e.target.files ?? [])); e.target.value = ""; }} />
                              <ImagePlus size={16} />
                              <span className="text-[9px] font-medium">من المعرض</span>
                            </label>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <ComboField
                        label="نوع الحادث"
                        value={categoryFreeText || categories.find((c) => c.id === categoryId)?.name_ar || ""}
                        onChange={setCategoryFreeText}
                        onSelectOption={(id) => setCategoryId(id ?? "")}
                        options={categories.map((c) => ({ id: c.id, name: c.name_ar }))}
                        placeholder="مثال: حريق، سرقة..."
                      />
                      <ComboField
                        label="مكان الحادث"
                        value={locationFree || deploymentPoints.find((p) => p.id === locationPointId)?.name || ""}
                        onChange={setLocationFree}
                        onSelectOption={(id) => setLocationPointId(id ?? "")}
                        options={deploymentPoints.map((p) => ({ id: p.id, name: p.name }))}
                        placeholder="مثال: البوابة الرئيسية"
                      />
                    </div>

                    <div>
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <span className="w-[7px] h-[7px] bg-brand-900/70 rotate-45 rounded-[2px]" />
                        <span className="w-[7px] h-[7px] bg-brand-sky-dark/70 rotate-45 rounded-[2px]" />
                        <p className="text-sm font-bold text-brand-900">وصف الحادث</p>
                      </div>
                      <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 resize-none" />
                    </div>

                    <div>
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <span className="w-[7px] h-[7px] bg-brand-900/70 rotate-45 rounded-[2px]" />
                        <span className="w-[7px] h-[7px] bg-brand-sky-dark/70 rotate-45 rounded-[2px]" />
                        <p className="text-sm font-bold text-brand-900">الإجراءات العاجلة / الفورية</p>
                        {immediateAction.trim() && !immediateAction.includes("•") && (
                          <button type="button" onClick={() => setImmediateAction((v) => convertToBullets(v))} className="text-[10.5px] font-bold text-gray-500 px-2 py-1 rounded-full bg-gray-100">
                            تحويل لنقط
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowActionSuggestions((v) => !v)}
                          className="mr-auto text-[10.5px] font-bold text-brand-900 px-2.5 py-1 rounded-full"
                          style={{ background: "linear-gradient(to left, rgba(126,198,238,0.35), rgba(206,218,81,0.35))" }}
                        >
                          💡 اقتراحات
                        </button>
                      </div>
                      <textarea rows={2} value={immediateAction} onChange={(e) => setImmediateAction(e.target.value)} className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 resize-none" />
                      {showActionSuggestions && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {IMMEDIATE_ACTION_PHRASES.map((phrase, i) => (
                            <button key={i} type="button" onClick={() => addActionPhrase(phrase)} className="text-[10.5px] rounded-full px-2.5 py-1 text-brand-900 font-medium" style={{ background: "linear-gradient(to left, rgba(126,198,238,0.25), rgba(206,218,81,0.25))" }}>
                              {phrase}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <span className="w-[7px] h-[7px] bg-brand-900/70 rotate-45 rounded-[2px]" />
                        <span className="w-[7px] h-[7px] bg-brand-sky-dark/70 rotate-45 rounded-[2px]" />
                        <p className="text-sm font-bold text-brand-900">التوصيات</p>
                        {recommendations.trim() && !recommendations.includes("•") && (
                          <button type="button" onClick={() => setRecommendations((v) => convertToBullets(v))} className="text-[10.5px] font-bold text-gray-500 px-2 py-1 rounded-full bg-gray-100">
                            تحويل لنقط
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowRecommendationSuggestions((v) => !v)}
                          className="mr-auto text-[10.5px] font-bold text-brand-900 px-2.5 py-1 rounded-full"
                          style={{ background: "linear-gradient(to left, rgba(126,198,238,0.35), rgba(206,218,81,0.35))" }}
                        >
                          💡 اقتراحات
                        </button>
                      </div>
                      <textarea rows={2} value={recommendations} onChange={(e) => setRecommendations(e.target.value)} className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 resize-none" />
                      {showRecommendationSuggestions && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {RECOMMENDATION_PHRASES.map((phrase, i) => (
                            <button key={i} type="button" onClick={() => addRecommendationPhrase(phrase)} className="text-[10.5px] rounded-full px-2.5 py-1 text-brand-900 font-medium" style={{ background: "linear-gradient(to left, rgba(126,198,238,0.25), rgba(206,218,81,0.25))" }}>
                              {phrase}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <span className="w-[7px] h-[7px] bg-brand-900/70 rotate-45 rounded-[2px]" />
                        <span className="w-[7px] h-[7px] bg-brand-sky-dark/70 rotate-45 rounded-[2px]" />
                        <p className="text-sm font-bold text-brand-900">الجهة المعنية بالحادث</p>
                      </div>
                      <input value={concernedParty} onChange={(e) => setConcernedParty(e.target.value)} placeholder="مثال: مقاول التشطيبات" className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2" />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <span className="w-[7px] h-[7px] bg-brand-900/70 rotate-45 rounded-[2px]" />
                          <span className="w-[7px] h-[7px] bg-brand-sky-dark/70 rotate-45 rounded-[2px]" />
                          <p className="text-[13px] font-bold text-brand-900">اسم المبلغ</p>
                        </div>
                        {selfFiledReport ? (
                          <input value={reportedByDisplayName} onChange={(e) => setReportedByDisplayName(e.target.value)} placeholder="اسم المشرف اللي أبلغ" className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2" />
                        ) : (
                          <div className="w-full text-sm bg-gray-50 border border-gray-100 rounded-xl px-3 py-2 text-gray-600">{reportedByDisplayName || "—"}</div>
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <span className="w-[7px] h-[7px] bg-brand-900/70 rotate-45 rounded-[2px]" />
                          <span className="w-[7px] h-[7px] bg-brand-sky-dark/70 rotate-45 rounded-[2px]" />
                          <p className="text-[13px] font-bold text-brand-900">وظيفة المبلغ</p>
                        </div>
                        <input value={reportedByDisplayTitle} onChange={(e) => setReportedByDisplayTitle(e.target.value)} placeholder="مثال: مشرف الوردية" className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2" />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mt-3">
                      <div>
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <span className="w-[7px] h-[7px] bg-brand-900/70 rotate-45 rounded-[2px]" />
                          <span className="w-[7px] h-[7px] bg-brand-sky-dark/70 rotate-45 rounded-[2px]" />
                          <p className="text-[13px] font-bold text-brand-900">مدير المشروع</p>
                        </div>
                        <input value={projectManagerName} onChange={(e) => setProjectManagerName(e.target.value)} placeholder="لو موجود" className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <span className="w-[7px] h-[7px] bg-brand-900/70 rotate-45 rounded-[2px]" />
                          <span className="w-[7px] h-[7px] bg-brand-sky-dark/70 rotate-45 rounded-[2px]" />
                          <p className="text-[13px] font-bold text-brand-900">معدّ التقرير</p>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <input value={preparerName} onChange={(e) => setPreparerName(e.target.value)} placeholder="الاسم" className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2" />
                          <input value={preparerTitle} onChange={(e) => setPreparerTitle(e.target.value)} placeholder="المسمى الوظيفي" className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2" />
                        </div>
                      </div>
                    </div>

                    {error && <p className="text-xs text-red-600">{error}</p>}
                    </fieldset>

                    {canDeleteIncident(inc.status) && (
                      <button
                        onClick={async () => { setSaving(true); await saveReviewFields(inc); setSaving(false); setOpenId(null); }}
                        disabled={saving}
                        className="w-full bg-brand-900 text-white text-sm font-bold py-2.5 rounded-xl disabled:opacity-50"
                      >
                        {saving ? "جارٍ الحفظ..." : "حفظ التعديلات"}
                      </button>
                    )}

                  </div>
                  </div>
                )}
              </div>
            );
          })
        )}
        </div>
      )}

      {error && !adding && (
        <div className="fixed bottom-24 inset-x-4 z-[105] bg-red-600 text-white text-sm font-medium rounded-2xl px-4 py-3 shadow-lg flex items-start gap-2">
          <span className="flex-1">{error}</span>
          <button onClick={() => setError("")} className="shrink-0 text-white/80 hover:text-white">✕</button>
        </div>
      )}

      {!adding && (
        <button
          onClick={() => setAdding(true)}
          className="fixed bottom-[46px] left-6 flex items-center gap-2 pr-4.5 pl-3.5 py-2.5 rounded-full shadow-lg active:scale-95 transition-transform"
          style={{ background: "linear-gradient(to left, #7EC6EE, #CEDA51)", border: "1px solid #13182B" }}
        >
          <Plus size={20} className="text-brand-900" />
          <span className="text-[13px] font-bold text-brand-900">الإبلاغ عن حادث</span>
        </button>
      )}

      {showSendModal && openInc && (
        <IncidentSendModal
          data={buildReportData(openInc)}
          toEmail={clientContacts.find((c) => c.id === clientContactId)?.email ?? ""}
          ccEmails={ccEmails}
          onClose={() => setShowSendModal(false)}
          onSent={() => { setShowSendModal(false); setOpenId(null); handleSent(openInc); }}
        />
      )}

      {previewIncident && (
        <IncidentSendModal
          data={buildReportDataFromIncident(previewIncident)}
          toEmail={previewToEmail}
          ccEmails={previewIncident.cc_emails ?? []}
          onClose={() => setPreviewIncident(null)}
          onSent={() => { const inc = previewIncident; setPreviewIncident(null); handleSent(inc); }}
        />
      )}

      {confirmDeleteId && (
        <div className="fixed inset-0 bg-black/50 z-[110] flex items-center justify-center p-4">
          <div dir="rtl" className="bg-white w-full max-w-sm rounded-2xl p-4">
            <p className="text-sm text-red-700 mb-3 font-medium">متأكدة إنك عايزة تمسحي البلاغ ده؟ الحذف نهائي ومفيش رجوع.</p>
            <div className="flex gap-2">
              <button onClick={() => handleDelete(confirmDeleteId)} disabled={deleting} className="flex-1 bg-red-600 text-white text-sm font-bold py-2.5 rounded-xl disabled:opacity-50">
                {deleting ? "..." : "ايوه، امسح نهائيًا"}
              </button>
              <button onClick={() => setConfirmDeleteId(null)} className="flex-1 border border-gray-200 text-gray-600 text-sm font-bold py-2.5 rounded-xl">
                رجوع
              </button>
            </div>
          </div>
        </div>
      )}

      {exportingPdfId && typeof document !== "undefined" && createPortal(
        <>
          <style>{`
            @media print {
              body > *:not(#incident-quick-pdf-portal) { display: none !important; }
              #incident-quick-pdf-portal {
                display: block !important;
                position: static !important;
              }
              #incident-quick-pdf-portal, #incident-quick-pdf-portal * {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                color-adjust: exact !important;
              }
            }
            @media screen {
              #incident-quick-pdf-portal { display: none; }
            }
          `}</style>
          <div id="incident-quick-pdf-portal">
            <IncidentReportVisual data={buildReportDataFromIncident(incidents.find((i) => i.id === exportingPdfId)!)} />
          </div>
        </>,
        document.body
      )}
    </div>
  );
}
