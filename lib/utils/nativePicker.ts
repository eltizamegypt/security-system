export function openNativePicker(input: HTMLInputElement | null) {
  if (!input || typeof input.showPicker !== "function") return;
  const isIOS =
    /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isIOS) return;
  try { input.showPicker(); } catch {  }
}
