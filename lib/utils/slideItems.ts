export const PARA = "¶";
export const isPara = (s: string): boolean => s.startsWith(PARA);
export const paraText = (s: string): string => (s.startsWith(PARA) ? s.slice(PARA.length) : s);
export const pointNumber = (items: string[], start: number | undefined, i: number): number =>
  (start ?? 1) + items.slice(0, i).filter((x) => !isPara(x)).length;
