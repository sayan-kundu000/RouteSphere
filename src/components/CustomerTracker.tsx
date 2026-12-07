"use client";

import { useState } from "react";

interface PublicTrackingData {
  trackingCode: string;
  status: string;
  priority: string;
  originAddress: string;
  destinationAddress: string;
  etaIso: string;
  coarseCorridorLocation: { lat: number; lng: number } | null;
  milestones: Array<{ status: string; summary: string; occurredAt: string }>;
  deliveryProof: { recipientName: string; capturedAt: string; notes: string } | null;
  privacyNote: string;
}

export function CustomerTracker() {
  const [code, setCode] = useState("RS-2026-9001");
  const [data, setData] = useState<PublicTrackingData | null>(null);
  const [error, setError] = useState("");

  async function lookup(targetCode: string) {
    setError("");
    try {
      const res = await fetch(`/api/track/${encodeURIComponent(targetCode)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Tracking lookup failed");
      setData(json.data);
    } catch (err) {
      setData(null);
      setError((err as Error).message);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">Customer Live Tracking Portal</h3>
        <p className="text-xs text-slate-500">
          Public shipment lookup with automatic redaction of raw sensitive GPS trails and internal driver records.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Enter tracking code (e.g. RS-2026-9001)"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <button
          type="button"
          onClick={() => lookup(code)}
          className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
        >
          Track Shipment
        </button>
        {["RS-2026-9001", "RS-2026-9002", "RS-2026-9004"].map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => {
              setCode(sample);
              lookup(sample);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-700 hover:bg-slate-100"
          >
            {sample}
          </button>
        ))}
      </div>

      {error && <div className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}

      {data && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-base font-bold text-slate-900">{data.trackingCode}</div>
              <div className="text-slate-500">
                {data.originAddress} → {data.destinationAddress}
              </div>
            </div>
            <span className="rounded-full bg-blue-100 px-3 py-1 font-semibold text-blue-800">{data.status}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded bg-white p-2.5 border border-slate-200">
              <div className="text-slate-400">Estimated Arrival</div>
              <div className="font-semibold text-slate-900">{new Date(data.etaIso).toLocaleString()}</div>
            </div>
            <div className="rounded bg-white p-2.5 border border-slate-200">
              <div className="text-slate-400">Sanitized Corridor Position</div>
              <div className="font-semibold text-slate-900">
                {data.coarseCorridorLocation
                  ? `~${data.coarseCorridorLocation.lat}, ${data.coarseCorridorLocation.lng}`
                  : "Origin Staging"}
              </div>
            </div>
          </div>
          {data.deliveryProof && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
              <div className="font-semibold">Proof of Delivery Verified</div>
              <div>Signed by {data.deliveryProof.recipientName} • {data.deliveryProof.notes}</div>
            </div>
          )}
          <div className="text-[11px] text-slate-500">Privacy Guard: {data.privacyNote}</div>
        </div>
      )}
    </div>
  );
}
