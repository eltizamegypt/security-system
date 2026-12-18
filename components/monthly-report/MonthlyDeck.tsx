"use client";

import dynamic from "next/dynamic";
import { useEffect,useLayoutEffect,useMemo,useRef,useState } from "react";
import { useImpersonationOffset } from "@/lib/utils/useImpersonationOffset";
import { logoClass } from "@/lib/utils/logos";
import {
X,Plus,ChevronRight,ChevronLeft,Send,Loader2,RefreshCw,
ImagePlus,Maximize2,Film,CheckCircle2,AlertCircle,ListOrdered,Smartphone,Images,Pencil,Undo2,Search,GripVertical
} from "lucide-react";
import type { createClient } from "@/lib/supabase/client";
import { uploadEventPhoto } from "@/lib/utils/dailyEvents";
import {
saveBlockValue,addBlock,saveSiteCoverPhoto,saveSiteClosingPhoto,saveSiteLogo,saveSiteCoverLogo,saveSiteCoverLogoScale,saveSiteLogoSource,fetchReportLogos,buildReportSlides,getMergeDef,setReportPhoto,setSlideTitleForMonth,
parsePhotoUrl,stripPhotoPosition,
type MonthlyReportSourceData,type ResolvedBlock,type ReportSlide
} from "@/lib/utils/monthlyReportData";
import { PARA,isPara,paraText } from "@/lib/utils/slideItems";
import PhotoPositionEditor from "@/components/monthly-report/PhotoPositionEditor";
import { CoverSlide,DividerSlide,ThankYouSlide,ContentSlide,SlideStage } from "@/components/monthly-report/MonthlyReportSlidePreview";
import SlideManagerSheet from "@/components/monthly-report/SlideManagerSheet";
import EventPhotoPicker from "@/components/monthly-report/EventPhotoPicker";

const LogoTool = dynamic(() => import("@/components/foundation/LogoTool"), { ssr: false });

type Supabase = ReturnType<typeof createClient>;
type PhotoTarget = { kind: "section"; key: string } | { kind: "cover" } | { kind: "closing" };

const MONTHLY = new Set<string>(["site_problems", "security_threats", "recommendations"]);
const QUESTIONS: Record<string, string> = {
  site_problems: "ما أبرز المشاكل والشكاوى خلال هذا الشهر؟",
  security_threats: "ما التحديات والتهديدات الأمنية التي ظهرت هذا الشهر؟",
  recommendations: "ما التوصيات الأمنية المقترحة للشهر القادم؟",
};
const MAX_PHOTOS = 4;
const slideKeysOf = (key: string) => getMergeDef(key)?.keys ?? [key];
const photosOnSlide = (all: Record<string, { photos: string[] }[]>, key: string) =>
  slideKeysOf(key).reduce((n, k) => n + (all[k] ?? []).reduce((m, b) => m + b.photos.length, 0), 0);
const PHOTOS_ON_AUTO = new Set(["manpower"]);

type LBlock = {
  base: ResolvedBlock;
  id: string;
  type: ResolvedBlock["blockType"];
  isMonthly: boolean;
  items: string[];
  photos: string[];
  autoNote: string;
};

const isList = (t: LBlock["type"]) => t === "text" || t === "bullets";
const isAuto = (t: LBlock["type"]) => t === "auto_category" || t === "manpower";
const nonEmpty = (l: string[]) => l.filter((x) => x.trim());

function toLocal(b: ResolvedBlock): LBlock {
  const v = b.value;
  let autoNote = "";
  if (b.blockType === "manpower") autoNote = "من الهيكل التعاقدي للموقع";
  else if (b.blockType === "auto_category") {
    const n = v.kind === "table" ? (v.isCounter ? 0 : v.rows.length) : v.kind === "bullets" ? v.items.length : v.kind === "topics" ? v.topics.length : 0;
    const fromTraining = b.categoryCode === "training_sessions" || b.categoryCode === "hse_training" || b.categoryCode === "hse_topic";
    autoNote = fromTraining
      ? `من موديول التدريب${n ? ` · ${n} ${v.kind === "topics" ? (n === 1 ? "موضوع" : "مواضيع") : "جلسة"}` : ""}`
      : `من الأحداث اليومية${n ? ` · ${n} سجل` : ""}`;
  }
  return {
    base: b, id: b.id, type: b.blockType, isMonthly: b.isMonthly,
    items: v.kind === "bullets" ? v.items : v.kind === "text" ? (v.text ? v.text.split("\n") : []) : [],
    photos: v.kind === "text" || v.kind === "bullets" || v.kind === "photos" ? v.photos : [],
    autoNote,
  };
}

function toResolved(l: LBlock): ResolvedBlock {
  const b = l.base;
  if (l.type === "text") return { ...b, value: { kind: "text", text: nonEmpty(l.items).join("\n"), photos: l.photos } };
  if (l.type === "bullets") return { ...b, value: { kind: "bullets", items: nonEmpty(l.items), photos: l.photos } };
  if (l.type === "photos") return { ...b, value: { kind: "photos", photos: l.photos } };
  return b;
}

function AutoArea({ value, onChange, placeholder, disabled, autoFocus, onEnter }: {
  value: string; onChange: (v: string) => void; placeholder?: string; disabled?: boolean; autoFocus?: boolean; onEnter?: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  useEffect(() => { if (autoFocus) ref.current?.focus(); }, [autoFocus]);
  return (
    <textarea
      ref={ref} rows={1} value={value} disabled={disabled} placeholder={placeholder}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, " "))}
      onKeyDown={onEnter ? (e) => { if (e.key === "Enter") { e.preventDefault(); onEnter(); } } : undefined}
      className="w-full resize-none overflow-hidden outline-none bg-transparent text-[14px] leading-relaxed text-gray-800 placeholder:text-gray-300"
    />
  );
}

type Scene = { kind: ReportSlide["kind"]; title: string; slides: ReportSlide[]; keys: string[]; pageNo?: string; inside?: number };

function SlideView({ slide, source }: { slide: ReportSlide; source: MonthlyReportSourceData }) {
  return (
    <div style={{ fontFamily: "Calibri, Carlito, 'Segoe UI', sans-serif", width: "100%", height: "100%" }}>
      {slide.kind === "cover" && <CoverSlide slide={slide} source={source} />}
      {slide.kind === "divider" && <DividerSlide slide={slide} source={source} />}
      {slide.kind === "thankyou" && <ThankYouSlide source={source} />}
      {slide.kind === "content" && <ContentSlide slide={slide} source={source} />}
    </div>
  );
}

