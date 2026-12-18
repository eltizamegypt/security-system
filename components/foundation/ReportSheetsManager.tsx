"use client";

import { useState,useEffect,useCallback } from "react";
import { ChevronLeft,ChevronRight,Plus,Pencil,Trash2,GripVertical,ArrowUp,ArrowDown,Loader2,X,Layers,List,Hash } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { HelpButton } from "./ReportSheetsHelp";
import {
fetchSitesLite,fetchSheetsForSite,addSheet,renameSheet,archiveSheet,
addField,updateField,archiveField,addGroup,updateGroup,archiveGroup,
colorHex,SHEET_COLORS,FIELD_TYPE_LABELS,
type SiteLite,type Sheet,type SheetField,type FieldType,type SectionKind,
} from "@/lib/utils/reportSheets";
import { isSysField } from "@/lib/utils/reportSheetSchema";

function nextFieldOrder(sheet: Sheet): number {
  const desc = sheet.fields.find((f) => f.field_key === "sys_description");
  const base = desc ? desc.display_order : 0;
  const mid = sheet.fields.filter((f) => f.display_order < 100).map((f) => f.display_order);
  const all = [...sheet.fields.map((f) => f.display_order), ...sheet.groups.map((g) => g.display_order)];
  return mid.length ? Math.max(base, ...mid) + 1 : Math.max(0, ...all) + 1;
}

export default function ReportSheetsManager({ siteId: fixedSiteId, siteName: fixedSiteName }: { siteId?: string; siteName?: string } = {}) {
  const supabase = createClient();
  const scoped = !!fixedSiteId;
  const [sites, setSites] = useState<SiteLite[]>([]);
  const [siteId, setSiteId] = useState(fixedSiteId ?? "");
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [openSheetId, setOpenSheetId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [newSheetOpen, setNewSheetOpen] = useState(false);

  useEffect(() => { if (!scoped) fetchSitesLite(supabase).then(setSites); }, [scoped]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (fixedSiteId) setSiteId(fixedSiteId); }, [fixedSiteId]);

  const load = useCallback(async () => {
    if (!siteId) { setSheets([]); return; }
    setLoading(true);
    setSheets(await fetchSheetsForSite(supabase, siteId));
    setLoading(false);
  }, [siteId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); setOpenSheetId(null); }, [load]);

  const siteName = fixedSiteName ?? sites.find((s) => s.id === siteId)?.name ?? "";
  const openSheet = sheets.find((s) => s.id === openSheetId) ?? null;

  async function run(fn: () => Promise<{ error?: unknown } | void>) {
    setBusy(true); setErr("");
    try {
      const r = await fn();
      const e = r && typeof r === "object" && "error" in r ? (r as { error?: unknown }).error : null;
      if (e) throw e;
      await load();
    } catch (e) {
      setErr((e as { message?: string })?.message || "خطأ غير متوقع");
    }
    setBusy(false);
  }

  if (openSheet) {
    return (
      <SheetEditor
        sheet={openSheet}
        siteName={siteName}
        busy={busy}
        err={err}
        onBack={() => setOpenSheetId(null)}
        onChange={(fn) => run(fn)}
        supabase={supabase}
      />
    );
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-2 mb-1">
        {!scoped ? <h1 className="text-lg font-bold text-brand-900">شيتات التقرير اليومي</h1> : <span />}
        <HelpButton />
      </div>

      {scoped ? (
        <div className="flex items-center gap-1.5 mb-4 px-3 py-2 rounded-xl bg-amber-50 border border-amber-100">
          <span className="text-[11px] text-amber-700">الشيتات دي خاصة بموقع:</span>
          <span className="text-[12px] font-bold text-amber-900">{siteName}</span>
        </div>
      ) : (
        <div className="relative mb-4">
          <select
            value={siteId}
            onChange={(e) => setSiteId(e.target.value)}
            className="w-full appearance-none border border-brand-100 rounded-xl px-3.5 py-3 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-300"
          >
            <option value="">— اختر موقع —</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <ChevronLeft size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
        </div>
      )}

      {err && <p className="text-[12px] text-red-600 bg-red-50 rounded-lg px-3 py-2 mb-3">{err}</p>}

      {!siteId ? (
        <p className="text-[12px] text-gray-400 text-center py-10">اختر موقع لعرض شيتاته</p>
      ) : loading ? (
        <div className="flex justify-center py-10"><Loader2 className="animate-spin text-brand-400" /></div>
      ) : (
        <div>
          <SheetGroup title={scoped ? "شيتات الموقع" : `شيتات ${siteName}`} hint="ضيف · عدّل · احذف — كل شيت خاص بالموقع ده">
            {sheets.length === 0
              ? <p className="text-[12px] text-gray-400 px-1 py-2">مفيش شيتات — ابدأ بإضافة شيت</p>
              : sheets.map((s) => (
                  <SheetRow
                    key={s.id}
                    sheet={s}
                    onOpen={() => setOpenSheetId(s.id)}
                    onDelete={() => { if (confirm(`حذف شيت "${s.name_ar}"؟`)) run(() => archiveSheet(supabase, s.id)); }}
                  />
                ))}
            <button
              onClick={() => setNewSheetOpen(true)}
              className="w-full flex items-center justify-center gap-2 border-2 border-dashed border-brand-200 rounded-xl py-3 text-[13px] font-bold text-brand-700 hover:bg-brand-50 mt-1"
            >
              <Plus size={16} /> إضافة شيت جديد
            </button>
          </SheetGroup>
        </div>
      )}

      {newSheetOpen && (
        <NewSheetModal
          busy={busy}
          onClose={() => setNewSheetOpen(false)}
          onSave={async (name, kind) => { await run(() => addSheet(supabase, siteId, name, kind)); setNewSheetOpen(false); }}
        />
      )}
    </div>
  );
}

