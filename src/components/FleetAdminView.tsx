"use client";

import { useState } from "react";
import { Driver, MaintenanceRecord, NotificationItem, Vehicle } from "@/lib/types";

interface Props {
  vehicles: Vehicle[];
  drivers: Driver[];
  maintenance: MaintenanceRecord[];
  notifications: NotificationItem[];
  roleHeader: Record<string, string>;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: "ok" | "err") => void;
}

export function FleetAdminView({ vehicles, drivers, maintenance, notifications, roleHeader, onRefresh, onNotify }: Props) {
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id || "veh-201");
  const [title, setTitle] = useState("Hydraulic liftgate inspection");
  const [severity, setSeverity] = useState<"ROUTINE" | "HIGH" | "CRITICAL">("ROUTINE");
  const [costUsd, setCostUsd] = useState(280);

  async function logMaintenance(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch("/api/fleet/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...roleHeader },
        body: JSON.stringify({ vehicleId, title, severity, costUsd: Number(costUsd) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to log maintenance");
      onNotify(`Maintenance logged (vehicle status: ${json.vehicleStatus})`);
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message, "err");
    }
  }

  async function replayDlq(notificationId: string) {
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...roleHeader },
        body: JSON.stringify({ action: "RETRY_DLQ", notificationId, simulateProviderOutage: false }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Replay failed");
      onNotify(`Replayed DLQ notification ${notificationId} -> SENT`);
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message, "err");
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-xs">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">Fleet Vehicles & Health</h3>
          <div className="space-y-2">
            {vehicles.map((v) => (
              <div key={v.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                <div>
                  <span className="font-bold text-slate-900">{v.code}</span>{" "}
                  <span className="text-slate-500">({v.plateNumber} • {v.type})</span>
                  <div className="text-[11px] text-slate-500">
                    Cap: {v.maxWeightKg}kg • Odometer: {v.odometerKm.toLocaleString()}km • Fuel/EV: {v.fuelOrBatteryPct}%
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-semibold ${
                    v.status === "MAINTENANCE"
                      ? "bg-rose-100 text-rose-800"
                      : v.status === "ON_ROUTE"
                      ? "bg-blue-100 text-blue-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {v.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={logMaintenance} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-xs space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Log Vehicle Maintenance</h3>
          <p className="text-slate-500">HIGH or CRITICAL severity automatically grounds the vehicle from dispatch.</p>
          <select
            value={vehicleId}
            onChange={(e) => setVehicleId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.code} ({v.status})
              </option>
            ))}
          </select>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
            required
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as "ROUTINE" | "HIGH" | "CRITICAL")}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            >
              <option value="ROUTINE">ROUTINE</option>
              <option value="HIGH">HIGH</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>
            <input
              type="number"
              value={costUsd}
              onChange={(e) => setCostUsd(Number(e.target.value))}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              min={0}
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-slate-900 px-3 py-2 font-semibold text-white hover:bg-slate-800"
          >
            Record Maintenance Ticket
          </button>
        </form>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-xs">
          <h3 className="mb-2 text-sm font-semibold text-slate-900">Driver Roster & Performance</h3>
          <div className="space-y-2">
            {drivers.map((d) => (
              <div key={d.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5">
                <div>
                  <div className="font-semibold text-slate-900">{d.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {d.licenseNumber} • {d.completedDeliveries} deliveries • {d.onTimeRatePct}% on-time
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">{d.status}</span>
              </div>
            ))}
          </div>
          <h4 className="mt-4 mb-2 text-xs font-semibold text-slate-700">Maintenance Log ({maintenance.length})</h4>
          <div className="space-y-1.5">
            {maintenance.map((m) => (
              <div key={m.id} className="flex justify-between rounded bg-slate-50 px-2.5 py-1.5">
                <span>{m.vehicleId}: {m.title} ({m.severity})</span>
                <span className="font-semibold">${m.costUsd}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-xs">
          <h3 className="mb-2 text-sm font-semibold text-slate-900">Notification Queue & Dead-Letter Recovery</h3>
          <div className="space-y-2">
            {notifications.map((n) => (
              <div key={n.id} className="rounded-lg border border-slate-200 p-2.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">[{n.channel}] {n.subject}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      n.status === "DEAD_LETTER" ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {n.status}
                  </span>
                </div>
                <div className="text-slate-500">To: {n.recipient} • Attempts: {n.attempts}</div>
                {n.lastError && <div className="text-rose-600">{n.lastError}</div>}
                {n.status === "DEAD_LETTER" && (
                  <button
                    type="button"
                    onClick={() => replayDlq(n.id)}
                    className="mt-1 rounded bg-amber-600 px-2.5 py-1 font-medium text-white hover:bg-amber-700"
                  >
                    Replay Dead-Letter Notification
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
