"use client";

export type ExportData = {
  siteId: string | null;
  siteName: string;
  shiftLabel: string;
  date: string;
  code: string;
  approvedAt?: string | null;
  submittedAt?: string | null;
  totalRequired: number;
  totalPresent: number;
  coverage: number;
  roles: { name: string; required: number; present: number }[];
  equipment: { name: string; contractual: number; available: number; damaged: boolean; note: string }[];
  clientLogo?: string | null;
  clientLogoRatio?: number;
};
