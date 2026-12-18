"use client";

import { useEffect,useState } from "react";
import { CalendarDays,Check,Loader2 } from "lucide-react";

export function useDoneFlash(loading: boolean) {
  const [done, setDone] = useState(false);
  const [prevLoading, setPrevLoading] = useState(loading);
  if (prevLoading !== loading) {
    setPrevLoading(loading);
    if (prevLoading && !loading) setDone(true);
    else if (loading) setDone(false);
  }
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 1500);
    return () => clearTimeout(t);
  }, [done]);
  return done;
}

export function PickerIcon({
  loading, done, size = 11, className,
}: { loading: boolean; done: boolean; size?: number; className?: string }) {
  if (loading) return <Loader2 size={size} strokeWidth={2.75} className={`animate-spin ${className ?? ""}`} />;
  if (done) return <Check size={size} strokeWidth={3.25} className={className} />;
  return <CalendarDays size={size} strokeWidth={2.5} className={className} />;
}

export function PickerStatus({
  loading, size = 14, className = "text-brand-700",
}: { loading: boolean; size?: number; className?: string }) {
  const done = useDoneFlash(loading);
  if (!loading && !done) return null;
  return loading
    ? <Loader2 size={size} strokeWidth={2.75} className={`animate-spin shrink-0 ${className}`} aria-label="جارٍ التحميل" />
    : <Check size={size} strokeWidth={3.25} className={`shrink-0 ${className}`} aria-label="تم التحميل" />;
}