function SheetGroup({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2 px-1">
        <h2 className="text-[13px] font-extrabold text-brand-900">{title}</h2>
        <span className="text-[10px] text-gray-400">{hint}</span>
      </div>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function SheetRow({ sheet, onOpen, onDelete }: { sheet: Sheet; onOpen: () => void; onDelete?: () => void }) {
  const cols = sheet.fields.length;
  const grps = sheet.groups.length;
  return (
    <div className="flex items-center gap-2 bg-white rounded-xl border border-brand-100 px-3.5 py-3 hover:border-brand-300">
      <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${sheet.section_kind === "counter" ? "bg-amber-100 text-amber-700" : "bg-brand-sky-soft text-brand-sky-dark"}`}>
        {sheet.section_kind === "counter" ? <Hash size={16} /> : <List size={16} />}
      </span>
      <button onClick={onOpen} className="flex-1 min-w-0 text-right">
        <p className="text-[14px] font-bold text-gray-800 truncate">{sheet.name_ar}</p>
        <p className="text-[10.5px] text-gray-400">
          {sheet.section_kind === "counter" ? "عدّاد" : "قائمة"}
          {cols > 0 && ` · ${cols} عمود`}
          {grps > 0 && ` · ${grps} مجموعة`}
        </p>
      </button>
      {onDelete && (
        <button onClick={onDelete} aria-label="حذف" className="w-8 h-8 rounded-full text-red-400 hover:bg-red-50 flex items-center justify-center shrink-0">
          <Trash2 size={15} />
        </button>
      )}
      <button onClick={onOpen} className="w-8 h-8 rounded-full text-gray-300 hover:bg-gray-50 flex items-center justify-center shrink-0">
        <ChevronLeft size={16} />
      </button>
    </div>
  );
}

function NewSheetModal({ busy, onClose, onSave }: { busy: boolean; onClose: () => void; onSave: (name: string, kind: SectionKind) => void }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<SectionKind>("log");
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" dir="rtl">
      <button aria-label="إغلاق" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-white rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[15px] font-extrabold text-brand-900">شيت جديد</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-red-500 text-white flex items-center justify-center active:scale-90"><X size={15} strokeWidth={2.5} /></button>
        </div>
        <div>
          <label className="text-[11px] font-bold text-gray-500 block mb-1">اسم الشيت</label>
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="مثال: بلاغات الصيانة" className="w-full border border-brand-100 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300" />
        </div>
        <div>
          <label className="text-[11px] font-bold text-gray-500 block mb-1.5">النوع</label>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setKind("log")} className={`rounded-xl border p-3 text-right ${kind === "log" ? "border-brand-500 bg-brand-50" : "border-brand-100"}`}>
              <p className="text-[13px] font-bold text-gray-800 flex items-center gap-1.5"><List size={14} /> قائمة</p>
              <p className="text-[10px] text-gray-400 mt-0.5">إدخالات بوصف وصور (زي الأعطال)</p>
            </button>
            <button onClick={() => setKind("counter")} className={`rounded-xl border p-3 text-right ${kind === "counter" ? "border-brand-500 bg-brand-50" : "border-brand-100"}`}>
              <p className="text-[13px] font-bold text-gray-800 flex items-center gap-1.5"><Hash size={14} /> عدّاد</p>
              <p className="text-[10px] text-gray-400 mt-0.5">أرقام بتتجمّع شهريًا (زي حصر السيارات)</p>
            </button>
          </div>
        </div>
        <button
          disabled={!name.trim() || busy}
          onClick={() => onSave(name.trim(), kind)}
          className="w-full bg-brand-900 text-white text-sm font-bold py-3 rounded-xl disabled:opacity-40 flex items-center justify-center gap-2"
        >
          {busy && <Loader2 size={15} className="animate-spin" />} إضافة الشيت
        </button>
      </div>
    </div>
  );
}

type EditorProps = {
  sheet: Sheet;
  siteName: string;
  busy: boolean;
  err: string;
  onBack: () => void;
  onChange: (fn: () => Promise<{ error?: unknown } | void>) => void;
  supabase: ReturnType<typeof createClient>;
};

function SheetEditor({ sheet, siteName, busy, err, onBack, onChange, supabase }: EditorProps) {
  const [fieldModal, setFieldModal] = useState<{ mode: "add" | "edit"; field?: SheetField } | null>(null);
  const [groupModal, setGroupModal] = useState<{ mode: "add" | "edit"; group?: Sheet["groups"][number] } | null>(null);

  const ordered = buildOrdered(sheet);

  function move(list: { id: string; display_order: number; kind: "field" | "group" }[], id: string, dir: -1 | 1) {
    const idx = list.findIndex((x) => x.id === id);
    const swap = idx + dir;
    if (swap < 0 || swap >= list.length) return;
    const a = list[idx], b = list[swap];
    onChange(async () => {
      if (a.kind === "field") await updateField(supabase, a.id, { display_order: b.display_order });
      else await updateGroup(supabase, a.id, { display_order: b.display_order });
      if (b.kind === "field") await updateField(supabase, b.id, { display_order: a.display_order });
      else await updateGroup(supabase, b.id, { display_order: a.display_order });
    });
  }
  const flat = ordered.map((o) => ({ id: o.id, display_order: o.display_order, kind: o.kind }));

  return (
    <div>
      <button onClick={onBack} className="flex items-center gap-1 text-[12px] font-bold text-brand-600 mb-3">
        <ChevronRight size={15} /> رجوع لقائمة الشيتات
      </button>

      <div className="flex items-start justify-between gap-2 mb-1">
        <div>
          <h1 className="text-lg font-bold text-brand-900">{sheet.name_ar}</h1>
          <p className="text-[11px] text-gray-400">
            خاص بـ {siteName} · {sheet.section_kind === "counter" ? "عدّاد" : "قائمة"}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => {
              const n = prompt("اسم الشيت", sheet.name_ar);
              if (n && n.trim() && n.trim() !== sheet.name_ar) onChange(() => renameSheet(supabase, sheet.id, n.trim()));
            }}
            className="w-8 h-8 rounded-full text-gray-400 hover:bg-gray-50 flex items-center justify-center"
          ><Pencil size={14} /></button>
          <HelpButton />
        </div>
      </div>

      {err && <p className="text-[12px] text-red-600 bg-red-50 rounded-lg px-3 py-2 my-2">{err}</p>}

      <p className="text-[11px] font-extrabold text-gray-500 mt-4 mb-1.5">معاينة الجدول</p>
      <SheetPreview sheet={sheet} />

      {(
        <>
          <div className="flex items-center justify-between mt-5 mb-2">
            <p className="text-[11px] font-extrabold text-gray-500">الأعمدة والمجموعات</p>
            <div className="flex gap-1.5">
              <button onClick={() => setGroupModal({ mode: "add" })} className="text-[11px] font-bold text-brand-700 border border-brand-200 rounded-lg px-2.5 py-1 flex items-center gap-1 hover:bg-brand-50">
                <Layers size={12} /> مجموعة
              </button>
              <button onClick={() => setFieldModal({ mode: "add" })} className="text-[11px] font-bold text-white bg-brand-900 rounded-lg px-2.5 py-1 flex items-center gap-1">
                <Plus size={12} /> عمود
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            {ordered.length === 0 && <p className="text-[12px] text-gray-400 py-3 text-center">مفيش أعمدة لسه — ابدأ بإضافة عمود</p>}
            {ordered.map((row, i) =>
              row.kind === "group" ? (
                <div key={row.id} className="rounded-xl border border-brand-100 overflow-hidden">
                  <div className="flex items-center gap-2 px-3 py-2" style={{ background: `${colorHex(row.group.color)}18` }}>
                    <GripVertical size={13} className="text-gray-300" />
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: colorHex(row.group.color) }} />
                    <span className="flex-1 text-[13px] font-extrabold text-gray-800 truncate">{row.group.label_ar}</span>
                    <MoveBtns onUp={() => move(flat, row.id, -1)} onDown={() => move(flat, row.id, 1)} first={i === 0} last={i === ordered.length - 1} />
                    <IconBtn icon={Pencil} onClick={() => setGroupModal({ mode: "edit", group: row.group })} />
                    <IconBtn icon={Trash2} tone="red" onClick={() => { if (confirm(`حذف مجموعة "${row.group.label_ar}"؟ الأعمدة اللي تحتها تفضل موجودة بدون مجموعة.`)) onChange(() => archiveGroup(supabase, row.id)); }} />
                  </div>
                  <div className="p-1.5 space-y-1">
                    {row.children.map((f) => (
                      <FieldRow key={f.id} field={f} onEdit={() => setFieldModal({ mode: "edit", field: f })}
                        onDelete={() => { if (confirm(`حذف عمود "${f.label_ar}"؟`)) onChange(() => archiveField(supabase, f.id)); }} />
                    ))}
                    <button onClick={() => setFieldModal({ mode: "add", field: { group_id: row.id } as SheetField })} className="w-full text-[11px] font-bold text-brand-600 py-1.5 hover:bg-brand-50 rounded-lg flex items-center justify-center gap-1">
                      <Plus size={12} /> عمود جوّه المجموعة
                    </button>
                  </div>
                </div>
              ) : (
                <div key={row.id} className="flex items-center gap-1.5">
                  <MoveBtns onUp={() => move(flat, row.id, -1)} onDown={() => move(flat, row.id, 1)} first={i === 0} last={i === ordered.length - 1} />
                  <div className="flex-1"><FieldRow field={row.field} onEdit={() => setFieldModal({ mode: "edit", field: row.field })}
                    onDelete={() => { if (confirm(`حذف عمود "${row.field.label_ar}"؟`)) onChange(() => archiveField(supabase, row.field.id)); }} /></div>
                </div>
              ),
            )}
          </div>
        </>
      )}

      {fieldModal && (
        <FieldModal
          mode={fieldModal.mode}
          field={fieldModal.field}
          groups={sheet.groups}
          busy={busy}
          onClose={() => setFieldModal(null)}
          onSave={async (patch) => {
            if (fieldModal.mode === "edit" && fieldModal.field?.id) {
              await onChange(() => updateField(supabase, fieldModal.field!.id, patch));
            } else {
              await onChange(() => addField(supabase, sheet.id, patch as SheetField & { label_ar: string; field_type: FieldType }, nextFieldOrder(sheet)));
            }
            setFieldModal(null);
          }}
        />
      )}
      {groupModal && (
        <GroupModal
          mode={groupModal.mode}
          group={groupModal.group}
          busy={busy}
          onClose={() => setGroupModal(null)}
          onSave={async (label, color) => {
            if (groupModal.mode === "edit" && groupModal.group?.id) {
              await onChange(() => updateGroup(supabase, groupModal.group!.id, { label_ar: label, color }));
            } else {
              const nextOrder = Math.max(0, ...sheet.fields.map((f) => f.display_order), ...sheet.groups.map((g) => g.display_order)) + 1;
              await onChange(() => addGroup(supabase, sheet.id, label, color, nextOrder));
            }
            setGroupModal(null);
          }}
        />
      )}
    </div>
  );
}

function buildOrdered(sheet: Sheet) {
  type Row =
    | { kind: "group"; id: string; display_order: number; group: Sheet["groups"][number]; children: SheetField[] }
    | { kind: "field"; id: string; display_order: number; field: SheetField };
  const rows: Row[] = [];
  sheet.groups.forEach((g) => rows.push({
    kind: "group", id: g.id, display_order: g.display_order, group: g,
    children: sheet.fields.filter((f) => f.group_id === g.id).sort((a, b) => a.display_order - b.display_order),
  }));
  sheet.fields.filter((f) => !f.group_id).forEach((f) => rows.push({ kind: "field", id: f.id, display_order: f.display_order, field: f }));
  return rows.sort((a, b) => a.display_order - b.display_order);
}

function MoveBtns({ onUp, onDown, first, last }: { onUp: () => void; onDown: () => void; first: boolean; last: boolean }) {
  return (
    <div className="flex flex-col shrink-0">
      <button onClick={onUp} disabled={first} className="text-gray-300 disabled:opacity-20 hover:text-gray-600"><ArrowUp size={12} /></button>
      <button onClick={onDown} disabled={last} className="text-gray-300 disabled:opacity-20 hover:text-gray-600"><ArrowDown size={12} /></button>
    </div>
  );
}
function IconBtn({ icon: Icon, onClick, tone }: { icon: typeof Pencil; onClick: () => void; tone?: "red" }) {
  return (
    <button onClick={onClick} className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${tone === "red" ? "text-red-400 hover:bg-red-50" : "text-gray-400 hover:bg-gray-100"}`}>
      <Icon size={13} />
    </button>
  );
}

function FieldRow({ field, onEdit, onDelete }: { field: SheetField; onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex items-center gap-2 bg-white rounded-lg border border-brand-100 px-2.5 py-2">
      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: colorHex(field.color) }} />
      <span className="flex-1 text-[12.5px] font-bold text-gray-800 truncate">{field.label_ar}</span>
      {isSysField(field.field_key) && <span className="text-[8.5px] font-bold text-brand-500 bg-brand-50 rounded px-1 py-0.5 shrink-0">أساسي</span>}
      <span className="text-[9.5px] text-gray-400 shrink-0">{FIELD_TYPE_LABELS[field.field_type]}{field.required ? " · إجباري" : ""}</span>
      <IconBtn icon={Pencil} onClick={onEdit} />
      <IconBtn icon={Trash2} tone="red" onClick={onDelete} />
    </div>
  );
}

