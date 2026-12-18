"use client";

import { useEffect,useRef,useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Building2,Check,Download,History,Pencil,Upload } from "lucide-react";
import { logoClass } from "@/lib/utils/logos";
import type { CropPct,RGB } from "@/lib/utils/logoPixels";

type Bg = "white" | "black" | "pick" | "none";
type Tone = "original" | "white" | "black";
type Version = { old_url: string; old_dark_bg: boolean; created_at: string };

const NO_CROP: CropPct = { top: 0, bottom: 0, left: 0, right: 0 };
const TONES: Record<Tone, RGB | null> = { original: null, white: [255, 255, 255], black: [19, 24, 43] };

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`flex items-center gap-1.5 text-xs font-bold rounded-full px-3 py-1.5 border-2 active:scale-95 ${on ? "bg-brand-900 border-brand-900 text-white" : "bg-white border-gray-200 text-gray-600"}`}>
      {on && <Check size={12} strokeWidth={3} />}{children}
    </button>
  );
}

function Preview({ url, white }: { url: string | null; white: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(["light", "dark"] as const).map((bg) => (
        <div key={bg} className={`h-24 rounded-xl flex items-center justify-center overflow-hidden border ${bg === "dark" ? "bg-brand-900 border-brand-900" : "bg-white border-gray-200"}`}>
          {url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={url} alt={bg === "dark" ? "على خلفية غامقة" : "على خلفية فاتحة"} className={`max-w-full max-h-full object-contain p-3 ${logoClass(white, bg)}`} />
            : <Building2 size={28} className="text-gray-400" />}
        </div>
      ))}
    </div>
  );
}

