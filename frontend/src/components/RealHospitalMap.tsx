"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Crosshair, MapPin, Maximize2, Minimize2, Minus, Navigation, Plus } from "lucide-react";
import { escapeHtml, safeCoord, sanitizeHexColor } from "@/lib/sanitize";
import type { HospitalRecommendation } from "@/types/audit";

interface RealHospitalMapProps {
  centerLat: number;
  centerLon: number;
  locationLabel: string;
  source: "live_osm" | "live_osm_plus_curated" | "curated_directory";
  hospitals: HospitalRecommendation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  lang: "en" | "hi";
}

function shortTag(h: HospitalRecommendation): string {
  if (h.pmjay_empaneled) return "PM-JAY";
  const m = h.costs.opd_fee.match(/₹[\d,]+/);
  return m ? m[0] : "OPD";
}

export function RealHospitalMap({
  centerLat,
  centerLon,
  locationLabel,
  source,
  hospitals,
  selectedId,
  onSelect,
  lang,
}: RealHospitalMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const [mapStyle, setMapStyle] = useState<"streets" | "satellite">("streets");
  const [mapExpanded, setMapExpanded] = useState(false);

  // Lock body scroll and force Leaflet to redraw tiles cleanly on fullscreen / style toggle
  useEffect(() => {
    if (typeof document === "undefined") return;
    const prevOverflow = document.body.style.overflow;
    if (mapExpanded) {
      document.body.style.overflow = "hidden";
    }

    const redraw = () => {
      const map = mapRef.current;
      if (!map) return;
      map.invalidateSize({ animate: false });
      tileLayerRef.current?.redraw();
    };

    const rafId = requestAnimationFrame(redraw);
    const t1 = setTimeout(redraw, 120);
    const t2 = setTimeout(redraw, 320);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(t1);
      clearTimeout(t2);
      document.body.style.overflow = prevOverflow;
    };
  }, [mapExpanded, mapStyle]);

  const selectedHospital =
    hospitals.find((h) => h.id === selectedId) || hospitals[0] || null;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [centerLat, centerLon],
      zoom: 13,
      zoomControl: false,
      attributionControl: true,
    });

    const initialLayer = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }
    ).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    tileLayerRef.current = initialLayer;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap between free keyless OpenStreetMap Streets & Esri Satellite tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const nextLayer =
      mapStyle === "satellite"
        ? L.tileLayer(
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            {
              attribution: "Tiles &copy; Esri",
              maxZoom: 19,
            }
          )
        : L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: "&copy; OpenStreetMap contributors",
            maxZoom: 19,
          });

    nextLayer.addTo(map);
    nextLayer.bringToBack();
    tileLayerRef.current = nextLayer;
  }, [mapStyle]);

  // Update markers, user pin, and route line whenever location/hospitals/selection change
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // User location minimalist cartoonic pin
    const youIcon = L.divIcon({
      className: "claimshield-div-icon",
      iconSize: [44, 44],
      iconAnchor: [22, 22],
      html: `
        <div style="position:relative;display:flex;align-items:center;justify-content:center;width:44px;height:44px;">
          <span style="position:absolute;width:40px;height:40px;border-radius:9999px;background:rgba(56,189,248,0.35);"></span>
          <span style="position:relative;display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:#38BDF8;border:2.5px solid #18181b;box-shadow:2px 2px 0 #18181b;font-size:10px;font-weight:800;color:#18181b;">
            ${lang === "hi" ? "आप" : "YOU"}
          </span>
        </div>
      `,
    });
    L.marker([centerLat, centerLon], { icon: youIcon, zIndexOffset: 500 }).addTo(
      group
    );

    const boundsPts: L.LatLngExpression[] = [[centerLat, centerLon]];

    hospitals.forEach((h) => {
      const isSelected = selectedHospital?.id === h.id;
      boundsPts.push([h.latitude, h.longitude]);

      const pillBg = isSelected
        ? "#FDE047"
        : h.pmjay_empaneled
          ? "#A7F3D0"
          : "#FFFFFF";
      const safeName = escapeHtml(h.name);
      const tag = escapeHtml(shortTag(h));
      const safeThemeColor = sanitizeHexColor(h.theme_color);

      const pinIcon = L.divIcon({
        className: "claimshield-div-icon",
        iconSize: [140, 64],
        iconAnchor: [70, 50],
        html: `
          <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;transform:${
            isSelected ? "scale(1.1)" : "scale(1)"
          };transition:transform 140ms ease;">
            <span style="padding:1px 7px;border-radius:9999px;border:2px solid #18181b;background:${pillBg};box-shadow:2px 2px 0 #18181b;font-size:10px;font-weight:800;color:#18181b;white-space:nowrap;">
              ${tag}
            </span>
            <div style="margin-top:2px;width:32px;height:32px;border-radius:10px;border:2px solid #18181b;background:#ffffff;box-shadow:2.5px 2.5px 0 #18181b;overflow:hidden;display:flex;flex-direction:column;${
              isSelected ? "outline:3px solid #FDE047;" : ""
            }">
              <div style="height:7px;width:100%;background:${safeThemeColor};border-bottom:1.5px solid #18181b;"></div>
              <div style="flex:1;display:flex;align-items:center;justify-content:center;color:#E11D48;font-weight:900;font-size:14px;line-height:1;">+</div>
            </div>
            ${
              isSelected
                ? `<span style="margin-top:3px;max-width:148px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:1px 7px;border-radius:8px;border:1.5px solid #18181b;background:#18181b;color:#ffffff;font-size:10px;font-weight:700;">${safeName}</span>`
                : ""
            }
          </div>
        `,
      });

      const marker = L.marker([h.latitude, h.longitude], {
        icon: pinIcon,
        zIndexOffset: isSelected ? 1000 : 100,
      });
      marker.on("click", () => onSelectRef.current(h.id));
      marker.addTo(group);
    });

    // Dashed route polyline from user to selected hospital
    if (selectedHospital) {
      L.polyline(
        [
          [centerLat, centerLon],
          [selectedHospital.latitude, selectedHospital.longitude],
        ],
        {
          color: "#E11D48",
          weight: 4,
          opacity: 0.85,
          dashArray: "8, 8",
        }
      ).addTo(group);
    }

    if (boundsPts.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPts), {
        padding: [42, 42],
        maxZoom: 14,
      });
    } else {
      map.setView([centerLat, centerLon], 13);
    }
  }, [centerLat, centerLon, hospitals, lang, selectedHospital]);

  const safeCenterLat = safeCoord(centerLat, 19.9975);
  const safeCenterLon = safeCoord(centerLon, 73.7898);
  const googleDirUrl = selectedHospital
    ? `https://www.google.com/maps/dir/?api=1&origin=${safeCenterLat},${safeCenterLon}&destination=${safeCoord(selectedHospital.latitude, safeCenterLat)},${safeCoord(selectedHospital.longitude, safeCenterLon)}&travelmode=driving`
    : `https://www.google.com/maps/search/?api=1&query=${safeCenterLat},${safeCenterLon}`;

  return (
    <div
      className={
        mapExpanded
          ? "fixed inset-0 z-[100] flex flex-col overflow-hidden bg-white"
          : "comic-surface flex flex-col overflow-hidden bg-white"
      }
    >
      {/* Real Location Header */}
      <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-[#FAF9F7] px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-zinc-900 bg-sky-200 text-zinc-900">
            <MapPin className="h-3.5 w-3.5" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-zinc-900">{locationLabel}</p>
            <p className="truncate text-[11px] text-zinc-600">
              {source === "curated_directory"
                ? lang === "hi"
                  ? "सत्यापित क्षेत्रीय अस्पताल सूची"
                  : "Verified regional hospitals"
                : lang === "hi"
                  ? "लाइव वास्तविक सड़क मानचित्र"
                  : "Live real street & hospital data"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Streets / Satellite Switcher (both free, keyless) */}
          <div className="inline-flex shrink-0 whitespace-nowrap rounded-lg border-2 border-zinc-900 bg-white p-0.5 text-[11px] font-bold shadow-[2px_2px_0px_#18181b]">
            <button
              type="button"
              onClick={() => setMapStyle("streets")}
              className={`whitespace-nowrap rounded-md px-2 py-0.5 transition-colors ${
                mapStyle === "streets"
                  ? "bg-amber-200 text-zinc-900"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              {lang === "hi" ? "सड़क" : "Streets"}
            </button>
            <button
              type="button"
              onClick={() => setMapStyle("satellite")}
              className={`whitespace-nowrap rounded-md px-2 py-0.5 transition-colors ${
                mapStyle === "satellite"
                  ? "bg-amber-200 text-zinc-900"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              {lang === "hi" ? "सैटेलाइट" : "Satellite"}
            </button>
          </div>

          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            aria-label="Zoom out"
            className="comic-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-zinc-900"
          >
            <Minus className="h-3.5 w-3.5" strokeWidth={2.4} />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.setView([centerLat, centerLon], 13)}
            aria-label="Recenter on my location"
            className="comic-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-zinc-900"
          >
            <Crosshair className="h-3.5 w-3.5" strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            aria-label="Zoom in"
            className="comic-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-zinc-900"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
          </button>
          <button
            type="button"
            onClick={() => setMapExpanded((v) => !v)}
            aria-label={mapExpanded ? "Exit fullscreen map" : "Expand map"}
            className={`comic-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-900 ${
              mapExpanded ? "bg-amber-200" : "bg-white"
            }`}
          >
            {mapExpanded ? (
              <Minimize2 className="h-3.5 w-3.5" strokeWidth={2.2} />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" strokeWidth={2.2} />
            )}
          </button>
        </div>
      </div>

      {/* Real Interactive Leaflet Map (strictly clipped & isolated) */}
      <div
        className={`relative z-0 w-full overflow-hidden ${
          mapExpanded ? "min-h-0 flex-1" : "h-[340px] sm:h-[430px] lg:h-[490px]"
        }`}
      >
        <div
          ref={containerRef}
          className="claimshield-leaflet-container h-full w-full"
        />
      </div>

      {/* Selected Hospital Google Maps Action Bar */}
      {selectedHospital && (
        <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-3 border-t-2 border-zinc-900 bg-[#FAF9F7] px-3 py-3 text-xs sm:px-4">
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold text-zinc-900">
              {selectedHospital.name}
            </p>
            <p className="truncate text-[11px] text-zinc-600">
              {selectedHospital.distance_km} km · ~{selectedHospital.eta_minutes} min ·{" "}
              {selectedHospital.address}
            </p>
          </div>
          <a
            href={googleDirUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="comic-btn inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-200 px-3.5 py-1.5 text-xs font-bold text-zinc-900 hover:bg-amber-300"
          >
            <Navigation className="h-3.5 w-3.5" strokeWidth={2.2} />
            {lang === "hi" ? "Google Maps रास्ता" : "Google Maps Directions"}
          </a>
        </div>
      )}
    </div>
  );
}