function SheetPreview({ sheet }: { sheet: Sheet }) {
  const ordered = buildOrdered(sheet);
  const leaves: { field: SheetField; groupColor?: string }[] = [];
  ordered.forEach((r) => {
    if (r.kind === "group") r.children.forEach((f) => leaves.push({ field: f, groupColor: r.group.color ?? undefined }));
    else leaves.push({ field: r.field });
  });

  if (leaves.length === 0) {
    return <div className="rounded-xl border border-dashed border-gray-200 py-8 text-center text-[11px] text-gray-400">ضيف أعمدة عشان تشوف شكل الجدول</div>;
  }

  return (
    <div className="rounded-xl border border-gray-200 overflow-x-auto">
      <table dir="rtl" className="w-full text-[10px] border-collapse min-w-max">
        <thead>
          {ordered.some((r) => r.kind === "group") && (
            <tr>
              {ordered.map((r) =>
                r.kind === "group" ? (
                  <th key={r.id} colSpan={Math.max(1, r.children.length)} className="border border-white/40 px-2 py-1 font-extrabold text-white text-center" style={{ background: colorHex(r.group.color) }}>
                    {r.group.label_ar}
                  </th>
                ) : (
                  <th key={r.id} rowSpan={2} className="border border-white/40 px-2 py-1 font-extrabold text-white text-center align-middle" style={{ background: colorHex(r.field.color) }}>
                    {r.field.label_ar}
                  </th>
                ),
              )}
            </tr>
          )}
          <tr>
            {ordered.flatMap((r) =>
              r.kind === "group"
                ? r.children.map((f) => (
                    <th key={f.id} className="border border-white/40 px-2 py-1 font-bold text-white text-center" style={{ background: colorHex(f.color || r.group.color) }}>
                      {f.label_ar}
                    </th>
                  ))
                : ordered.some((x) => x.kind === "group") ? [] : (
                    <th key={r.id} className="border border-white/40 px-2 py-1 font-extrabold text-white text-center" style={{ background: colorHex(r.field.color) }}>
                      {r.field.label_ar}
                    </th>
                  ),
            )}
          </tr>
        </thead>
        <tbody>
          {[0, 1].map((row) => (
            <tr key={row} className={row % 2 ? "bg-gray-50" : "bg-white"}>
              {leaves.map(({ field }) => (
                <td key={field.id} className="border border-gray-200 px-2 py-2 text-gray-300 text-center whitespace-nowrap">
                  {sampleFor(field.field_type)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function sampleFor(t: FieldType): string {
  return { text: "—", textarea: "—", number: "0", date: "١ سبت", time: "٠٨:٠٠", select: "—", checkbox: "✓", status: "تم", photos: "🖼" }[t] ?? "—";
}

function FieldModal({ mode, field, groups, busy, onClose, onSave }: {
  mode: "add" | "edit";
  field?: SheetField;
  groups: Sheet["groups"];
  busy: boolean;
  onClose: () => void;
  onSave: (patch: Partial<SheetField> & { label_ar: string; field_type: FieldType }) => void;
}) {
  const [label, setLabel] = useState(field?.label_ar ?? "");
  const [type, setType] = useState<FieldType>(field?.field_type ?? "text");
  const [color, setColor] = useState(field?.color ?? "gray");
  const [required, setRequired] = useState(field?.required ?? false);
  const [groupId, setGroupId] = useState(field?.group_id ?? "");
  const [options, setOptions] = useState((field?.options ?? []).join("\n"));

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" dir="rtl">
      <button aria-label="إغلاق" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-white rounded-2xl p-5 space-y-3.5 max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h3 className="text-[15px] font-extrabold text-brand-900">{mode === "edit" ? "تعديل عمود" : "عمود جديد"}</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-red-500 text-white flex items-center justify-center active:scale-90"><X size={15} strokeWidth={2.5} /></button>
        </div>

        <Labeled label="اسم العمود">
          <input value={label} onChange={(e) => setLabel(e.target.value)} autoFocus className={INP} placeholder="مثال: المنطقة" />
        </Labeled>

        <Labeled label="النوع">
          <select value={type} onChange={(e) => setType(e.target.value as FieldType)} className={INP}>
            {Object.entries(FIELD_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Labeled>

        {(type === "select" || type === "status") && (
          <Labeled label="الاختيارات (سطر لكل اختيار)">
            <textarea value={options} onChange={(e) => setOptions(e.target.value)} rows={3} className={INP} placeholder={"تم\nجاري\nملغى"} />
          </Labeled>
        )}

        <Labeled label="لون الهيدر">
          <div className="flex flex-wrap gap-1.5">
            {SHEET_COLORS.map((c) => (
              <button key={c.key} onClick={() => setColor(c.key)}
                className={`w-7 h-7 rounded-lg border-2 ${color === c.key ? "border-brand-900" : "border-transparent"}`}
                style={{ background: c.hex }} title={c.label} />
            ))}
          </div>
        </Labeled>

        {groups.length > 0 && (
          <Labeled label="داخل مجموعة">
            <select value={groupId} onChange={(e) => setGroupId(e.target.value)} className={INP}>
              <option value="">— بدون مجموعة —</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.label_ar}</option>)}
            </select>
          </Labeled>
        )}

        <label className="flex items-center gap-2 text-[12px] text-gray-700">
          <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} className="w-4 h-4" />
          إجباري (لازم يتملّي)
        </label>

        <button
          disabled={!label.trim() || busy}
          onClick={() => onSave({
            label_ar: label.trim(),
            field_type: type,
            color,
            required,
            group_id: groupId || null,
            options: (type === "select" || type === "status")
              ? options.split("\n").map((o) => o.trim()).filter(Boolean)
              : null,
          })}
          className="w-full bg-brand-900 text-white text-sm font-bold py-3 rounded-xl disabled:opacity-40 flex items-center justify-center gap-2"
        >
          {busy && <Loader2 size={15} className="animate-spin" />} حفظ
        </button>
      </div>
    </div>
  );
}

function GroupModal({ mode, group, busy, onClose, onSave }: {
  mode: "add" | "edit";
  group?: Sheet["groups"][number];
  busy: boolean;
  onClose: () => void;
  onSave: (label: string, color: string) => void;
}) {
  const [label, setLabel] = useState(group?.label_ar ?? "");
  const [color, setColor] = useState(group?.color ?? "amber");
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" dir="rtl">
      <button aria-label="إغلاق" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-white rounded-2xl p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[15px] font-extrabold text-brand-900">{mode === "edit" ? "تعديل مجموعة" : "مجموعة أعمدة جديدة"}</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-red-500 text-white flex items-center justify-center active:scale-90"><X size={15} strokeWidth={2.5} /></button>
        </div>
        <p className="text-[11px] text-gray-400 leading-relaxed">المجموعة = هيدر أب فوق كذا عمود (زي "مكان العطل" فوق منطقة/مبنى/وحدة).</p>
        <Labeled label="اسم المجموعة">
          <input value={label} onChange={(e) => setLabel(e.target.value)} autoFocus className={INP} placeholder="مثال: مكان العطل" />
        </Labeled>
        <Labeled label="اللون">
          <div className="flex flex-wrap gap-1.5">
            {SHEET_COLORS.map((c) => (
              <button key={c.key} onClick={() => setColor(c.key)}
                className={`w-7 h-7 rounded-lg border-2 ${color === c.key ? "border-brand-900" : "border-transparent"}`}
                style={{ background: c.hex }} title={c.label} />
            ))}
          </div>
        </Labeled>
        <button disabled={!label.trim() || busy} onClick={() => onSave(label.trim(), color)}
          className="w-full bg-brand-900 text-white text-sm font-bold py-3 rounded-xl disabled:opacity-40 flex items-center justify-center gap-2">
          {busy && <Loader2 size={15} className="animate-spin" />} حفظ
        </button>
      </div>
    </div>
  );
}

const INP = "w-full border border-brand-100 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300";
function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-[11px] font-bold text-gray-500 block mb-1">{label}</label>
      {children}
    </div>
  );
}