export default function MonthlyDeck({
  source, supabase, reportId, locked, onClose, onSaved, onCatalogChanged, onSend, allowSlideManage = true,
}: {
  source: MonthlyReportSourceData;
  supabase: Supabase;
  reportId: string | null;
  locked: boolean;
  allowSlideManage?: boolean;
  onClose: () => void;
  onSaved: () => void;
  onCatalogChanged: () => Promise<void> | void;
  onSend: () => void;
}) {
  const [blocks, setBlocks] = useState<Record<string, LBlock[]>>(() =>
    Object.fromEntries(Object.entries(source.blocksBySection).map(([k, list]) => [k, list.map(toLocal)]))
  );
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;

  const [coverUrl, setCoverUrl] = useState(source.siteCoverPhotoUrl);
  const [closingUrl, setClosingUrl] = useState(source.siteClosingPhotoUrl);
  const [logos, setLogos] = useState(source.logos);
  const [step, setStep] = useState(0);
  const [toast, setToast] = useState<{ text: string; undo?: () => void; error?: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (t: { text: string; undo?: () => void; error?: boolean }) => {
    setToast(t);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), t.undo ? 9000 : 6000);
  };
  const [insertAt, setInsertAt] = useState<string | null>(null);
  const [dragItem, setDragItem] = useState<{ blockId: string; i: number } | null>(null);
  const [listFilter, setListFilter] = useState<"all" | "empty">("all");
  const [listSearch, setListSearch] = useState("");
  const [detailFor, setDetailFor] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [coverTab, setCoverTab] = useState<"photo" | "cover" | "slide">("photo");
  const [pv, setPv] = useState(0);
  const [enlarged, setEnlarged] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [aiError, setAiError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadingCover, setUploadingCover] = useState<"cover" | "closing" | "logo" | null>(null);
  const [focusItem, setFocusItem] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);
  const [achievementText, setAchievementText] = useState<Record<string, string>>({});
  const [photoSheet, setPhotoSheet] = useState<PhotoTarget | null>(null);
  const [gallery, setGallery] = useState<PhotoTarget | null>(null);
  const [positioning, setPositioning] = useState<{ key: string; blockId: string; url: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileTarget = useRef<PhotoTarget | null>(null);

  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pending = useRef<Set<string>>(new Set());
  const creating = useRef<Record<string, Promise<LBlock | null>>>({});
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  useEffect(() => () => { Object.values(timers.current).forEach(clearTimeout); }, []);

  const liveSource = useMemo<MonthlyReportSourceData>(() => ({
    ...source,
    siteCoverPhotoUrl: coverUrl,
    siteClosingPhotoUrl: closingUrl,
    logos,
    blocksBySection: Object.fromEntries(Object.entries(blocks).map(([k, list]) => [k, list.map(toResolved)])),
  }), [source, blocks, coverUrl, closingUrl, logos]);

  const scenes = useMemo<Scene[]>(() => {
    const out: Scene[] = [];
    for (const s of buildReportSlides(liveSource)) {
      if (s.kind === "content") {
        const prev = out[out.length - 1];
        if (prev && prev.kind === "content" && prev.keys[0] === s.sectionKey && s.title.endsWith("(تابع)")) { prev.slides.push(s); continue; }
        const md = s.sectionKey ? getMergeDef(s.sectionKey) : undefined;
        const keys = md ? md.keys.filter((k) => source.catalog.some((c) => c.sectionKey === k)) : [s.sectionKey!];
        out.push({ kind: "content", title: s.title, slides: [s], keys, pageNo: s.pageNo });
      } else out.push({ kind: s.kind, title: s.title, slides: [s], keys: [], pageNo: s.pageNo });
    }
    out.forEach((sc, i) => {
      if (sc.kind !== "divider") return;
      let n = 0;
      for (let j = i + 1; j < out.length && out[j].kind === "content"; j++) n++;
      sc.inside = n;
    });
    return out;
  }, [liveSource, source.catalog]);

  const desk = false;
  const impH = useImpersonationOffset();
  const [thumbScenes, setThumbScenes] = useState<Scene[]>([]);
  const [thumbSource, setThumbSource] = useState<MonthlyReportSourceData>(source);
  useEffect(() => {
    if (!desk) return;
    const t = setTimeout(() => { setThumbScenes(scenes); setThumbSource(liveSource); }, thumbScenes.length === 0 ? 0 : 1500);
    return () => clearTimeout(t);
  }, [desk, scenes, liveSource]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (status === "error") showToast({ text: "تعذّر حفظ آخر تعديل. تحقق من الاتصال ثم أعد المحاولة، وإن تكرر ذلك أبلغ المطوّر.", error: true });
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = scenes.length;
  const idx = Math.min(step, total - 1);
  const scene = scenes[idx];

  useEffect(() => {
    if (!desk || locked || !scene || scene.kind !== "content") return;
    for (const key of scene.keys) {
      const list = blocksRef.current[key] ?? [];
      const texts = list.filter((b) => b.type === "text" && nonEmpty(b.items).length > 0);
      const target = list.find((b) => b.type === "bullets");
      if (texts.length === 0 || !target) continue;
      const paras = texts.flatMap((t) => nonEmpty(t.items).map((x) => PARA + x.trim()));
      texts.forEach((t) => patch(key, t.id, (x) => ({ ...x, items: [] })));
      patch(key, target.id, (x) => ({ ...x, items: [...paras, ...x.items] }));
    }
  }, [idx, desk, locked]); // eslint-disable-line react-hooks/exhaustive-deps
  const monthLabel = `${String(source.month).padStart(2, "0")}/${source.year}`;
  const titleOf = (k: string) => source.catalog.find((c) => c.sectionKey === k)?.titleAr ?? "";

  const hasContent = (k: string) => (blocks[k] ?? []).some((b) => (isList(b.type) && nonEmpty(b.items).length > 0) || b.photos.length > 0);
  const isAutoSection = (k: string) => { const l = blocks[k] ?? []; return l.length > 0 && l.every((b) => isAuto(b.type) || b.type === "photos"); };
  const emptyScenes = scenes
    .map((sc, i) => ({ sc, i }))
    .filter(({ sc }) => sc.kind === "content" && sc.keys.some((k) => !isAutoSection(k)) && !sc.keys.some(hasContent));

  function findBlock(id: string): LBlock | null {
    for (const list of Object.values(blocksRef.current)) {
      const b = list.find((x) => x.id === id);
      if (b) return b;
    }
    return null;
  }

  async function flush(id: string): Promise<boolean> {
    clearTimeout(timers.current[id]);
    delete timers.current[id];
    pending.current.delete(id);
    const b = findBlock(id);
    if (!b || locked) return true;
    let content: Record<string, unknown>;
    if (b.type === "text") content = { text: nonEmpty(b.items).join("\n"), photos: b.photos };
    else if (b.type === "bullets") content = { items: nonEmpty(b.items), photos: b.photos };
    else if (b.type === "photos") content = { photos: b.photos };
    else return true;
    return saveBlockValue(supabase, b.id, b.isMonthly, reportId, content);
  }

  async function flushAll(): Promise<boolean> {
    const ids = Array.from(pending.current);
    if (ids.length === 0) return true;
    setStatus("saving");
    const ok = (await Promise.all(ids.map(flush))).every(Boolean);
    setStatus(ok ? "saved" : "error");
    return ok;
  }

  function queueSave(id: string) {
    if (locked) return;
    pending.current.add(id);
    setStatus("saving");
    clearTimeout(timers.current[id]);
    timers.current[id] = setTimeout(async () => {
      const ok = await flush(id);
      setStatus(pending.current.size > 0 ? "saving" : ok ? "saved" : "error");
    }, 700);
  }

  function queueAchievementSave(key: string, entryId: string, text: string) {
    if (locked) return;
    setAchievementText((prev) => ({ ...prev, [entryId]: text }));
    setBlocks((prev) => ({
      ...prev,
      [key]: (prev[key] ?? []).map((b) => {
        if (b.base.value.kind !== "table" || !b.base.value.rowIds) return b;
        const idx = b.base.value.rowIds.indexOf(entryId);
        if (idx === -1) return b;
        const rows = b.base.value.rows.map((row, i) => (i === idx ? [text, ...row.slice(1)] : row));
        return { ...b, base: { ...b.base, value: { ...b.base.value, rows } } };
      }),
    }));
    const timerKey = `ach:${entryId}`;
    setStatus("saving");
    clearTimeout(timers.current[timerKey]);
    timers.current[timerKey] = setTimeout(async () => {
      const { error } = await supabase
        .from("daily_report_entries")
        .update({ monthly_report_description_override: text.trim() || null })
        .eq("id", entryId);
      setStatus(error ? "error" : "saved");
    }, 700);
  }

  function patch(key: string, id: string, fn: (b: LBlock) => LBlock) {
    setBlocks((prev) => ({ ...prev, [key]: (prev[key] ?? []).map((b) => (b.id === id ? fn(b) : b)) }));
    queueSave(id);
  }

  function ensureBlock(key: string, type: "bullets" | "photos"): Promise<LBlock | null> {
    const existing = (blocksRef.current[key] ?? []).find((b) => (type === "bullets" ? b.type === "bullets" : b.type === "photos"));
    if (existing) return Promise.resolve(existing);
    const ck = `${key}:${type}`;
    if (!creating.current[ck]) {
      creating.current[ck] = (async () => {
        const monthly = MONTHLY.has(key);
        const id = await addBlock(supabase, source.siteId, key, type, monthly, 1000 + (blocksRef.current[key] ?? []).length);
        delete creating.current[ck];
        if (!id) { setStatus("error"); return null; }
        const base: ResolvedBlock = {
          id, siteId: source.siteId, blockType: type, isMonthly: monthly, categoryCode: null, displayOrder: 1000,
          value: type === "bullets" ? { kind: "bullets", items: [], photos: [] } : { kind: "photos", photos: [] },
        };
        const nb = toLocal(base);
        blocksRef.current = { ...blocksRef.current, [key]: [...(blocksRef.current[key] ?? []), nb] };
        setBlocks(blocksRef.current);
        return nb;
      })();
    }
    return creating.current[ck];
  }

  const primaryList = (key: string): LBlock | undefined => {
    const lists = (blocksRef.current[key] ?? blocks[key] ?? []).filter((b) => b.type === "bullets");
    const pool = MONTHLY.has(key) && lists.some((b) => b.isMonthly) ? lists.filter((b) => b.isMonthly) : lists;
    return pool[pool.length - 1];
  };

  async function addPoint(key: string) {
    const b = primaryList(key) ?? (await ensureBlock(key, "bullets"));
    if (!b) return;
    const at = (findBlock(b.id)?.items.length ?? 0);
    const last = findBlock(b.id)?.items.at(-1);
    if (last !== undefined && !last.trim()) { setFocusItem(`${b.id}:${at - 1}`); return; }
    patch(key, b.id, (x) => ({ ...x, items: [...x.items, ""] }));
    setFocusItem(`${b.id}:${at}`);
  }

  async function addText(key: string) {
    const b = primaryList(key) ?? (await ensureBlock(key, "bullets"));
    if (!b) return;
    const at = findBlock(b.id)?.items.length ?? 0;
    patch(key, b.id, (x) => ({ ...x, items: [...x.items, PARA] }));
    setFocusItem(`${b.id}:${at}`);
  }
  function insertAfter(key: string, blockId: string, i: number, kind: "point" | "text") {
    patch(key, blockId, (x) => ({ ...x, items: [...x.items.slice(0, i + 1), kind === "text" ? PARA : "", ...x.items.slice(i + 1)] }));
    setFocusItem(`${blockId}:${i + 1}`);
    setInsertAt(null);
  }

  async function uploadSectionPhotos(key: string, files: File[]) {
    if (files.length === 0) return;
    const used = photosOnSlide(blocksRef.current, key);
    setUploading(key);
    const target = await ensureBlock(key, "photos");
    const urls = await Promise.all(files.slice(0, Math.max(0, MAX_PHOTOS - used)).map((f) => uploadEventPhoto(supabase, f)));
    const ok = urls.filter((u): u is string => !!u);
    setUploading(null);
    if (!target || ok.length === 0) { setStatus("error"); return; }
    patch(key, target.id, (x) => ({ ...x, photos: [...x.photos, ...ok] }));
  }

  async function addSectionPhotoUrls(key: string, urls: string[]) {
    const used = photosOnSlide(blocksRef.current, key);
    const room = urls.slice(0, Math.max(0, MAX_PHOTOS - used));
    if (room.length === 0) return;
    const target = await ensureBlock(key, "photos");
    if (!target) { setStatus("error"); return; }
    patch(key, target.id, (x) => ({ ...x, photos: [...x.photos, ...room.filter((u) => !x.photos.includes(u))] }));
  }

  async function setEdgePhoto(which: "cover" | "closing", url: string) {
    const ok = reportId ? !!(await setReportPhoto(supabase, reportId, which, url)) : await (which === "cover" ? saveSiteCoverPhoto : saveSiteClosingPhoto)(supabase, source.siteId, url);
    if (ok) (which === "cover" ? setCoverUrl : setClosingUrl)(url);
    else setStatus("error");
  }

  async function removeEdgePhoto(which: "cover" | "closing") {
    const prevUrl = which === "cover" ? coverUrl : closingUrl;
    const ok = reportId ? !!(await setReportPhoto(supabase, reportId, which, null)) : await (which === "cover" ? saveSiteCoverPhoto : saveSiteClosingPhoto)(supabase, source.siteId, null);
    if (ok) {
      (which === "cover" ? setCoverUrl : setClosingUrl)(null);
      if (prevUrl) showToast({ text: "أُزيلت الصورة من هذا الشهر.", undo: () => { void setEdgePhoto(which, prevUrl); setToast(null); } });
    } else setStatus("error");
  }

  async function uploadEdgeFile(which: "cover" | "closing", file: File) {
    setUploadingCover(which);
    const url = await uploadEventPhoto(supabase, file);
    if (url) await setEdgePhoto(which, url);
    else setStatus("error");
    setUploadingCover(null);
  }

  function chooseDevice(target: PhotoTarget) {
    fileTarget.current = target;
    setPhotoSheet(null);
    const input = fileInputRef.current;
    if (!input) return;
    input.multiple = target.kind === "section";
    input.click();
  }

  async function onDeviceFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const t = fileTarget.current;
    if (!t || files.length === 0) return;
    if (t.kind === "section") await uploadSectionPhotos(t.key, files);
    else await uploadEdgeFile(t.kind, files[0]);
  }

  async function onGalleryPicked(urls: string[]) {
    const t = gallery;
    setGallery(null);
    if (!t || urls.length === 0) return;
    if (t.kind === "section") await addSectionPhotoUrls(t.key, urls);
    else await setEdgePhoto(t.kind, urls[0]);
  }

  async function applyLogo(action: () => Promise<boolean>) {
    setUploadingCover("logo");
    const ok = await action();
    if (ok) setLogos(await fetchReportLogos(supabase, source.siteId));
    else setStatus("error");
    setUploadingCover(null);
  }

  const savedCoverScale = useRef(source.logos.coverScale || 1);
  async function commitCoverScale() {
    const v = logos.coverScale || 1;
    if (v === savedCoverScale.current) return;
    savedCoverScale.current = v;
    const ok = await saveSiteCoverLogoScale(supabase, source.siteId, v);
    if (!ok) setStatus("error");
  }

  function logoCard(target: "cover" | "slide") {
    if (locked) return null;
    const isCover = target === "cover";
    const fromClient = isCover ? logos.coverFromClient : logos.slideFromClient;
    const own = isCover ? logos.coverOwn : logos.slideOwn;
    const client = logos.clientRef;
    const setClient = (v: boolean) => applyLogo(() => (isCover ? saveSiteCoverLogo(supabase, source.siteId, { fromClient: v }) : saveSiteLogoSource(supabase, source.siteId, v)));
    const seg = (active: boolean) => `flex-1 rounded-xl px-3 py-2 text-[12px] font-medium transition-colors ${active ? "bg-brand-900 text-white" : "bg-gray-100 text-gray-600"}`;
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-3">
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-medium text-gray-800">{isCover ? "شعار الغلاف" : "شعار الشرايح"}</p>
          {uploadingCover === "logo" && <Loader2 size={15} className="animate-spin text-gray-400" />}
        </div>
        <p className="text-[11px] text-gray-400 mt-0.5 mb-2.5">
          {isCover ? "يظهر على غلاف التقرير فقط." : "يظهر أعلى كل شريحة بجوار شعار التزام، وفي الإدارة العليا وباقي تقارير الموقع."}
        </p>
        <div className="flex gap-2 mb-2.5">
          <button disabled={!client} onClick={() => !fromClient && setClient(true)} className={`${seg(fromClient)} disabled:opacity-40`}>
            شعار العميل{logos.clientName ? ` · ${logos.clientName}` : ""}
          </button>
          <button onClick={() => fromClient && setClient(false)} className={seg(!fromClient)}>{isCover ? "شعار آخر" : "شعار الموقع"}</button>
        </div>
        {fromClient ? (
          <div className="rounded-xl bg-brand-900 h-16 flex items-center justify-center">
            {client && <img src={client.url} alt="" className={`h-10 max-w-[70%] object-contain ${logoClass(client.white, "dark")}`} />}
          </div>
        ) : (
          <LogoTool
            supabase={supabase}
            value={own?.url ?? null}
            white={own?.white ?? false}
            onChange={(url, white) => applyLogo(() => (isCover ? saveSiteCoverLogo(supabase, source.siteId, { url, white }) : saveSiteLogo(supabase, source.siteId, url, white)))}
            onError={() => setStatus("error")}
          />
        )}
        {isCover && (logos.cover) && (
          <div className="mt-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[12px] font-medium text-gray-700">حجم الشعار على الغلاف</span>
              <span className="text-[11px] text-gray-400 tabular-nums" dir="ltr">{Math.round((logos.coverScale || 1) * 100)}%</span>
            </div>
            <input
              type="range" min={50} max={250} step={5} dir="ltr"
              value={Math.round((logos.coverScale || 1) * 100)}
              onChange={(e) => setLogos((l) => ({ ...l, coverScale: Number(e.target.value) / 100 }))}
              onPointerUp={commitCoverScale} onKeyUp={commitCoverScale} onBlur={commitCoverScale}
              className="w-full accent-brand-900"
              aria-label="حجم الشعار على الغلاف"
            />
          </div>
        )}
      </div>
    );
  }

  function edgePhotoPicker(which: "cover" | "closing") {
    const url = which === "cover" ? coverUrl : closingUrl ?? coverUrl;
    const own = which === "cover" ? !!coverUrl : !!closingUrl;
    if (locked) return null;
    return (
      <div className="relative">
      <button onClick={() => setPhotoSheet({ kind: which })} className="w-full text-right flex items-center gap-3 rounded-2xl border border-gray-200 bg-white px-3.5 py-3 active:scale-[0.99] transition-transform">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="w-12 h-12 rounded-lg object-cover" />
        ) : (
          <div className="w-12 h-12 rounded-lg bg-gray-100 flex items-center justify-center"><ImagePlus size={18} className="text-gray-400" /></div>
        )}
        <div className="flex-1">
          <p className="text-[13px] font-medium text-gray-800">{own ? "تغيير الصورة" : "اختيار صورة"}</p>
          <p className="text-[11px] text-gray-400">
            {which === "cover" ? "صورة غلاف التقرير" : closingUrl ? "صورة شريحة الختام" : "حاليًا نفس صورة الغلاف — اختر صورة أخرى للختام"}
          </p>
        </div>
        {uploadingCover === which && <Loader2 size={15} className="animate-spin text-gray-400" />}
      </button>
      {own && uploadingCover !== which && (
        <button
          onClick={() => removeEdgePhoto(which)}
          aria-label={which === "cover" ? "إزالة صورة الغلاف" : "إزالة صورة الختام"}
          className="absolute top-1/2 -translate-y-1/2 left-3 w-8 h-8 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 flex items-center justify-center"
        >
          <X size={14} className="text-white" strokeWidth={2.5} />
        </button>
      )}
      </div>
    );
  }

  async function goTo(next: number) {
    if (next < 0 || next >= total || next === idx) return;
    if (!(await flushAll())) return;
    setPv(0);
    setStep(next);
  }
  async function closeAndSave() { await flushAll(); onSaved(); onClose(); }

  function onTouchEnd(e: React.TouchEvent) {
    if (touchX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) < 90) return;
    goTo(dx > 0 ? idx + 1 : idx - 1);
  }

  function renderSection(key: string, showTitle: boolean) {
    const list = blocks[key] ?? [];
    const lists = list.filter((b) => b.type === "bullets");
    const textBlocks = list.filter((b) => b.type === "text");
    const autos = list.filter((b) => isAuto(b.type));
    const photos = list.filter((b) => !isAuto(b.type)).flatMap((b) => b.photos.map((url) => ({ url, id: b.id })));
    const eventPhotos = autos.flatMap((a) => a.photos);
    const auto = isAutoSection(key);
    const monthly = MONTHLY.has(key);

    return (
      <div key={key} className="flex flex-col gap-3">
        {showTitle && <h3 className="text-[14px] font-bold text-brand-900 pt-1">{titleOf(key)}</h3>}
        {monthly && <p className="text-[13px] text-gray-500 -mt-1">{QUESTIONS[key]}</p>}

        {autos.map((a) => (
          <div key={a.id} className="flex items-center gap-2.5 rounded-2xl bg-brand-sky-soft px-3.5 py-3">
            <RefreshCw size={15} className="text-brand-sky-dark shrink-0" />
            <div>
              <p className="text-[12px] font-medium text-brand-900">تتجهّز هذه الشريحة تلقائيًا</p>
              <p className="text-[11px] text-gray-500">{a.autoNote} — لا تحتاج منك شيئًا</p>
            </div>
          </div>
        ))}

        {key === "achievements" && autos.map((a) => {
          const v = a.base.value;
          if (v.kind !== "table" || !v.rowIds || v.rowIds.length === 0) return null;
          return (
            <div key={`${a.id}-edit`} className="flex flex-col gap-2">
              <p className="text-[11px] text-gray-400">تقدر تعدّل صياغة أي بند هنا — التعديل يظهر في التقرير بس</p>
              {v.rowIds.map((entryId, i) => {
                const original = String(v.rows[i]?.[0] ?? "");
                const text = achievementText[entryId] ?? original;
                return (
                  <div key={entryId} className="rounded-2xl bg-gray-50 border border-gray-100 px-3.5 py-3">
                    <textarea
                      value={text}
                      disabled={locked}
                      onChange={(e) => queueAchievementSave(key, entryId, e.target.value)}
                      rows={2}
                      className="w-full resize-none outline-none bg-transparent text-[13px] leading-relaxed text-gray-800"
                    />
                  </div>
                );
              })}
            </div>
          );
        })}

        {eventPhotos.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <p className="text-[11px] text-gray-400">صور مسجّلة في الأحداث اليومية</p>
            <div className="grid grid-cols-4 gap-2">
              {eventPhotos.slice(0, 8).map((url, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={`${url}:${i}`} src={url} alt="" className="aspect-square w-full rounded-xl object-cover border border-gray-200" />
              ))}
            </div>
          </div>
        )}

        {textBlocks.filter((b) => nonEmpty(b.items).length > 0).map((b) => (
          <div key={b.id} className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-gray-400">النص التمهيدي للشريحة (يظهر فوق النقاط)</p>
              {!locked && <button onClick={() => { const before = b.items; patch(key, b.id, (x) => ({ ...x, items: [] })); showToast({ text: "حُذف النص التمهيدي.", undo: () => { patch(key, b.id, (x) => ({ ...x, items: before })); setToast(null); } }); }} aria-label="حذف النص" className="text-gray-300 hover:text-red-500 p-1"><X size={14} /></button>}
            </div>
            <textarea
              value={b.items.join("\n")}
              disabled={locked}
              rows={2}
              onChange={(e) => patch(key, b.id, (x) => ({ ...x, items: e.target.value.split("\n") }))}
              className="w-full resize-y rounded-xl bg-white border border-gray-200 px-3 py-2 text-[14px] leading-relaxed text-gray-800 outline-none focus:border-brand-sky"
            />
          </div>
        ))}

        {!auto && (
          <div className="flex flex-col gap-1.5">
            {lists.flatMap((b) =>
              b.items.map((it, i) => (
                <div key={`${b.id}:${i}`} className={`flex items-start gap-2 rounded-xl bg-white border px-3 py-2 ${dragItem && dragItem.blockId === b.id && dragItem.i === i ? "opacity-40 border-gray-200" : "border-gray-200"}`}
                  onDragOver={(e) => { if (desk && dragItem?.blockId === b.id) e.preventDefault(); }}
                  onDrop={() => {
                    if (!dragItem || dragItem.blockId !== b.id || dragItem.i === i) return;
                    const from = dragItem.i; setDragItem(null);
                    patch(key, b.id, (x) => { const arr = [...x.items]; const [m] = arr.splice(from, 1); arr.splice(i, 0, m); return { ...x, items: arr }; });
                  }}>
                  {desk && !locked ? (
                    <span draggable onDragStart={() => setDragItem({ blockId: b.id, i })} onDragEnd={() => setDragItem(null)} className="mt-[5px] cursor-grab text-gray-300 hover:text-gray-500 shrink-0" title="اسحب لترتيب النقطة"><GripVertical size={14} /></span>
                  ) : (
                    <span className={`mt-[9px] w-1.5 h-1.5 rounded-full shrink-0 ${isPara(it) ? "bg-gray-300" : "bg-brand-sky-dark"}`} />
                  )}
                  {isPara(it) ? (
                    <div className="flex-1 min-w-0 border-r-4 border-brand-sky/60 pr-2.5 bg-gray-50/70 rounded-md">
                      <p className="text-[10.5px] font-bold text-brand-sky-dark mb-0.5">نص</p>
                      <AutoArea
                        value={paraText(it)}
                        disabled={locked}
                        autoFocus={focusItem === `${b.id}:${i}`}
                        placeholder="اكتب النص هنا"
                        onChange={(v) => patch(key, b.id, (x) => ({ ...x, items: x.items.map((p, pi) => (pi === i ? PARA + v : p)) }))}
                      />
                    </div>
                  ) : (() => {
                    const nl = it.indexOf("\n");
                    const head = nl >= 0 ? it.slice(0, nl) : it;
                    const detail = nl >= 0 ? it.slice(nl + 1) : "";
                    const detailOpen = nl >= 0 || detailFor === `${b.id}:${i}`;
                    const setItem = (h: string, d: string | null) => patch(key, b.id, (x) => ({ ...x, items: x.items.map((p, pi) => (pi === i ? (d === null ? h : `${h}\n${d}`) : p)) }));
                    return (
                      <div className="flex-1 min-w-0 flex flex-col gap-1">
                        <AutoArea
                          value={head}
                          disabled={locked}
                          autoFocus={focusItem === `${b.id}:${i}`}
                          placeholder="اكتب هنا"
                          onChange={(v) => setItem(v, nl >= 0 ? detail : null)}
                          onEnter={() => {
                            if (!head.trim()) return;
                            patch(key, b.id, (x) => ({ ...x, items: [...x.items.slice(0, i + 1), "", ...x.items.slice(i + 1)] }));
                            setFocusItem(`${b.id}:${i + 1}`);
                          }}
                        />
                        {desk && detailOpen && (
                          <div className="border-r-2 border-brand-sky/50 pr-2.5">
                            <AutoArea
                              value={detail}
                              disabled={locked}
                              autoFocus={detailFor === `${b.id}:${i}`}
                              placeholder="شرح تحت هذه النقطة (اختياري)"
                              onChange={(v) => setItem(head, v)}
                            />
                          </div>
                        )}
                        {desk && !locked && !detailOpen && head.trim() && (
                          <button onClick={() => setDetailFor(`${b.id}:${i}`)} className="self-start text-[11px] text-brand-sky-dark hover:underline">+ إضافة شرح تحت النقطة</button>
                        )}
                      </div>
                    );
                  })()}
                  {!locked && (
                    <button onClick={() => { const before = b.items; patch(key, b.id, (x) => ({ ...x, items: x.items.filter((_, pi) => pi !== i) })); showToast({ text: isPara(it) ? "حُذف النص." : "حُذفت النقطة.", undo: () => { patch(key, b.id, (x) => ({ ...x, items: before })); setToast(null); } }); }} aria-label="حذف" className="text-gray-300 hover:text-red-500 p-1 mt-0.5"><X size={14} /></button>
                  )}
                  {desk && !locked && (
                    insertAt === `${b.id}:${i}` ? (
                      <span className="flex flex-col gap-1 shrink-0">
                        <button onClick={() => insertAfter(key, b.id, i, "point")} className="text-[10.5px] font-bold text-brand-900 bg-brand-lime-soft rounded-md px-1.5 py-0.5">+ نقطة</button>
                        <button onClick={() => insertAfter(key, b.id, i, "text")} className="text-[10.5px] font-bold text-brand-900 bg-brand-sky-soft rounded-md px-1.5 py-0.5">+ نص</button>
                      </span>
                    ) : (
                      <button onClick={() => setInsertAt(`${b.id}:${i}`)} aria-label="إدراج بعد هذا العنصر" title="إدراج نقطة أو نص بعده" className="text-gray-300 hover:text-brand-sky-dark p-1 mt-0.5"><Plus size={14} /></button>
                    )
                  )}
                </div>
              ))
            )}
            {!locked && (
              <div className="flex gap-2">
                <button onClick={() => addPoint(key)} className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-gray-300 text-gray-600 text-[13px] py-3 active:scale-[0.99] transition-transform">
                  <Plus size={15} /> إضافة نقطة
                </button>
                {desk && (
                  <button onClick={() => addText(key)} className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-gray-300 text-gray-600 text-[13px] py-3 active:scale-[0.99] transition-transform">
                    <Plus size={15} /> إضافة نص
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-4 gap-2">
          {photos.map((p, pi) => (
            <div key={`${p.url}:${pi}`} className="relative aspect-square rounded-xl overflow-hidden border border-gray-200">
              <img src={stripPhotoPosition(p.url)} alt="" className="w-full h-full object-cover" style={(() => { const { x, y } = parsePhotoUrl(p.url); return { objectPosition: `${x}% ${y}%` }; })()} />
              {!locked && (
                <>
                  <button onClick={() => setPositioning({ key, blockId: p.id, url: p.url })} aria-label="ضبط زاوية الصورة" className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-full bg-black/60 text-white text-[9px] font-bold">
                    ضبط الزاوية
                  </button>
                  <button onClick={() => { const before = findBlock(p.id)?.photos ?? []; patch(key, p.id, (x) => ({ ...x, photos: x.photos.filter((u) => u !== p.url) })); showToast({ text: "حُذفت الصورة.", undo: () => { patch(key, p.id, (x) => ({ ...x, photos: before })); setToast(null); } }); }} aria-label="حذف الصورة" className="absolute top-1 left-1 w-5 h-5 rounded-full bg-black/60 flex items-center justify-center">
                    <X size={11} className="text-white" />
                  </button>
                </>
              )}
            </div>
          ))}
          {!locked && photosOnSlide(blocks, key) < MAX_PHOTOS && !(auto && !PHOTOS_ON_AUTO.has(key) && !list.some((b) => b.type === "photos")) && (
            <button onClick={() => setPhotoSheet({ kind: "section", key })} disabled={uploading === key} className="aspect-square rounded-xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center gap-1 text-gray-400 active:scale-95 transition-transform disabled:opacity-60">
              {uploading === key ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={20} strokeWidth={1.75} />}
              <span className="text-[10px]">{uploading === key ? "جارٍ الرفع" : "إضافة صور"}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const label = scene.kind === "cover" ? "المقدمة" : scene.kind === "divider" ? "بداية قسم جديد" : scene.kind === "thankyou" ? "الختام" : `الشريحة ${scene.pageNo ?? ""}`;
  const slide = scene.slides[Math.min(pv, scene.slides.length - 1)];

  const sceneContent = (
    <>
          <div>
            <p className="text-[11px] font-medium text-brand-sky-dark">{label} · {idx + 1} من {total}</p>
            {desk && scene.kind === "content" && scene.keys[0] && !locked ? (() => {
              const md = getMergeDef(scene.keys[0]);
              const ovKey = md ? `merge:${md.keys[0]}` : scene.keys[0];
              const base = scene.slides[0]?.title ?? scene.title;
              const custom = !!source.titleOverrides?.[ovKey];
              const commit = async (val: string | null) => {
                setEditingTitle(false);
                const prevTitle = source.titleOverrides?.[ovKey] ?? null;
                const ok = reportId ? !!(await setSlideTitleForMonth(supabase, reportId, ovKey, val)) : false;
                if (ok) {
                  await onCatalogChanged();
                  showToast({ text: val ? "تم تغيير عنوان الشريحة لهذا الشهر فقط." : "أُعيد العنوان الأصلي.", undo: () => { void setSlideTitleForMonth(supabase, reportId!, ovKey, prevTitle).then(() => onCatalogChanged()); setToast(null); } });
                } else showToast({ text: "تعذّر حفظ العنوان.", error: true });
              };
              return editingTitle ? (
                <div className="flex items-center gap-2 mt-0.5">
                  <input autoFocus value={titleDraft} onChange={(e) => setTitleDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") void commit(titleDraft); if (e.key === "Escape") setEditingTitle(false); }}
                    className="flex-1 text-[18px] font-bold text-brand-900 border border-brand-sky rounded-lg px-3 py-1.5 focus:outline-none" />
                  <button onClick={() => void commit(titleDraft)} className="text-[12px] font-bold bg-brand-900 text-white rounded-lg px-3 py-2">حفظ</button>
                  {custom && <button onClick={() => void commit(null)} className="text-[12px] font-bold text-gray-500 hover:text-brand-900 px-2 py-2">استعادة الأصلي</button>}
                </div>
              ) : (
                <div className="flex items-center gap-2 mt-0.5">
                  <h2 className="text-[20px] font-bold text-brand-900">{scene.title}</h2>
                  <button onClick={() => { setTitleDraft(base); setEditingTitle(true); }} title="تعديل العنوان لهذا الموقع فقط" className="text-gray-300 hover:text-brand-900"><Pencil size={15} /></button>
                  {custom && <span className="text-[10.5px] font-bold bg-sky-50 text-sky-700 rounded px-1.5 py-0.5">عنوان خاص بهذا الموقع</span>}
                </div>
              );
            })() : <h2 className="text-[20px] font-bold text-brand-900 mt-0.5">{scene.kind === "cover" ? source.siteName : scene.title}</h2>}
          </div>

          {scene.kind === "cover" && (desk && !locked ? (
            <div className="flex flex-col gap-4">
              <div className="inline-flex bg-gray-100 rounded-xl p-1 self-start">
                {([["photo", "صورة الغلاف"], ["cover", "شعار الغلاف"], ["slide", "شعار الشرايح"]] as const).map(([k, l]) => (
                  <button key={k} onClick={() => setCoverTab(k)} className={`px-4 py-2 rounded-lg text-[12.5px] font-bold transition-colors ${coverTab === k ? "bg-white text-brand-900 shadow-sm" : "text-gray-500"}`}>{l}</button>
                ))}
              </div>
              {coverTab === "photo" ? (
                <div className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="aspect-video rounded-xl overflow-hidden bg-gray-100 flex items-center justify-center mb-3">
                    {coverUrl ? <img src={coverUrl} alt="" className="w-full h-full object-cover" /> : <ImagePlus size={28} className="text-gray-300" />}
                  </div>
                  <p className="text-[12px] text-gray-400 mb-3">صورة غلاف التقرير، وتظهر خلف عنوان التقرير في الشريحة الأولى.</p>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setPhotoSheet({ kind: "cover" })} className="flex items-center gap-1.5 rounded-xl bg-brand-900 text-white text-[12.5px] font-bold px-4 py-2.5">
                      {uploadingCover === "cover" ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}{coverUrl ? "تغيير الصورة" : "اختيار صورة"}
                    </button>
                    {coverUrl && uploadingCover !== "cover" && <button onClick={() => removeEdgePhoto("cover")} className="rounded-xl border border-red-200 text-red-600 text-[12.5px] font-bold px-4 py-2.5 hover:bg-red-50">إزالة الصورة</button>}
                  </div>
                </div>
              ) : logoCard(coverTab)}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {edgePhotoPicker("cover")}
              {logoCard("cover")}
              {logoCard("slide")}
            </div>
          ))}

          {scene.kind === "divider" && (
            <p className="text-[13px] text-gray-500">
              {scene.inside ? `يضم هذا القسم ${scene.inside} ${scene.inside === 1 ? "شريحة" : "شرائح"}.` : "قسم جديد من التقرير."} اضغط «التالي» للمتابعة.
            </p>
          )}

          {scene.kind === "content" && scene.keys.map((k) => renderSection(k, scene.keys.length > 1))}

          {scene.kind === "thankyou" && (
            <div className="flex flex-col gap-3">
              {edgePhotoPicker("closing")}
              {emptyScenes.length > 0 ? (
                <div className="rounded-2xl bg-white border border-gray-200 p-3.5 flex flex-col gap-2">
                  <p className="text-[13px] font-medium text-gray-800 flex items-center gap-1.5"><AlertCircle size={15} className="text-amber-500" /> شرائح ما زالت فارغة ({emptyScenes.length})</p>
                  {emptyScenes.map(({ sc, i }) => (
                    <button key={i} onClick={() => goTo(i)} className="flex items-center justify-between rounded-xl bg-gray-50 px-3 py-2 text-right">
                      <span className="text-[12px] text-gray-700">{sc.title}</span>
                      <span className="text-[11px] text-brand-sky-dark">الانتقال ‹</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl bg-brand-lime-soft border border-brand-lime/60 p-3.5 flex items-center gap-2">
                  <CheckCircle2 size={18} className="text-brand-lime-dark" />
                  <p className="text-[13px] text-brand-900">كل الشرائح جاهزة. تم حفظ التعديلات تلقائيًا.</p>
                </div>
              )}
              <div className="flex gap-2">
                <button onClick={async () => { await flushAll(); onSaved(); onClose(); onSend(); }} className="flex-1 flex items-center justify-center gap-1.5 rounded-2xl bg-brand-900 text-white text-[13px] font-medium py-3">
                  <Send size={15} /> رفع للمراجعة
                </button>
              </div>
            </div>
          )}

          {aiError && <p className="text-[12px] text-red-600 text-center">{aiError}</p>}
          {locked && <p className="text-[11px] text-gray-400 text-center">التقرير مُرسَل أو معتمد — العرض للقراءة فقط.</p>}
    </>
  );

  const overlays = (
    <>
      {toast && (
        <div dir="rtl" role="status" className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[95] max-w-[92vw] flex items-center gap-3 rounded-2xl px-4 py-3 shadow-2xl ${toast.error ? "bg-red-600 text-white" : "bg-brand-900 text-white"}`}>
          <span className="text-[13px] leading-relaxed">{toast.text}</span>
          {toast.undo && <button onClick={toast.undo} className="flex items-center gap-1 text-[13px] font-bold text-brand-lime shrink-0"><Undo2 size={14} /> تراجع</button>}
          <button onClick={() => setToast(null)} aria-label="إخفاء" className="text-white/60 shrink-0"><X size={14} /></button>
        </div>
      )}
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={onDeviceFiles} />

      {photoSheet && (
        <div dir="rtl" className={`fixed inset-0 z-[85] flex flex-col ${desk ? "justify-center items-center" : "justify-end"}`} onClick={() => setPhotoSheet(null)}>
          <div className="absolute inset-0 bg-black/55" />
          <div className={`relative bg-gray-50 px-5 pt-3 pb-7 shadow-2xl ${desk ? "rounded-3xl w-full max-w-md" : "rounded-t-3xl"}`} onClick={(e) => e.stopPropagation()}>
            {!desk && <div className="flex justify-center pb-3"><span className="w-10 h-1 rounded-full bg-gray-300" /></div>}
            <h3 className="text-[16px] font-bold text-brand-900 mb-3">إضافة صور</h3>
            <div className="grid grid-cols-2 gap-3">
              <button onClick={() => chooseDevice(photoSheet)} className="flex flex-col items-center gap-2 rounded-2xl bg-white border border-gray-200 py-5 active:scale-[0.97] transition-transform">
                <Smartphone size={24} className="text-brand-sky-dark" strokeWidth={1.75} />
                <span className="text-[13px] font-medium text-gray-800">من الجهاز</span>
              </button>
              <button onClick={() => { setGallery(photoSheet); setPhotoSheet(null); }} className="flex flex-col items-center gap-2 rounded-2xl bg-white border border-gray-200 py-5 active:scale-[0.97] transition-transform">
                <Images size={24} className="text-brand-lime-dark" strokeWidth={1.75} />
                <span className="text-[13px] font-medium text-gray-800">من صور الأحداث</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {gallery && (
        <EventPhotoPicker
          supabase={supabase}
          siteId={source.siteId}
          year={source.year}
          month={source.month}
          max={gallery.kind === "section" ? Math.max(1, MAX_PHOTOS - photosOnSlide(blocks, gallery.key)) : 1}
          exclude={gallery.kind === "section" ? (blocks[gallery.key] ?? []).flatMap((b) => b.photos.map(stripPhotoPosition)) : []}
          onPick={onGalleryPicked}
          onClose={() => setGallery(null)}
        />
      )}

      {managing && <SlideManagerSheet catalog={source.catalog} siteGroups={source.siteGroups} groupSequence={source.groupSequence} hiddenSlides={source.hiddenSlides} hiddenGroups={source.hiddenGroups} siteId={source.siteId} reportId={reportId} period={source.period ?? `${source.year}-${String(source.month).padStart(2, "0")}`} supabase={supabase} onChanged={onCatalogChanged} onClose={() => setManaging(false)} />}

      {positioning && (
        <PhotoPositionEditor
          url={positioning.url}
          onClose={() => setPositioning(null)}
          onSave={(newUrl) => {
            patch(positioning.key, positioning.blockId, (x) => ({ ...x, photos: x.photos.map((u) => (u === positioning.url ? newUrl : u)) }));
            setPositioning(null);
          }}
        />
      )}

      {enlarged && (
        <div className="fixed inset-0 z-[70] bg-black/90 flex flex-col" onClick={() => setEnlarged(false)}>
          <button aria-label="إغلاق" className="absolute top-4 left-4 z-10 w-10 h-10 rounded-full bg-red-500 flex items-center justify-center"><X size={16} className="text-white" strokeWidth={2.5} /></button>
          <div className="flex-1 min-h-0 px-2 py-14"><SlideStage><SlideView slide={slide} source={liveSource} /></SlideStage></div>
        </div>
      )}
    </>
  );

  useEffect(() => {
    if (!desk) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); goTo(idx + 1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); goTo(idx - 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (desk) {
    const emptyIdx = new Set(emptyScenes.map((e) => e.i));
    return (
      <div dir="rtl" className="fixed inset-0 z-[60] bg-gray-100 flex flex-col" style={{ top: impH }}>
        <style>{`@keyframes deckIn{from{opacity:0;transform:translateX(-18px)}to{opacity:1;transform:none}}.deck-in{animation:deckIn .32s ease-out both}`}</style>
        <div className="bg-brand-900 text-white px-6 py-3 flex items-center gap-4 shrink-0">
          <div className="flex-1 min-w-0">
            <p className="text-[16px] font-bold leading-tight flex items-center gap-2"><Film size={16} className="text-brand-lime" /> إعداد التقرير الشهري</p>
            <p className="text-[12px] text-white/60 mt-0.5 truncate">
              {source.siteName} · {monthLabel}
              {status !== "idle" && <span className="mx-1.5">·</span>}
              <span className={status === "error" ? "text-red-300" : status === "saving" ? "text-white/60" : "text-brand-lime"}>
                {status === "saving" ? "جارٍ الحفظ…" : status === "saved" ? "تم الحفظ ✓" : status === "error" ? "تعذّر الحفظ" : ""}
              </span>
            </p>
          </div>
          {!locked && allowSlideManage && (
            <button onClick={async () => { await flushAll(); setManaging(true); }} className="flex items-center gap-2 text-[13px] font-bold bg-white/10 hover:bg-white/15 rounded-xl px-4 py-2"><ListOrdered size={15} />تنظيم الشرايح</button>
          )}
          {!locked && (
            <button onClick={async () => { await flushAll(); onSaved(); onClose(); onSend(); }} className="flex items-center gap-2 text-[13px] font-bold bg-brand-lime text-brand-900 hover:opacity-90 rounded-xl px-4 py-2"><Send size={15} />رفع للمراجعة</button>
          )}
          <button onClick={closeAndSave} aria-label="إغلاق" className="w-10 h-10 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 transition-all flex items-center justify-center"><X size={16} className="text-white" strokeWidth={2.5} /></button>
        </div>

        <div className="flex-1 min-h-0 flex">
          <aside className="w-[260px] shrink-0 bg-white border-l border-gray-200 overflow-y-auto p-3 space-y-2">
            {(() => {
              const countable = scenes.filter((sc) => sc.kind === "content" && sc.keys.some((k) => !isAutoSection(k))).length;
              const done = Math.max(0, countable - emptyScenes.length);
              const pct = countable > 0 ? Math.round((done / countable) * 100) : 100;
              return (
                <div className="px-1 pb-1">
                  <div className="flex items-center justify-between text-[11.5px] text-gray-500">
                    <span>{total} شريحة · {done} من {countable} جاهزة</span>
                    <span className="tabular-nums font-bold text-brand-900">{pct}٪</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-gray-100 mt-1.5 overflow-hidden"><div className="h-full rounded-full bg-brand-lime transition-all" style={{ width: `${pct}%` }} /></div>
                  <div className="relative mt-2">
                    <Search size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-300" />
                    <input value={listSearch} onChange={(e) => setListSearch(e.target.value)} placeholder="ابحث عن شريحة" className="w-full text-[12px] bg-gray-50 border border-gray-200 rounded-lg pr-8 pl-2 py-1.5 outline-none focus:border-brand-sky" />
                  </div>
                  <div className="flex gap-1 mt-2">
                    {([["all", "الكل"], ["empty", `الناقصة (${emptyScenes.length})`]] as const).map(([k, l]) => (
                      <button key={k} onClick={() => setListFilter(k)} className={`flex-1 text-[11.5px] rounded-lg py-1 border ${listFilter === k ? "bg-brand-900 text-white border-brand-900" : "bg-white text-gray-500 border-gray-200"}`}>{l}</button>
                    ))}
                  </div>
                </div>
              );
            })()}
            {scenes.map((sc, i) => {
              const ts = thumbScenes[i] ?? sc;
              if (listFilter === "empty" && !emptyIdx.has(i)) return null;
              if (listSearch.trim() && !(sc.title ?? "").includes(listSearch.trim())) return null;
              return (
                <button key={i} onClick={() => goTo(i)} className={`w-full text-right rounded-xl p-1.5 border-2 transition-colors ${i === idx ? "border-brand-lime bg-brand-50" : "border-transparent hover:bg-gray-50"}`}>
                  <div className="relative w-full rounded-md overflow-hidden ring-1 ring-gray-200 bg-gray-100" style={{ aspectRatio: "16 / 9", contentVisibility: "auto" }}>
                    {thumbScenes.length > 0 ? <SlideStage><SlideView slide={ts.slides[0]} source={thumbSource} /></SlideStage> : null}
                  </div>
                  <div className="flex items-center gap-1.5 mt-1.5 px-0.5">
                    <span className="text-[11px] font-bold text-gray-400 tabular-nums">{i + 1}</span>
                    <span className="flex-1 text-[12px] text-gray-700 truncate">{sc.kind === "cover" ? "المقدمة" : sc.kind === "thankyou" ? "الختام" : sc.title}</span>
                    {sc.kind === "content" && (emptyIdx.has(i) ? <span className="text-[11px] text-amber-500" title="ناقصة">○</span> : <span className="text-[11px] text-emerald-600" title="مكتملة">✓</span>)}
                  </div>
                </button>
              );
            })}
          </aside>

          <main className="flex-1 min-w-0 bg-brand-900/95 flex flex-col items-center justify-center p-8 gap-5">
            <div className="relative w-full max-w-[980px]" style={{ aspectRatio: "16 / 9" }}>
              <SlideStage><SlideView key={`${idx}:${pv}`} slide={slide} source={liveSource} /></SlideStage>
              {scene.slides.length > 1 && (
                <div className="absolute bottom-2 right-2 flex items-center gap-1 bg-black/60 rounded-full px-2 py-1">
                  <button onClick={() => setPv((p) => Math.max(0, p - 1))} aria-label="الشريحة السابقة" className="text-white p-0.5"><ChevronRight size={14} /></button>
                  <span className="text-[11px] text-white tabular-nums">{Math.min(pv, scene.slides.length - 1) + 1} / {scene.slides.length}</span>
                  <button onClick={() => setPv((p) => Math.min(scene.slides.length - 1, p + 1))} aria-label="الشريحة التالية" className="text-white p-0.5"><ChevronLeft size={14} /></button>
                </div>
              )}
            </div>
            <div className="flex items-center gap-4">
              <button onClick={() => goTo(idx - 1)} disabled={idx === 0} className="flex items-center gap-1.5 text-[13px] font-bold text-white/80 hover:text-white disabled:opacity-30"><ChevronRight size={16} />السابقة</button>
              <span className="text-[12px] text-white/50 tabular-nums">{idx + 1} / {total}</span>
              <button onClick={() => goTo(idx + 1)} disabled={idx >= total - 1} className="flex items-center gap-1.5 text-[13px] font-bold text-white/80 hover:text-white disabled:opacity-30">التالية<ChevronLeft size={16} /></button>
            </div>
            <p className="text-[11px] text-white/35">الأسهم ← → للتنقّل بين الشرايح</p>
          </main>

          <section className="w-[440px] shrink-0 bg-white border-r border-gray-200 overflow-y-auto">
            <div key={idx} className="deck-in p-6 flex flex-col gap-4">{sceneContent}</div>
          </section>
        </div>
        {overlays}
      </div>
    );
  }

  return (
    <div dir="rtl" className="fixed inset-0 z-[60] bg-gray-100 flex flex-col" onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }} onTouchEnd={onTouchEnd}>
      <style>{`@keyframes deckIn{from{opacity:0;transform:translateX(-18px)}to{opacity:1;transform:none}}.deck-in{animation:deckIn .32s ease-out both}`}</style>

      <div className="bg-brand-900 text-white px-4 pt-3.5 pb-3 shrink-0">
        <div className="max-w-lg mx-auto w-full">
          <div className="flex items-center justify-between mb-2.5">
            <div className="min-w-0">
              <p className="text-[15px] font-bold leading-tight flex items-center gap-1.5"><Film size={15} className="text-brand-lime" /> إعداد التقرير</p>
              <p className="text-[11px] text-white/60 mt-0.5 truncate">
                {source.siteName} · {monthLabel}
                {status !== "idle" && <span className="mx-1.5">·</span>}
                <span className={status === "error" ? "text-red-300" : status === "saving" ? "text-white/60" : "text-brand-lime"}>
                  {status === "saving" ? "جارٍ الحفظ…" : status === "saved" ? "تم الحفظ ✓" : status === "error" ? "تعذّر الحفظ" : ""}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!locked && allowSlideManage && (
                <button onClick={async () => { await flushAll(); setManaging(true); }} aria-label="تنظيم الشرايح" title="تنظيم الشرايح" className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 active:scale-90 transition-all flex items-center justify-center">
                  <ListOrdered size={17} className="text-white" strokeWidth={2} />
                </button>
              )}
              <button onClick={closeAndSave} aria-label="إغلاق" className="w-10 h-10 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 transition-all flex items-center justify-center">
                <X size={16} className="text-white" strokeWidth={2.5} />
              </button>
            </div>
          </div>
          <div className="flex gap-[3px]">
            {scenes.map((_, i) => (
              <button key={i} onClick={() => goTo(i)} aria-label={`المشهد ${i + 1}`} className="flex-1 h-1.5 rounded-full overflow-hidden bg-white/15">
                <span className={`block h-full rounded-full transition-all duration-300 ${i <= idx ? "w-full bg-brand-lime" : "w-0"}`} />
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-brand-900 px-4 pb-3 shrink-0">
        <div className="max-w-lg mx-auto w-full">
          <div className="relative w-full rounded-lg overflow-hidden ring-1 ring-white/10" style={{ aspectRatio: "16 / 9" }}>
            <SlideStage><SlideView key={`${idx}:${pv}`} slide={slide} source={liveSource} /></SlideStage>
            <button onClick={() => setEnlarged(true)} aria-label="تكبير المعاينة" className="absolute bottom-1.5 left-1.5 w-7 h-7 rounded-full bg-black/50 flex items-center justify-center"><Maximize2 size={13} className="text-white" /></button>
            {scene.slides.length > 1 && (
              <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1 bg-black/50 rounded-full px-1.5 py-0.5">
                <button onClick={() => setPv((p) => Math.max(0, p - 1))} aria-label="الشريحة السابقة" className="text-white p-0.5"><ChevronRight size={13} /></button>
                <span className="text-[10px] text-white">{Math.min(pv, scene.slides.length - 1) + 1} / {scene.slides.length}</span>
                <button onClick={() => setPv((p) => Math.min(scene.slides.length - 1, p + 1))} aria-label="الشريحة التالية" className="text-white p-0.5"><ChevronLeft size={13} /></button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
        <div key={idx} className="deck-in max-w-lg mx-auto w-full flex flex-col gap-4">
          {sceneContent}
        </div>
      </div>

      <div className="shrink-0 px-4 pb-6 pt-2">
        <div className="max-w-lg mx-auto w-full flex items-center gap-3">
          <button onClick={() => goTo(idx - 1)} disabled={idx === 0} className="w-12 h-12 rounded-full bg-white border border-gray-200 flex items-center justify-center disabled:opacity-30 active:scale-90 transition-transform" aria-label="السابق">
            <ChevronRight size={20} className="text-gray-600" />
          </button>
          <button onClick={() => (idx >= total - 1 ? closeAndSave() : goTo(idx + 1))} className="flex-1 h-12 rounded-full bg-brand-900 text-white text-[14px] font-medium flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform">
            {idx >= total - 1 ? "إنهاء" : (<>التالي <ChevronLeft size={18} /></>)}
          </button>
        </div>
      </div>

      {overlays}
    </div>
  );
}
