"use client";

import { useState } from "react";
import { Shipment, WarehouseHub } from "@/lib/types";

interface Props {
  hubs: WarehouseHub[];
  shipments: Shipment[];
  roleHeader: Record<string, string>;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: "ok" | "err") => void;
}

export function WarehouseDashboard({ hubs, shipments, roleHeader, onRefresh, onNotify }: Props) {
  const [labelPreview, setLabelPreview] = useState<string>("");

  async function stageDock(hubId: string) {
    try {
      const res = await fetch("/api/warehouses", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...roleHeader },
        body: JSON.stringify({ hubId, dockDelta: 1, stagedDelta: 2 }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Dock update denied");
      onNotify(`Staged manifest at ${json.data.code}`);
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message, "err");
    }
  }

  async function generateLabel(shipmentId: string) {
    try {
      const res = await fetch("/api/labels", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...roleHeader },
        body: JSON.stringify({ shipmentId, format: "ZPL" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Label generation denied");
      setLabelPreview(`${json.data.barcode}\n${json.data.payload}`);
      onNotify(`Generated sandbox ZPL label ${json.data.barcode}`);
    } catch (err) {
      onNotify((err as Error).message, "err");
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        {hubs.map((h) => {
          const pct = Math.round((h.dockOccupied / h.dockTotal) * 100);
          return (
            <div key={h.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">{h.code}</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{h.city}</span>
              </div>
              <p className="font-medium text-slate-700">{h.name}</p>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-blue-600" style={{ width: `${pct}%` }} />
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Docks: {h.dockOccupied}/{h.dockTotal}</span>
                <span>Staged: {h.stagedShipments}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Inbound: {h.inboundToday}</span>
                <span>Outbound: {h.outboundToday}</span>
              </div>
              <button
                type="button"
                onClick={() => stageDock(h.id)}
                className="w-full rounded-lg bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800"
              >
                Stage Outbound Batch (+2)
              </button>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-xs">
        <h3 className="mb-2 text-sm font-semibold text-slate-900">Shipping Label Generator (Sandbox Carrier API Mock)</h3>
        <div className="flex flex-wrap gap-2">
          {shipments.slice(0, 4).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => generateLabel(s.id)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-100"
            >
              Generate ZPL Label: {s.trackingCode}
            </button>
          ))}
        </div>
        {labelPreview && (
          <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-emerald-300">
            {labelPreview}
          </pre>
        )}
      </div>
    </div>
  );
}
