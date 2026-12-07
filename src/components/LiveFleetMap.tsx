"use client";

import { Shipment, Vehicle, WarehouseHub } from "@/lib/types";

interface Props {
  hubs: WarehouseHub[];
  vehicles: Vehicle[];
  shipments: Shipment[];
  selectedShipmentId: string | null;
  onSelectShipment: (id: string) => void;
}

// Northeast US corridor bounding box: lat 39.4..42.8, lng -75.6..-70.6
function project(lat: number, lng: number) {
  const x = ((lng - -75.8) / (-70.4 - -75.8)) * 680 + 40;
  const y = ((42.9 - lat) / (42.9 - 39.3)) * 310 + 25;
  return { x: Math.max(25, Math.min(735, x)), y: Math.max(20, Math.min(340, y)) };
}

export function LiveFleetMap({ hubs, vehicles, shipments, selectedShipmentId, onSelectShipment }: Props) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Live Corridor Telemetry Map (Simulated GPS)</h3>
          <p className="text-xs text-slate-500">
            Northeast Hubs (Philly, Newark, Boston), active route legs, and latest verified vehicle pins
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-800" /> Hub
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-blue-600" /> Active Vehicle
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" /> Delayed
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-rose-600" /> Maintenance
          </span>
        </div>
      </div>

      <svg viewBox="0 0 760 360" className="h-72 w-full rounded-lg border border-slate-100 bg-slate-950">
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1e293b" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="760" height="360" fill="url(#grid)" />

        {/* Corridor route lines */}
        {shipments.map((s) => {
          const hub = hubs.find((h) => h.id === s.originHubId);
          if (!hub) return null;
          const p1 = project(hub.lat, hub.lng);
          const p2 = project(s.destinationLat, s.destinationLng);
          const isSelected = s.id === selectedShipmentId;
          const stroke =
            s.status === "DELAYED"
              ? "#f59e0b"
              : s.status === "DELIVERED"
              ? "#10b981"
              : isSelected
              ? "#60a5fa"
              : "#38bdf8";
          return (
            <g key={s.id} onClick={() => onSelectShipment(s.id)} className="cursor-pointer">
              <line
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={stroke}
                strokeWidth={isSelected ? 3 : 1.75}
                strokeDasharray={s.status === "DELIVERED" ? undefined : "6 4"}
                opacity={isSelected ? 0.95 : 0.65}
              />
              <circle cx={p2.x} cy={p2.y} r={5} fill={stroke} opacity={0.85} />
              <text x={p2.x + 8} y={p2.y + 4} fill="#cbd5e1" fontSize="10">
                {s.trackingCode}
              </text>
            </g>
          );
        })}

        {/* Warehouse Hubs */}
        {hubs.map((h) => {
          const pt = project(h.lat, h.lng);
          return (
            <g key={h.id}>
              <rect x={pt.x - 7} y={pt.y - 7} width={14} height={14} rx={3} fill="#f8fafc" stroke="#0284c7" strokeWidth={2} />
              <text x={pt.x + 11} y={pt.y - 4} fill="#f8fafc" fontSize="11" fontWeight="600">
                {h.code}
              </text>
              <text x={pt.x + 11} y={pt.y + 9} fill="#94a3b8" fontSize="9">
                {h.city}
              </text>
            </g>
          );
        })}

        {/* Live Vehicle Pins */}
        {vehicles.map((v) => {
          const pt = project(v.currentLat, v.currentLng);
          const color =
            v.status === "MAINTENANCE"
              ? "#e11d48"
              : v.status === "ON_ROUTE"
              ? "#2563eb"
              : "#10b981";
          return (
            <g key={v.id}>
              <circle cx={pt.x} cy={pt.y} r={10} fill={color} opacity={0.25} />
              <circle cx={pt.x} cy={pt.y} r={5.5} fill={color} stroke="#ffffff" strokeWidth={1.5} />
              <text x={pt.x - 18} y={pt.y - 12} fill="#e2e8f0" fontSize="10" fontWeight="600">
                {v.code}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
