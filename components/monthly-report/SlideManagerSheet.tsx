"use client";

import { useEffect,useRef,useState } from "react";
import { X,ChevronUp,ChevronDown,Trash2,Plus,Loader2,Info,GripVertical,Undo2,AlertTriangle,Copy,Eye } from "lucide-react";
import type { createClient } from "@/lib/supabase/client";
import {
GROUPS,addSlide,reorderSlides,addSiteGroup,setGroupHidden,saveGroupSequence,setSlideHidden,copyGroupToSite,
type CatalogSection,type SiteGroup,
} from "@/lib/utils/monthlyReportData";

type Supabase = ReturnType<typeof createClient>;
type Notice = { text: string; undo?: () => Promise<unknown>; error?: boolean };

export default function SlideManagerSheet({
  catalog, siteGroups = [], groupSequence, hiddenSlides = [], hiddenGroups = [], supabase, siteId, reportId, period, onChanged, onClose,
}: {
  catalog: CatalogSection[];
  siteGroups?: SiteGroup[];
  groupSequence?: string[];
  hiddenSlides?: CatalogSection[];
  hiddenGroups?: { key: string; title: string }[];
  supabase: Supabase;
  siteId: string;
  reportId: string | null;
  period: string;
  onChanged: () => Promise<void> | void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [addingGroup, setAddingGroup] = useState(false);
  const [groupTitle, setGroupTitle] = useState("");
  const [confirmGroup, setConfirmGroup] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [drag, setDrag] = useState<{ kind: "slide" | "group"; key: string } | null>(null);
  const [copyFor, setCopyFor] = useState<string | null>(null);
  const [sites, setSites] = useState<{ id: string; name: string }[] | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = (n: Notice) => {
    setNotice(n);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), n.undo ? 9000 : 5000);
  };
  useEffect(() => () => { if (noticeTimer.current) clearTimeout(noticeTimer.current); }, []);

  const baseGroups = [
    ...GROUPS.map((g) => ({ key: g.key as string, title: g.title as string, custom: false })),
    ...siteGroups.map((g) => ({ key: g.key, title: g.title, custom: true })),
  ];
  const sequence = groupSequence && groupSequence.length ? groupSequence : baseGroups.map((g) => g.key);
  const byGroup = sequence
    .map((k) => baseGroups.find((g) => g.key === k))
    .filter((g): g is (typeof baseGroups)[number] => !!g)
    .map((g) => ({ ...g, slides: catalog.filter((c) => c.groupKey === g.key) }))
    .filter((g) => g.slides.length > 0 || adding === g.key || g.custom);

  async function run(fn: () => Promise<unknown>, done?: { text: string; undo?: () => Promise<unknown> }) {
    setBusy(true);
    try {
      const r = await fn();
      if (!r) { say({ text: "تعذّر تنفيذ العملية، ولم يتغيّر شيء. حاول مرة أخرى، وإن تكرر ذلك أبلغ المطوّر.", error: true }); return; }
      await onChanged();
      if (done) say(done);
    } catch {
      say({ text: "حدث خطأ غير متوقع أثناء الحفظ. حاول مرة أخرى.", error: true });
    } finally { setBusy(false); }
  }
  const undoable = (fn: () => Promise<unknown>) => async () => { setNotice(null); await run(fn, { text: "تم التراجع." }); };

  const applyOrder = (keys: string[], prev: string[]) =>
    reportId ? run(() => reorderSlides(supabase, reportId, keys), { text: "تم تغيير الترتيب.", undo: undoable(() => reorderSlides(supabase, reportId, prev)) }) : undefined;

  const move = (group: { slides: CatalogSection[] }, index: number, dir: -1 | 1) => {
    const prev = group.slides.map((s) => s.sectionKey);
    const keys = [...prev];
    const j = index + dir;
    if (j < 0 || j >= keys.length) return;
    [keys[index], keys[j]] = [keys[j], keys[index]];
    return applyOrder(keys, prev);
  };

  const dropSlide = (group: { slides: CatalogSection[] }, targetIndex: number) => {
    if (!drag || drag.kind !== "slide") return;
    const prev = group.slides.map((s) => s.sectionKey);
    const from = prev.indexOf(drag.key);
    setDrag(null);
    if (from < 0 || from === targetIndex) return;
    const keys = [...prev];
    keys.splice(from, 1);
    keys.splice(targetIndex, 0, drag.key);
    return applyOrder(keys, prev);
  };

  const applySequence = (seq: string[], prev: string[]) =>
    reportId ? run(() => saveGroupSequence(supabase, reportId, seq), { text: "تم تغيير ترتيب الأقسام.", undo: undoable(() => saveGroupSequence(supabase, reportId, prev)) }) : undefined;

  const moveGroup = (key: string, dir: -1 | 1) => {
    const visible = byGroup.map((g) => g.key);
    const vi = visible.indexOf(key); const vj = vi + dir;
    if (vi < 0 || vj < 0 || vj >= visible.length) return;
    const seq = [...sequence];
    const a = seq.indexOf(key); const b = seq.indexOf(visible[vj]);
    [seq[a], seq[b]] = [seq[b], seq[a]];
    return applySequence(seq, sequence);
  };

  const dropGroup = (targetKey: string) => {
    if (!drag || drag.kind !== "group") return;
    const from = sequence.indexOf(drag.key); const to = sequence.indexOf(targetKey);
    setDrag(null);
    if (from < 0 || to < 0 || from === to) return;
    const seq = [...sequence];
    seq.splice(from, 1);
    seq.splice(to, 0, drag.key);
    return applySequence(seq, sequence);
  };

  const remove = (s: CatalogSection) => {
    setConfirmKey(null);
    if (!reportId) return;
    return run(() => setSlideHidden(supabase, reportId, s.sectionKey, true), { text: `حُذفت «${s.titleAr}» من هذا الشهر.`, undo: undoable(() => setSlideHidden(supabase, reportId, s.sectionKey, false)) });
  };
  const restoreSlide = (s: CatalogSection) => reportId ? run(() => setSlideHidden(supabase, reportId, s.sectionKey, false), { text: `أُعيدت «${s.titleAr}».` }) : undefined;

  const removeGroup = (g: { key: string; title: string }) => {
    setConfirmGroup(null);
    if (!reportId) return;
    return run(() => setGroupHidden(supabase, reportId, g.key, true), { text: `حُذف القسم «${g.title}» من هذا الشهر.`, undo: undoable(() => setGroupHidden(supabase, reportId, g.key, false)) });
  };
  const restoreGroup = (g: { key: string; title: string }) => reportId ? run(() => setGroupHidden(supabase, reportId, g.key, false), { text: `أُعيد القسم «${g.title}».` }) : undefined;

  async function submitAdd(groupKey: string, count: number) {
    const t = title.trim();
    if (!t) return;
    setAdding(null);
    setTitle("");
    await run(() => addSlide(supabase, { siteId, period, groupKey, titleAr: t, displayOrder: 1000 + count }), { text: `أُضيفت الشريحة «${t}» من هذا الشهر فصاعدًا.` });
  }

  async function submitGroup() {
    const t = groupTitle.trim();
    if (!t) return;
    setAddingGroup(false); setGroupTitle("");
    await run(() => addSiteGroup(supabase, siteId, period, t, siteGroups.length + 1), { text: `أُضيف القسم «${t}» من هذا الشهر فصاعدًا.` });
  }

  async function openCopy(groupKey: string) {
    setCopyFor(copyFor === groupKey ? null : groupKey);
    if (sites) return;
    const { data } = await supabase.from("sites").select("id, name_ar").order("name_ar");
    setSites(((data ?? []) as { id: string; name_ar: string }[]).filter((s) => s.id !== siteId).map((s) => ({ id: s.id, name: s.name_ar })));
  }
  async function doCopy(g: { key: string; title: string; slides: CatalogSection[] }, target: { id: string; name: string }) {
    setCopyFor(null);
    await run(() => copyGroupToSite(supabase, target.id, period, g.title, g.slides.map((s) => s.titleAr)), { text: `نُسخ القسم «${g.title}» إلى ${target.name} (فارغًا، ابتداءً من هذا الشهر).` });
  }

  return (
    <div dir="rtl" className="fixed inset-0 z-[80] flex flex-col justify-end" onClick={onClose}>
      <div className="absolute inset-0 bg-black/55" />
      <div className="relative bg-gray-50 rounded-t-3xl max-h-[88vh] flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-center pt-2.5"><span className="w-10 h-1 rounded-full bg-gray-300" /></div>
        <div className="flex items-center justify-between px-5 pt-3 pb-2 shrink-0">
          <div>
            <h3 className="text-[16px] font-bold text-brand-900">تنظيم شرايح التقرير</h3>
            <p className="text-[11px] text-gray-400 mt-0.5">{catalog.length} شريحة</p>
          </div>
          <div className="flex items-center gap-2">
            {busy && <Loader2 size={16} className="animate-spin text-gray-400" />}
            <button onClick={onClose} aria-label="إغلاق" className="w-10 h-10 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 transition-all flex items-center justify-center">
              <X size={16} className="text-white" strokeWidth={2.5} />
            </button>
          </div>
        </div>

        <div className="mx-5 mb-2 flex items-start gap-2 rounded-2xl bg-brand-sky-soft border border-brand-sky/40 px-3.5 py-2.5 shrink-0">
          <Info size={15} className="text-brand-sky-dark mt-0.5 shrink-0" />
          <p className="text-[12px] leading-relaxed text-brand-900">الإضافة والحذف والترتيب هنا تخصّ <b>هذا الموقع وهذا الشهر فقط</b>. الشهور السابقة وباقي المواقع لا تتأثر، والحذف يمكن التراجع عنه.</p>
        </div>

        {notice && (
          <div className={`mx-5 mb-2 flex items-center gap-2 rounded-2xl px-3.5 py-2.5 shrink-0 ${notice.error ? "bg-red-50 border border-red-200" : "bg-brand-900 text-white"}`} role="status">
            {notice.error && <AlertTriangle size={15} className="text-red-500 shrink-0" />}
            <p className={`text-[12px] flex-1 leading-relaxed ${notice.error ? "text-red-700" : ""}`}>{notice.text}</p>
            {notice.undo && <button onClick={() => notice.undo!()} className="flex items-center gap-1 text-[12px] font-bold text-brand-lime shrink-0"><Undo2 size={13} /> تراجع</button>}
            <button onClick={() => setNotice(null)} aria-label="إخفاء" className={`shrink-0 ${notice.error ? "text-red-400" : "text-white/60"}`}><X size={14} /></button>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-6 flex flex-col gap-4">
          <div>
            {addingGroup ? (
              <div className="flex items-center gap-2 rounded-2xl bg-brand-lime-soft px-3.5 py-2.5">
                <input autoFocus value={groupTitle} onChange={(e) => setGroupTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") submitGroup(); }} placeholder="اسم القسم الجديد" className="flex-1 text-[13px] bg-white border border-gray-200 rounded-xl px-3 py-2 outline-none focus:border-brand-sky" />
                <button onClick={submitGroup} disabled={!groupTitle.trim()} className="text-[12px] font-medium bg-brand-900 text-white rounded-xl px-3.5 py-2 disabled:opacity-30">إضافة</button>
                <button onClick={() => { setAddingGroup(false); setGroupTitle(""); }} className="text-[12px] text-gray-500 px-1.5">إلغاء</button>
              </div>
            ) : (
              <button onClick={() => setAddingGroup(true)} disabled={busy} className="flex items-center gap-1.5 text-[12px] font-bold text-brand-900 bg-white border border-dashed border-gray-300 rounded-2xl px-3.5 py-2.5 w-full justify-center hover:border-brand-sky disabled:opacity-40"><Plus size={14} /> قسم جديد لهذا الموقع</button>
            )}
          </div>

          {byGroup.map((g) => (
            <div key={g.key}
              onDragOver={(e) => { if (drag?.kind === "group") e.preventDefault(); }}
              onDrop={() => dropGroup(g.key)}>
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-[12px] font-bold text-brand-500 flex items-center gap-1.5">
                  <span draggable onDragStart={() => setDrag({ kind: "group", key: g.key })} onDragEnd={() => setDrag(null)} className="cursor-grab text-gray-300 hover:text-gray-500" title="اسحب لترتيب القسم"><GripVertical size={14} /></span>
                  {g.title}
                  {g.custom && <span className="text-[10px] font-medium text-brand-sky-dark bg-brand-sky-soft rounded-full px-2 py-0.5">قسم خاص بالموقع</span>}
                </p>
                {confirmGroup === g.key ? (
                  <span className="flex items-center gap-1.5">
                    <button onClick={() => removeGroup(g)} className="text-[11px] bg-red-500 text-white rounded-full px-2.5 py-1">حذف القسم من هذا الشهر</button>
                    <button onClick={() => setConfirmGroup(null)} className="text-[11px] text-gray-500 px-1.5 py-1">تراجع</button>
                  </span>
                ) : (
                  <span className="flex items-center">
                    <button onClick={() => moveGroup(g.key, -1)} disabled={busy || byGroup[0]?.key === g.key} aria-label="نقل القسم لأعلى" className="p-1 text-gray-400 disabled:opacity-20"><ChevronUp size={15} /></button>
                    <button onClick={() => moveGroup(g.key, 1)} disabled={busy || byGroup[byGroup.length - 1]?.key === g.key} aria-label="نقل القسم لأسفل" className="p-1 text-gray-400 disabled:opacity-20"><ChevronDown size={15} /></button>
                    {g.custom && <button onClick={() => openCopy(g.key)} disabled={busy} aria-label="نسخ القسم إلى موقع آخر" title="نسخ إلى موقع آخر" className="p-1 text-gray-300 hover:text-brand-sky-dark disabled:opacity-30"><Copy size={14} /></button>}
                    <button onClick={() => setConfirmGroup(g.key)} disabled={busy} aria-label="حذف القسم" className="p-1 text-gray-300 hover:text-red-500 disabled:opacity-30"><Trash2 size={14} /></button>
                    <button
                      onClick={() => { setAdding(adding === g.key ? null : g.key); setTitle(""); }}
                      disabled={busy}
                      className="flex items-center gap-1 text-[11px] font-medium text-brand-sky-dark px-2 py-1 rounded-full hover:bg-brand-sky-soft disabled:opacity-40"
                    >
                      <Plus size={13} /> شريحة
                    </button>
                  </span>
                )}
              </div>

              {copyFor === g.key && (
                <div className="mb-2 rounded-2xl bg-white border border-gray-200 px-3 py-2.5">
                  <p className="text-[11px] text-gray-500 mb-1.5">انسخ القسم وعناوين شرائحه (من غير محتواها) إلى موقع:</p>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {(sites ?? []).map((s) => (
                      <button key={s.id} onClick={() => doCopy(g, s)} className="text-[12px] bg-gray-100 hover:bg-brand-sky-soft rounded-full px-3 py-1">{s.name}</button>
                    ))}
                    {sites === null && <Loader2 size={14} className="animate-spin text-gray-400" />}
                    {sites?.length === 0 && <span className="text-[12px] text-gray-400">لا توجد مواقع أخرى متاحة لك.</span>}
                  </div>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                {g.slides.map((s, i) => (
                  <div key={s.sectionKey}
                    onDragOver={(e) => { if (drag?.kind === "slide") e.preventDefault(); }}
                    onDrop={(e) => { e.stopPropagation(); dropSlide(g, i); }}
                    className={`flex items-center gap-2 px-3.5 py-2.5 ${i > 0 ? "border-t border-gray-100" : ""} ${drag?.kind === "slide" && drag.key === s.sectionKey ? "opacity-40" : ""}`}>
                    <span draggable onDragStart={() => setDrag({ kind: "slide", key: s.sectionKey })} onDragEnd={() => setDrag(null)} className="cursor-grab text-gray-300 hover:text-gray-500 shrink-0" title="اسحب لترتيب الشريحة"><GripVertical size={14} /></span>
                    <span className="text-[13px] text-gray-800 flex-1 leading-snug">{s.titleAr}</span>
                    {confirmKey === s.sectionKey ? (
                      <span className="flex items-center gap-1.5 shrink-0">
                        <button onClick={() => remove(s)} className="text-[11px] bg-red-500 text-white rounded-full px-2.5 py-1">حذف من هذا الشهر</button>
                        <button onClick={() => setConfirmKey(null)} className="text-[11px] text-gray-500 px-1.5 py-1">تراجع</button>
                      </span>
                    ) : (
                      <span className="flex items-center shrink-0">
                        <button onClick={() => move(g, i, -1)} disabled={busy || i === 0} aria-label="نقل لأعلى" className="p-1.5 text-gray-400 disabled:opacity-20 active:scale-90"><ChevronUp size={16} /></button>
                        <button onClick={() => move(g, i, 1)} disabled={busy || i === g.slides.length - 1} aria-label="نقل لأسفل" className="p-1.5 text-gray-400 disabled:opacity-20 active:scale-90"><ChevronDown size={16} /></button>
                        <button onClick={() => setConfirmKey(s.sectionKey)} disabled={busy} aria-label="حذف الشريحة" className="p-1.5 text-gray-300 hover:text-red-500 disabled:opacity-30"><Trash2 size={14} /></button>
                      </span>
                    )}
                  </div>
                ))}

                {adding === g.key && (
                  <div className={`flex items-center gap-2 px-3.5 py-2.5 bg-brand-lime-soft ${g.slides.length > 0 ? "border-t border-gray-100" : ""}`}>
                    <input
                      autoFocus
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") submitAdd(g.key, g.slides.length); }}
                      placeholder="اسم الشريحة الجديدة"
                      className="flex-1 text-[13px] bg-white border border-gray-200 rounded-xl px-3 py-2 outline-none focus:border-brand-sky"
                    />
                    <button onClick={() => submitAdd(g.key, g.slides.length)} disabled={!title.trim()} className="text-[12px] font-medium bg-brand-900 text-white rounded-xl px-3.5 py-2 disabled:opacity-30">إضافة</button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {(hiddenSlides.length > 0 || hiddenGroups.length > 0) && (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-3.5 py-3">
              <p className="text-[12px] font-bold text-gray-500 mb-2 flex items-center gap-1.5"><Eye size={14} /> محذوف من هذا الشهر — اضغط لإعادته</p>
              <div className="flex flex-wrap gap-1.5">
                {hiddenGroups.map((g) => <button key={g.key} onClick={() => restoreGroup(g)} className="text-[12px] bg-gray-100 hover:bg-brand-lime-soft rounded-full px-3 py-1">قسم: {g.title}</button>)}
                {hiddenSlides.map((s) => <button key={s.sectionKey} onClick={() => restoreSlide(s)} className="text-[12px] bg-gray-100 hover:bg-brand-lime-soft rounded-full px-3 py-1">{s.titleAr}</button>)}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
