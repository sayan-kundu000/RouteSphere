"use client";

import { useState } from "react";
import { Driver, RouteOptimizationResult, Shipment, Vehicle, WarehouseHub } from "@/lib/types";
import { LiveFleetMap } from "./LiveFleetMap";

interface Props {
  shipments: Shipment[];
  vehicles: Vehicle[];
  drivers: Driver[];
  hubs: WarehouseHub[];
  roleHeader: Record<string, string>;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: "ok" | "err") => void;
}

const STATUS_BADGE: Record<string, string> = {
  CREATED: "bg-slate-100 text-slate-700",
  ASSIGNED: "bg-indigo-100 text-indigo-800",
  PICKED_UP: "bg-sky-100 text-sky-800",
  IN_TRANSIT: "bg-blue-100 text-blue-800",
  OUT_FOR_DELIVERY: "bg-cyan-100 text-cyan-800",
  DELAYED: "bg-amber-100 text-amber-800",
  DELIVERED: "bg-emerald-100 text-emerald-800",
  FAILED: "bg-rose-100 text-rose-800",
  CANCELLED: "bg-zinc-200 text-zinc-700",
};

export function DispatcherConsole({ shipments, vehicles, drivers, hubs, roleHeader, onRefresh, onNotify }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(shipments[0]?.id ?? null);
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [customerName, setCustomerName] = useState("Summit Fresh Markets");
  const [customerEmail, setCustomerEmail] = useState("ops@summitfresh.com");
  const [originHubId, setOriginHubId] = useState("hub-ny");
  const [destinationAddress, setDestinationAddress] = useState("400 Canal St, New York, NY");
  const [weightKg, setWeightKg] = useState(550);
  const [priority, setPriority] = useState<"STANDARD" | "EXPRESS" | "COLD_CHAIN">("EXPRESS");
  const [dispatchDriverId, setDispatchDriverId] = useState("drv-102");
  const [dispatchVehicleId, setDispatchVehicleId] = useState("veh-202");
  const [routeResult, setRouteResult] = useState<RouteOptimizationResult | null>(null);
  const [busy, setBusy] = useState(false);

  const visible = filterStatus === "ALL" ? shipments : shipments.filter((s) => s.status === filterStatus);
  const selected = shipments.find((s) => s.id === selectedId) || visible[0] || null;

  async function handleCreateShipment(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/shipments", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": `ui-${Date.now()}`, ...roleHeader },
        body: JSON.stringify({
          customerName,
          customerEmail,
          originHubId,
          destinationAddress,
          destinationLat: 40.722,
          destinationLng: -74.008,
          weightKg: Number(weightKg),
          volumeM3: 4.0,
          priority,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to create shipment");
      onNotify(`Created shipment ${json.data.trackingCode}`);
      setSelectedId(json.data.id);
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function handleDispatch() {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/shipments/${selected.id}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": `disp-${Date.now()}`, ...roleHeader },
        body: JSON.stringify({ driverId: dispatchDriverId, vehicleId: dispatchVehicleId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Dispatch failed");
      onNotify(`Dispatched ${selected.trackingCode} to ${dispatchDriverId} / ${dispatchVehicleId}`);
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function handleOptimizeRoute() {
    setBusy(true);
    try {
      const res = await fetch("/api/routes/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...roleHeader },
        body: JSON.stringify({
          originLat: 40.7128,
          originLng: -74.006,
          vehicleCapacityKg: 2500,
          startHour: 8,
          stops: [
            { id: "s1", label: "Brooklyn Navy Yard", lat: 40.702, lng: -73.971, demandKg: 520, windowStartHour: 8, windowEndHour: 11 },
            { id: "s2", label: "Princeton Depot", lat: 40.357, lng: -74.667, demandKg: 640, windowStartHour: 9, windowEndHour: 13 },
            { id: "s3", label: "Newark Port Bay 9", lat: 40.689, lng: -74.142, demandKg: 410, windowStartHour: 8, windowEndHour: 10 },
            { id: "s4", label: "Philadelphia Center", lat: 39.952, lng: -75.165, demandKg: 730, windowStartHour: 10, windowEndHour: 16 },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Route optimization failed");
      setRouteResult(json.data);
      onNotify(`Optimized 4 stops (${json.data.totalDistanceKm} km, feasible: ${json.data.feasible})`);
    } catch (err) {
      onNotify((err as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <LiveFleetMap
        hubs={hubs}
        vehicles={vehicles}
        shipments={shipments}
        selectedShipmentId={selected?.id ?? null}
        onSelectShipment={setSelectedId}
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Active Shipments & Dispatch Queue</h3>
            <div className="flex items-center gap-2">
              <select
                aria-label="Filter shipment status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="ALL">All Statuses</option>
                <option value="CREATED">CREATED</option>
                <option value="ASSIGNED">ASSIGNED</option>
                <option value="IN_TRANSIT">IN_TRANSIT</option>
                <option value="DELAYED">DELAYED</option>
                <option value="DELIVERED">DELIVERED</option>
              </select>
              <button
                type="button"
                onClick={handleOptimizeRoute}
                disabled={busy}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Run Route Optimizer
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Tracking</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Weight</th>
                  <th className="py-2 pr-3">Driver / Vehicle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => setSelectedId(s.id)}
                    className={`cursor-pointer transition ${selected?.id === s.id ? "bg-blue-50/70" : "hover:bg-slate-50"}`}
                  >
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{s.trackingCode}</td>
                    <td className="py-2.5 pr-3 text-slate-700">
                      <div>{s.customerName}</div>
                      <div className="text-[11px] text-slate-400">{s.destinationAddress}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE[s.status] || ""}`}>
                        {s.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">{s.weightKg} kg</td>
                    <td className="py-2.5 pr-3 text-slate-600">
                      {s.assignedDriverId || "Unassigned"} / {s.assignedVehicleId || "None"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selected && (
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  <span className="font-semibold text-slate-900">Selected: {selected.trackingCode}</span>
                  <span className="ml-2 text-slate-500">({selected.status})</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Select driver"
                    value={dispatchDriverId}
                    onChange={(e) => setDispatchDriverId(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.status})
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Select vehicle"
                    value={dispatchVehicleId}
                    onChange={(e) => setDispatchVehicleId(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.code} ({v.maxWeightKg}kg - {v.status})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleDispatch}
                    disabled={busy}
                    className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    Dispatch Selected
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <form onSubmit={handleCreateShipment} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Create Shipment Order</h3>
          <div>
            <label className="block text-xs font-medium text-slate-600">Customer Name</label>
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Customer Email</label>
            <input
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-600">Origin Hub</label>
              <select
                value={originHubId}
                onChange={(e) => setOriginHubId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
              >
                {hubs.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.code}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Weight (kg)</label>
              <input
                type="number"
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                min={1}
                required
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Destination Address</label>
            <input
              value={destinationAddress}
              onChange={(e) => setDestinationAddress(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Priority Tier</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as "STANDARD" | "EXPRESS" | "COLD_CHAIN")}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
            >
              <option value="STANDARD">STANDARD</option>
              <option value="EXPRESS">EXPRESS</option>
              <option value="COLD_CHAIN">COLD_CHAIN</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            Create Shipment Order
          </button>
        </form>
      </div>

      {routeResult && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold text-slate-900">Route Optimization Plan ({routeResult.algorithm})</h4>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800">
              {routeResult.totalDistanceKm} km • {routeResult.estimatedMinutes} mins • {routeResult.utilizationPct}% load
            </span>
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {routeResult.orderedStops.map((st) => (
              <div key={st.id} className="rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="font-semibold text-slate-900">
                  #{st.sequence} {st.label}
                </div>
                <div className="text-slate-500">
                  Leg: {st.legDistanceKm} km • ETA {st.etaHour}h • {st.demandKg} kg
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
