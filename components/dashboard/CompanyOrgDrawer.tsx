"use client";

import { useState,type ReactNode } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { X,Share2 } from "lucide-react";
import { CLIENT_COLORS } from "@/lib/utils/clientColors";

const OrgTreeShareModal = dynamic(() => import("./OrgTreeShareModal"), { ssr: false });

type Role = { name: string; order: number; required: number; present: number };
type OrgSite = { id: string; name: string; health: number; roles: Role[] };
export type OrgTree = { client: string; sites: OrgSite[] }[];

const GROUP_COLORS = CLIENT_COLORS;

const requiredOf = (s: OrgSite) => s.roles.reduce((sum, r) => sum + r.required, 0);

const splitName = (name: string) => name.replace(/\s+-\s+/, "\n");

function SiteBox({
  site, color, size, onSelect,
}: {
  site: OrgSite; color: string; size: number; onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="w-full min-w-0 rounded-lg border px-1 py-2 text-center active:scale-95 transition-transform"
      style={{ borderColor: `${color}99` }}
    >
      <p
        dir="auto"
        className="font-extrabold text-white leading-tight whitespace-pre-line"
        style={{ fontSize: size, overflowWrap: "anywhere" }}
      >
        {splitName(site.name)}
      </p>
      <p className="font-bold mt-1 leading-none" style={{ color, fontSize: Math.max(size, 8.5) }}>
        {site.roles.length ? requiredOf(site) : "—"}
      </p>
    </button>
  );
}

const MAX_PER_ROW = 5;
const TRUNK = 8;