export default function LogoTool({
  supabase, value, white, onChange, onError, folder = "",
}: {
  supabase: SupabaseClient; value: string | null; white: boolean;
  onChange: (url: string, white: boolean) => void; onError: (m: string) => void;
  folder?: string;
}) {
  const [source, setSource] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [bg, setBg] = useState<Bg>("white");
  const [picked, setPicked] = useState<RGB>([255, 255, 255]);
  const [tolerance, setTolerance] = useState(20);
  const [deep, setDeep] = useState(false);
  const [tone, setTone] = useState<Tone>("original");
  const [trim, setTrim] = useState(true);
  const [crop, setCrop] = useState<CropPct>(NO_CROP);
  const [showCrop, setShowCrop] = useState(false);
  const [processed, setProcessed] = useState<File | null>(null);
  const [isWhite, setIsWhite] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [versions, setVersions] = useState<Version[] | null>(null);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!source) { setSourceUrl(null); return; }
    const u = URL.createObjectURL(source);
    setSourceUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [source]);

  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const { fitLogoDetailed } = await import("@/lib/utils/logoFit");
        const keyed = bg === "black" || bg === "pick";
        const { file: f, white: w } = await fitLogoDetailed(source, {
          removeBg: bg === "white", deepClean: bg === "white" && deep, trim,
          keyColor: keyed ? { rgb: bg === "black" ? [0, 0, 0] : picked, tolerance, everywhere: deep } : null,
          recolorTo: TONES[tone],
          crop: showCrop ? crop : null,
        });
        if (cancelled) return;
        setIsWhite(tone === "white" ? true : tone === "black" ? false : w);
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = URL.createObjectURL(f);
        setProcessed(f); setPreviewUrl(urlRef.current);
      } catch { if (!cancelled) onError("تعذّرت معالجة الصورة"); }
      if (!cancelled) setBusy(false);
    }, 150);
    return () => { cancelled = true; clearTimeout(t); };
  }, [source, bg, picked, tolerance, deep, tone, trim, crop, showCrop]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);
  useEffect(() => { setVersions(null); }, [value]);

  function reset(file: File | null, editingCurrent = false) {
    setBg(editingCurrent ? "none" : "white"); setDeep(false); setTone("original"); setTrim(true); setCrop(NO_CROP); setShowCrop(false);
    setProcessed(null); setPreviewUrl(null); setSource(file); setBusy(false);
  }

  async function fetchCurrent() {
    const res = await fetch(value!);
    if (!res.ok) throw new Error("fetch");
    return res.blob();
  }

  async function editCurrent() {
    try {
      const blob = await fetchCurrent();
      reset(new File([blob], "logo.png", { type: blob.type || "image/png" }), true);
    } catch { onError("تعذّر فتح الملف الحالي"); }
  }

  async function download() {
    try {
      const blob = await fetchCurrent();
      const u = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = u; a.download = value!.split("/").pop() || "logo.png";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 2000);
    } catch { onError("تعذّر تنزيل الملف"); }
  }

  async function loadVersions() {
    if (versions) return setVersions(null);
    const { data, error } = await supabase.from("logo_versions").select("old_url, old_dark_bg, created_at").eq("new_url", value!).order("created_at", { ascending: false }).limit(6);
    if (error) return onError("تعذّر تحميل النسخ السابقة");
    const seen = new Set<string>([value!]);
    setVersions(((data ?? []) as Version[]).filter((v) => !seen.has(v.old_url) && !!seen.add(v.old_url)));
  }

  const remember = (next: string, prev: string, prevWhite: boolean) =>
    supabase.from("logo_versions").insert({ new_url: next, old_url: prev, old_dark_bg: prevWhite });

  async function restore(v: Version) {
    if (value) await remember(v.old_url, value, white);
    onChange(v.old_url, v.old_dark_bg);
  }

  async function approve() {
    if (!processed) return;
    setBusy(true);
    const ext = processed.type === "image/svg+xml" ? "svg" : "png";
    const path = `${folder}${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabase.storage.from("site-logos").upload(path, processed, { contentType: processed.type });
    if (error) { setBusy(false); onError(error.message); return; }
    const next = supabase.storage.from("site-logos").getPublicUrl(path).data.publicUrl;
    if (value) await remember(next, value, white);
    onChange(next, isWhite);
    reset(null);
  }

  function pickColor(e: React.MouseEvent<HTMLImageElement>) {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const c = document.createElement("canvas");
    c.width = el.naturalWidth; c.height = el.naturalHeight;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(el, 0, 0);
    const x = Math.min(c.width - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * c.width)));
    const y = Math.min(c.height - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * c.height)));
    const d = ctx.getImageData(x, y, 1, 1).data;
    setPicked([d[0], d[1], d[2]]);
  }

  const action = "flex items-center gap-1.5 text-xs font-bold text-brand-900 border border-gray-200 rounded-xl px-3 py-2 hover:border-brand-300";
  const label = "text-[11.5px] font-bold text-gray-500 mb-1.5";

  return (
    <div className="rounded-2xl border-2 border-gray-100 p-4 space-y-3">
      <Preview url={source ? previewUrl : value} white={source ? isWhite : white} />
      <label className="flex items-center justify-center gap-2 text-sm font-bold text-brand-900 border-2 border-dashed border-brand-200 rounded-2xl px-4 py-3 cursor-pointer hover:bg-brand-50">
        <Upload size={16} /> {value || source ? "رفع ملف جديد" : "ارفع الشعار"}
        <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) reset(f); e.target.value = ""; }} />
      </label>

      {!source && value && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={editCurrent} className={action}><Pencil size={13} />تعديل الملف الحالي</button>
          <button type="button" onClick={download} className={action}><Download size={13} />تنزيل</button>
          <button type="button" onClick={loadVersions} aria-expanded={!!versions} className={action}><History size={13} />النسخ السابقة</button>
        </div>
      )}
      {!source && versions && (versions.length === 0
        ? <p className="text-[11.5px] text-gray-400">لا توجد نسخ سابقة مسجّلة لهذا الشعار.</p>
        : (
          <ul className="space-y-1.5">
            {versions.map((v) => (
              <li key={v.old_url} className="flex items-center gap-3 rounded-xl border border-gray-200 p-2">
                <span className="w-20 h-10 rounded-lg bg-gray-300 flex items-center justify-center overflow-hidden shrink-0">
                  <img src={v.old_url} alt="" className="max-w-full max-h-full object-contain p-1" />
                </span>
                <span className="flex-1 text-[11px] text-gray-500">استُبدلت في {new Date(v.created_at).toLocaleDateString("ar-EG")}</span>
                <button type="button" onClick={() => void restore(v)} className={action}>استرجاع</button>
              </li>
            ))}
          </ul>
        ))}

      {source && (
        <div className="space-y-3">
          <div>
            <p className={label}>إزالة الخلفية</p>
            <div className="flex flex-wrap gap-2">
              <Chip on={bg === "white"} onClick={() => setBg("white")}>بيضاء</Chip>
              <Chip on={bg === "black"} onClick={() => setBg("black")}>سوداء</Chip>
              <Chip on={bg === "pick"} onClick={() => setBg("pick")}>لون من الصورة</Chip>
              <Chip on={bg === "none"} onClick={() => setBg("none")}>بدون</Chip>
            </div>
          </div>
          {bg === "pick" && sourceUrl && (
            <div>
              <p className={label}>اضغط على اللون المطلوب إزالته
                <span className="inline-block w-4 h-4 rounded border border-gray-300 align-middle mr-2" style={{ background: `rgb(${picked.join(",")})` }} />
              </p>
              <img src={sourceUrl} alt="الصورة الأصلية" onClick={pickColor} className="max-w-full max-h-40 rounded-lg border border-gray-200 bg-gray-300 cursor-crosshair" />
            </div>
          )}
          {(bg === "black" || bg === "pick") && (
            <label className="block"><span className={`block ${label}`}>قوة الإزالة</span>
              <input type="range" min={0} max={100} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} className="w-full accent-brand-900" />
            </label>
          )}
          {bg !== "none" && <Chip on={deep} onClick={() => setDeep(!deep)}>إزالة اللون من داخل الشعار أيضًا</Chip>}
          <div>
            <p className={label}>لون الشعار</p>
            <div className="flex flex-wrap gap-2">
              <Chip on={tone === "original"} onClick={() => setTone("original")}>الأصلي</Chip>
              <Chip on={tone === "white"} onClick={() => setTone("white")}>أبيض</Chip>
              <Chip on={tone === "black"} onClick={() => setTone("black")}>كحلي غامق</Chip>
            </div>
          </div>
          <div>
            <p className={label}>القص</p>
            <div className="flex flex-wrap gap-2">
              <Chip on={trim} onClick={() => setTrim(!trim)}>قص الهوامش تلقائيًا</Chip>
              <Chip on={showCrop} onClick={() => setShowCrop(!showCrop)}>قص يدوي</Chip>
            </div>
            {showCrop && (
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-2">
                {([["top", "من الأعلى"], ["bottom", "من الأسفل"], ["right", "من اليمين"], ["left", "من اليسار"]] as const).map(([k, l]) => (
                  <label key={k} className="block"><span className="block text-[11px] text-gray-500">{l}</span>
                    <input type="range" min={0} max={45} value={crop[k]} onChange={(e) => setCrop({ ...crop, [k]: Number(e.target.value) })} className="w-full accent-brand-900" />
                  </label>
                ))}
              </div>
            )}
          </div>
          {tone === "original" && <Chip on={isWhite} onClick={() => setIsWhite(!isWhite)}>الشعار أبيض بالكامل</Chip>}
          <div className="flex gap-2">
            <button type="button" onClick={approve} disabled={busy || !processed}
              className="flex-1 py-3 rounded-2xl text-sm font-black bg-brand-lime text-brand-900 active:scale-[0.98] disabled:opacity-50">
              {busy ? "جارٍ التجهيز..." : "اعتماد الشعار"}
            </button>
            <button type="button" onClick={() => reset(null)} className="px-4 py-3 rounded-2xl text-sm font-bold border border-gray-200 text-gray-600">إلغاء</button>
          </div>
        </div>
      )}
    </div>
  );
}
