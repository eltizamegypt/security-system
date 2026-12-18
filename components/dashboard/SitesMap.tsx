"use client";

import { useMemo,useEffect } from "react";
import L from "leaflet";
import { MapContainer,TileLayer,CircleMarker,Marker,Tooltip,Popup,useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

export type MapSite = {
  id: string;
  name: string;
  client: string | null;
  lat: number;
  lng: number;
  contracted: number;
  photos: string[];
  logo: string | null;
  logoWhite?: boolean;
};

const PALETTE = ["#7EC6EE", "#CEDA51", "#F59E0B", "#a78bfa", "#34d399", "#f472b6"];

function radiusFor(contracted: number): number {
  const r = 5 + Math.sqrt(Math.max(0, contracted)) * 0.9;
  return Math.max(6, Math.min(15, r));
}

const LABEL_W = 48, CHIP_H = 24, GAP = 9, DOT = 6;
function logoIcon(logo: string, white = true): L.DivIcon {
  const totalH = CHIP_H + GAP + DOT;
  return L.divIcon({
    className: "",
    html: `
      <div style="position:relative;width:${LABEL_W}px;height:${totalH}px;overflow:visible;">
        <div style="position:absolute;top:0;left:50%;transform:translateX(-50%);height:${CHIP_H}px;padding:0 5px;border-radius:6px;background:#13182B;border:1.25px solid #ffffff;box-shadow:0 2px 5px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;white-space:nowrap;">
          <img src="${logo}" alt="" style="height:${CHIP_H - 8}px;width:auto;object-fit:contain;${white ? "" : "filter:brightness(0) invert(1);"}" />
        </div>
        <div style="position:absolute;bottom:0;left:50%;width:${DOT}px;height:${DOT}px;border-radius:50%;background:#ffffff;border:1.25px solid #13182B;transform:translateX(-50%);"></div>
      </div>`,
    iconSize: [LABEL_W, totalH],
    iconAnchor: [LABEL_W / 2, totalH],
  });
}

function FitBounds({ sites }: { sites: MapSite[] }) {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 60);
    return () => clearTimeout(t);
  }, [map]);
  useEffect(() => {
    if (sites.length === 0) return;
    if (sites.length === 1) {
      map.setView([sites[0].lat, sites[0].lng], 9);
      return;
    }
    const lats = sites.map((s) => s.lat);
    const lngs = sites.map((s) => s.lng);
    map.fitBounds(
      [
        [Math.min(...lats), Math.min(...lngs)],
        [Math.max(...lats), Math.max(...lngs)],
      ],
      { padding: [12, 12], maxZoom: 11 },
    );
  }, [map, sites]);
  return null;
}

export default function SitesMap({ sites }: { sites: MapSite[] }) {
  const ordered = useMemo(() => {
    const colors: Record<string, string> = {};
    const byClient: Record<string, MapSite[]> = {};
    sites.forEach((s) => {
      const c = s.client ?? "No client";
      (byClient[c] ||= []).push(s);
    });
    const clientNames = Object.keys(byClient).sort((a, b) => byClient[b].length - byClient[a].length);
    clientNames.forEach((n, i) => (colors[n] = PALETTE[i % PALETTE.length]));
    const ord: (MapSite & { num: number; color: string })[] = [];
    clientNames.forEach((c) => {
      byClient[c]
        .slice()
        .sort((a, b) => b.contracted - a.contracted)
        .forEach((s) => ord.push({ ...s, num: ord.length + 1, color: colors[c] }));
    });
    return ord;
  }, [sites]);

  if (sites.length === 0) {
    return (
      <div className="rounded-2xl bg-white/[0.05] p-3">
        <p className="text-[11px] font-bold text-white/50 mb-1">Site distribution</p>
        <p className="text-[10px] text-white/35">No sites have coordinates yet</p>
      </div>
    );
  }

  const center: [number, number] = [ordered[0].lat, ordered[0].lng];

  return (
    <div className="rounded-2xl bg-white/[0.05] p-3">
      <p className="text-[11px] font-bold text-white/50 mb-2">Site distribution</p>
      <style>{`
        .sites-map .leaflet-tile { opacity: 1 !important; }
        .sites-map .leaflet-bar a {
          background:#13182B; color:#CEDA51; border-color:rgba(255,255,255,0.12);
        }
        .sites-map .leaflet-bar a:hover { background:#1c2340; }
        .sites-map .site-num {
          background:transparent; border:none; box-shadow:none; padding:0; margin:0;
          color:#fff; font-size:9px; font-weight:800; text-shadow:0 1px 2px rgba(0,0,0,0.9);
        }
        .sites-map .site-num:before { display:none; }
        .sites-map .leaflet-popup-content-wrapper, .sites-map .leaflet-popup-tip {
          background:#13182B; color:#fff; box-shadow:0 6px 20px rgba(0,0,0,0.5);
        }
        .sites-map .leaflet-popup-content { margin:8px 12px; }
        .sites-map a.leaflet-popup-close-button { color:rgba(255,255,255,0.6); }
      `}</style>
      <div className="sites-map relative isolate z-0 rounded-xl overflow-hidden" style={{ height: 280, background: "#18314e" }}>
        <MapContainer
          center={center}
          zoom={7}
          scrollWheelZoom={false}
          zoomControl={true}
          attributionControl={false}
          fadeAnimation={false}
          style={{ height: "100%", width: "100%", background: "#18314e" }}
        >
          <TileLayer
            url="https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
            maxZoom={16}
          />
          <TileLayer
            url="https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
            maxZoom={16}
          />
          <FitBounds sites={ordered} />
          {ordered.map((s) => {
            const popup = (
              <Popup minWidth={s.photos.length > 0 ? 200 : undefined}>
                <span style={{ fontSize: 11 }}>
                  <strong>{s.num}. {s.name}</strong>
                  {s.photos.length > 0 && (
                    <div style={{ display: "flex", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
                      {s.photos.slice(0, 4).map((url, i) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={i} src={url} alt="" style={{ width: 84, height: 84, objectFit: "cover", borderRadius: 6 }} />
                      ))}
                    </div>
                  )}
                </span>
              </Popup>
            );
            return s.logo ? (
              <Marker key={s.id} position={[s.lat, s.lng]} icon={logoIcon(s.logo, s.logoWhite ?? true)}>
                {popup}
              </Marker>
            ) : (
              <CircleMarker
                key={s.id}
                center={[s.lat, s.lng]}
                radius={radiusFor(s.contracted)}
                pathOptions={{ color: "#ffffff", weight: 1.25, fillColor: s.color, fillOpacity: 0.7 }}
              >
                <Tooltip permanent direction="center" className="site-num" opacity={1}>
                  {s.num}
                </Tooltip>
                {popup}
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>
    </div>
  );
}
