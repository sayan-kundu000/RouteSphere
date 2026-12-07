"use client";

import { useQuery } from "@tanstack/react-query";
import { Truck, ShieldCheck, Warehouse, UserCheck, Package, Activity } from "lucide-react";
import { useState } from "react";
import { Driver, MaintenanceRecord, NotificationItem, Shipment, UserRole, Vehicle, WarehouseHub } from "@/lib/types";
import { ApiDocsAndOpsView } from "./ApiDocsAndOpsView";
import { CustomerTracker } from "./CustomerTracker";
import { DispatcherConsole } from "./DispatcherConsole";
import { DriverTaskView } from "./DriverTaskView";
import { FleetAdminView } from "./FleetAdminView";
import { WarehouseDashboard } from "./WarehouseDashboard";

type TabId = "dispatcher" | "driver" | "warehouse" | "customer" | "fleet" | "ops";

const ROLE_OPTIONS: Array<{ role: UserRole; label: string; defaultTab: TabId }> = [
  { role: "dispatcher", label: "Dispatcher (Elena)", defaultTab: "dispatcher" },
  { role: "driver", label: "Driver (Marcus)", defaultTab: "driver" },
  { role: "warehouse_operator", label: "Warehouse (Priya)", defaultTab: "warehouse" },
  { role: "customer", label: "Customer (Jordan)", defaultTab: "customer" },
  { role: "fleet_admin", label: "Fleet Admin (Vikram)", defaultTab: "fleet" },
];

export function RouteSphereApp() {
  const [role, setRole] = useState<UserRole>("dispatcher");
  const [tab, setTab] = useState<TabId>("dispatcher");
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "err" } | null>(null);

  const roleHeader = { "x-demo-role": role };

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["overview", role],
    queryFn: async () => {
      const res = await fetch("/api/overview", { headers: roleHeader });
      if (!res.ok) throw new Error("Failed to load overview");
      const json = await res.json();
      return json.data as {
        kpis: Record<string, number>;
        shipments: Shipment[];
        hubs: WarehouseHub[];
        vehicles: Vehicle[];
        drivers: Driver[];
        maintenance: MaintenanceRecord[];
        notifications: NotificationItem[];
      };
    },
  });

  function notify(msg: string, tone: "ok" | "err" = "ok") {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 5000);
  }

  function handleRoleChange(nextRole: UserRole) {
    setRole(nextRole);
    const found = ROLE_OPTIONS.find((r) => r.role === nextRole);
    if (found) setTab(found.defaultTab);
  }

  const kpis = data?.kpis;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-slate-950 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight">RouteSphere</h1>
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                  v1.0 • Live Logistics Platform
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Fleet, Shipment, Dispatch &amp; Real-Time Delivery Tracking Platform
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">Active Role:</span>
            <select
              aria-label="Switch active role"
              value={role}
              onChange={(e) => handleRoleChange(e.target.value as UserRole)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-white"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.role} value={r.role}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 space-y-5">
        {toast && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-2.5 text-xs font-medium shadow-sm ${
              toast.tone === "err"
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {toast.msg}
          </div>
        )}

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Visible Shipments", val: kpis?.totalShipments ?? "—", icon: Package },
            { label: "Active In-Flight", val: kpis?.activeShipments ?? "—", icon: Truck },
            { label: "On-Time SLA", val: kpis ? `${kpis.onTimeRatePct}%` : "—", icon: ShieldCheck },
            { label: "Delayed Alerts", val: kpis?.delayedShipments ?? "—", icon: Activity },
            { label: "DLQ Alerts", val: kpis?.dlqNotifications ?? "—", icon: Warehouse },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{card.label}</span>
                  <Icon className="h-4 w-4 text-blue-600" />
                </div>
                <div className="mt-1 text-xl font-bold text-slate-900">{card.val}</div>
              </div>
            );
          })}
        </section>

        <nav aria-label="Workspace modules" className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            { id: "dispatcher" as TabId, label: "Dispatcher Console", icon: Truck },
            { id: "driver" as TabId, label: "Driver Tasks & GPS", icon: UserCheck },
            { id: "warehouse" as TabId, label: "Warehouse & Labels", icon: Warehouse },
            { id: "customer" as TabId, label: "Customer Tracking", icon: Package },
            { id: "fleet" as TabId, label: "Fleet & Maintenance", icon: ShieldCheck },
            { id: "ops" as TabId, label: "API Docs & Incident RCA", icon: Activity },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  tab === item.id
                    ? "bg-blue-600 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {isLoading || !data ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            Loading RouteSphere logistics telemetry...
          </div>
        ) : (
          <>
            {tab === "dispatcher" && (
              <DispatcherConsole
                shipments={data.shipments}
                vehicles={data.vehicles}
                drivers={data.drivers}
                hubs={data.hubs}
                roleHeader={roleHeader}
                onRefresh={() => refetch()}
                onNotify={notify}
              />
            )}
            {tab === "driver" && (
              <DriverTaskView
                shipments={data.shipments}
                roleHeader={roleHeader}
                onRefresh={() => refetch()}
                onNotify={notify}
              />
            )}
            {tab === "warehouse" && (
              <WarehouseDashboard
                hubs={data.hubs}
                shipments={data.shipments}
                roleHeader={roleHeader}
                onRefresh={() => refetch()}
                onNotify={notify}
              />
            )}
            {tab === "customer" && <CustomerTracker />}
            {tab === "fleet" && (
              <FleetAdminView
                vehicles={data.vehicles}
                drivers={data.drivers}
                maintenance={data.maintenance}
                notifications={data.notifications}
                roleHeader={roleHeader}
                onRefresh={() => refetch()}
                onNotify={notify}
              />
            )}
            {tab === "ops" && <ApiDocsAndOpsView />}
          </>
        )}
      </main>
    </div>
  );
}
