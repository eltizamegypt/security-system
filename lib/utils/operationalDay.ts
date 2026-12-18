export type ShiftCode = "day" | "night";

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getOperationalContext(now: Date = new Date()): { shift: ShiftCode; date: string } {
  const hour = now.getHours();
  if (hour < 8) {
    const prevDay = new Date(now);
    prevDay.setDate(prevDay.getDate() - 1);
    return { shift: "night", date: toLocalDateStr(prevDay) };
  }
  if (hour < 20) {
    return { shift: "day", date: toLocalDateStr(now) };
  }
  return { shift: "night", date: toLocalDateStr(now) };
}

export function operationalToday(now: Date = new Date()): string {
  return getOperationalContext(now).date;
}

export function entryTimeForOperationalDate(operationalDate: string, now: Date = new Date()): string {
  const [y, m, d] = operationalDate.split("-").map(Number);
  return new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds()).toISOString();
}