function SiteRow({
  sites, color, dropX, onSelect,
}: {
  sites: OrgSite[]; color: string; dropX: number; onSelect: (id: string) => void;
}) {
  const m = sites.length;
  const rowsN = Math.ceil(m / MAX_PER_ROW);
  const per = Math.ceil(m / rowsN);
  const size = per >= 5 ? 9 : per === 4 ? 9.5 : 11;
  const chunks = Array.from({ length: rowsN }, (_, r) => sites.slice(r * per, (r + 1) * per));
  return (
    <div>
      {chunks.map((chunk, r) => {
        const last = r === rowsN - 1;
        const multi = rowsN > 1;
        const lo = multi ? 0 : Math.min(r === 0 ? dropX : 1, 0.5 / per);
        const hi = Math.max(r === 0 ? dropX : 0, (chunk.length - 0.5) / per);
        return (
          <div key={r} className={`relative ${last ? "" : "pb-6"}`}>
            <span
              className="absolute top-0 h-px"
              style={{
                left: multi ? `-${TRUNK}px` : `${lo * 100}%`,
                right: `${(1 - hi) * 100}%`,
                background: color,
              }}
              aria-hidden="true"
            />
            {multi && !last && (
              <span className="absolute top-0 bottom-0 w-px" style={{ left: `-${TRUNK}px`, background: color }} aria-hidden="true" />
            )}
            <div className="grid" style={{ gridTemplateColumns: `repeat(${per}, minmax(0, 1fr))` }}>
              {chunk.map((st) => (
                <div key={st.id} className="relative pt-6 min-w-0" style={{ paddingLeft: 6, paddingRight: 6 }}>
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-px h-6" style={{ background: color }} aria-hidden="true" />
                  <SiteBox site={st} color={color} size={size} onSelect={() => onSelect(st.id)} />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PassLine({ color, col }: { color: string; col?: number }) {
  return (
    <div className="flex justify-center" style={col ? { gridColumn: col, gridRow: 1 } : undefined}>
      <span className="block w-px self-stretch" style={{ background: color }} aria-hidden="true" />
    </div>
  );
}

export default function CompanyOrgDrawer({
  tree, onClose, onSiteOpen,
}: {
  tree: OrgTree; onClose: () => void; onSiteOpen: (siteId: string, siteName: string) => void;
}) {
  const [shareOpen, setShareOpen] = useState(false);
  const totalSites = tree.reduce((n, c) => n + c.sites.length, 0);
  const n = tree.length;
  const gridCols = { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` };
  const colorOf = (i: number) => GROUP_COLORS[i % GROUP_COLORS.length];

  const singles = tree.map((c, i) => ({ c, i })).filter((x) => x.c.sites.length === 1);
  const multis = tree.map((c, i) => ({ c, i })).filter((x) => x.c.sites.length > 1)
    .sort((a, b) => a.c.sites.length - b.c.sites.length || a.i - b.i);

  const open = (id: string) => {
    const hit = tree.flatMap((c) => c.sites).find((st) => st.id === id);
    if (hit) onSiteOpen(hit.id, hit.name);
  };

  const bands: ReactNode[] = [];

  if (singles.length > 0) {
    bands.push(
      <div key="singles" className="grid" style={gridCols}>
        {tree.map((c, i) => {
          const color = colorOf(i);
          if (c.sites.length === 1) {
            return (
              <div key={c.client} className="flex flex-col items-center px-[3px] pb-6 min-w-0">
                <span className="block w-px h-6" style={{ background: color }} aria-hidden="true" />
                <SiteBox site={c.sites[0]} color={color} size={11} onSelect={() => open(c.sites[0].id)} />
              </div>
            );
          }
          return c.sites.length > 1 ? <PassLine key={c.client} color={color} /> : <div key={c.client} />;
        })}
      </div>,
    );
  }

  multis.forEach((mc, j) => {
    const later = multis.slice(j + 1);
    const passCols = later.map((x) => x.i);
    let s = passCols.length ? Math.max(...passCols) + 1 : 0;
    if (s > n - 1) s = 0;
    const e = n - 1;
    const color = colorOf(mc.i);
    const dropX = (mc.i + 0.5 - s) / (e - s + 1);
        bands.push(
      <div key={mc.c.client} className="grid" style={gridCols}>
        {tree.map((c, i) => {
          if (i < s) {
            const pass = later.find((x) => x.i === i);
            return pass ? <PassLine key={c.client} color={colorOf(i)} col={i + 1} />
              : <div key={c.client} style={{ gridColumn: i + 1, gridRow: 1 }} />;
          }
          return null;
        })}
        <div className={j < multis.length - 1 ? "pb-6" : ""} style={{ gridColumn: `${s + 1} / ${e + 2}`, gridRow: 1 }}>
          <SiteRow sites={mc.c.sites} color={color} dropX={dropX} onSelect={open} />
        </div>
      </div>,
    );
  });

  return createPortal(
    <div className="fixed inset-0 z-[75] flex flex-col" dir="rtl" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative w-full h-full flex flex-col bg-brand-900" onClick={(e) => e.stopPropagation()}>
        <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-white/10">
          <p className="text-[15px] font-extrabold text-white" dir="ltr">Eltizam Egypt Org. Security Structure</p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShareOpen(true)}
              aria-label="مشاركة كصورة واتساب"
              className="w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 active:scale-90 transition-all"
            >
              <Share2 size={15} />
            </button>
            <button
              onClick={onClose}
              aria-label="إغلاق"
              className="w-9 h-9 rounded-full bg-red-600 text-white flex items-center justify-center hover:bg-red-700 active:scale-90 transition-all"
            >
              <X size={16} strokeWidth={3} />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-4" dir="ltr">
          <div className="flex flex-col items-center">
            <div
              className="shrink-0 rounded-xl px-4 py-2 text-center bg-gradient-to-b from-brand-sky/25 to-brand-lime/15 border border-white/20"
              style={{ minWidth: 110 }}
            >
              <p className="text-[11px] font-extrabold text-white leading-tight">Eltizam Egypt</p>
              <p className="text-[9px] font-bold mt-0.5 text-white/45">{totalSites} sites</p>
            </div>
            <span className="block w-px h-6 bg-white/25" aria-hidden="true" />
          </div>

          <div className="grid w-full" style={gridCols}>
            {tree.map((c, i) => {
              const color = colorOf(i);
              const first = i === 0, last = i === n - 1, single = n === 1;
              return (
                <div key={c.client} className="relative px-[3px] pt-6 min-w-0 flex flex-col">
                  {!single && (
                    <span
                      className="absolute top-0 h-px bg-white/25"
                      style={{ left: first ? "50%" : 0, right: last ? "50%" : 0 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-px h-6 bg-white/25" aria-hidden="true" />
                  <div
                    className="flex-1 flex flex-col justify-center rounded-xl px-1 py-2.5 text-center border"
                    style={{ borderColor: `${color}AA` }}
                  >
                    <p dir="auto" className="text-[10.5px] font-extrabold text-white leading-tight break-words">{c.client}</p>
                    <p className="text-[9.5px] font-bold mt-1" style={{ color }}>
                      {c.sites.length} {c.sites.length === 1 ? "site" : "sites"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {bands}

        </div>
      </div>

      {shareOpen && <OrgTreeShareModal tree={tree} onClose={() => setShareOpen(false)} />}
    </div>,
    document.body
  );
}
