export const SYS_PREFIX = "sys_";

export function isSysField(fieldKey: string | null | undefined): boolean {
  return !!fieldKey && fieldKey.startsWith(SYS_PREFIX);
}

export type SysBindingKind =
  | "seq"
  | "hour"
  | "day"
  | "zone"
  | "building"
  | "unit"
  | "description"
  | "responsibility"
  | "action"
  | "reporter"
  | "receiver"
  | "photos"
  | "status"
  | "blank";

export const SYS_BINDING: Record<string, SysBindingKind> = {
  sys_seq: "seq",
  sys_hour: "hour",
  sys_day: "day",
  sys_zone: "zone",
  sys_building: "building",
  sys_unit: "unit",
  sys_description: "description",
  sys_responsibility: "responsibility",
  sys_action: "action",
  sys_reporter: "reporter",
  sys_receiver: "receiver",
  sys_photos: "photos",
  sys_status: "status",
  sys_end_time: "blank",
  sys_notes: "blank",
};

export function sysBinding(fieldKey: string): SysBindingKind | null {
  return SYS_BINDING[fieldKey] ?? (isSysField(fieldKey) ? "blank" : null);
}

export const SYS_COL_WIDTH: Record<string, number> = {
  sys_seq: 8,
  sys_zone: 22,
  sys_building: 14,
  sys_unit: 14,
  sys_description: 40,
  sys_action: 30,
  sys_notes: 24,
};

export const CUSTOM_COL_WIDTH = 20;

export const PHOTO_SUBCOL_WIDTH = 15;
