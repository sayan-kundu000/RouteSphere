"use client";

import { useState } from "react";
import { Shipment } from "@/lib/types";

interface Props {
  shipments: Shipment[];
  roleHeader: Record<string, string>;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: "ok" | "err") => void;
}

export function DriverTaskView({ shipments, roleHeader, onRefresh, onNotify }: Props) {
  const [recipientName, setRecipientName] = useState("Elena Dock Lead");
  const [signatureText, setSignatureText] = useState("E. DockLead");
  const [otpCode, setOtpCode] = useState("4829");
  const [notes, setNotes] = useState("Delivered intact to main bay.");
  const [busy, setBusy] = useState(false);

  const activeShipment = shipments[0];

  async function updateStatus(id: string, status: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/shipments/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...roleHeader },
        body: JSON.stringify({ status, reason: `Driver updated status to ${status}` }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Status update rejected");
      onNotify(`Shipment updated to ${status}`);
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function sendTelemetry(id: string, mode: "normal" | "late" | "impossible") {
    setBusy(true);
    const now = Date.now();
    const payload =
      mode === "normal"
        ? { shipmentId: id, lat: 40.12, lng: -74.91, speedKmh: 58, eventTimestamp: new Date(now).toISOString() }
        : mode === "late"
        ? { shipmentId: id, lat: 40.41, lng: -74.55, speedKmh: 50, eventTimestamp: new Date(now - 3600_000).toISOString() }
        : { shipmentId: id, lat: 48.85, lng: 2.35, speedKmh: 920, eventTimestamp: new Date(now).toISOString() };

    try {
      const res = await fetch("/api/tracking/events", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...roleHeader },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Telemetry quarantined");
      onNotify(json.data.reason);
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function submitPod(e: React.FormEvent, id: string) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch(`/api/shipments/${id}/pod`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...roleHeader },
        body: JSON.stringify({ recipientName, signatureText, otpCode, notes }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "POD capture failed");
      onNotify(`Proof of delivery captured (${json.data.deliveryProof.id})`);
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900">Driver Task Queue & Telemetry Console</h3>
        <p className="text-xs text-slate-500">
          Drivers see only assignments scoped to their driver ID. Try status transitions, live/late/anomaly GPS pulses, and Proof of Delivery capture.
        </p>
        {!activeShipment ? (
          <p className="mt-4 text-xs text-slate-600">No active shipments assigned to this driver role right now.</p>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">{activeShipment.trackingCode}</span>
                <span className="rounded-full bg-blue-100 px-2.5 py-0.5 font-semibold text-blue-800">
                  {activeShipment.status}
                </span>
              </div>
              <p className="text-slate-600">Destination: {activeShipment.destinationAddress}</p>
              <p className="text-slate-600">
                Latest Position:{" "}
                {activeShipment.latestPosition
                  ? `${activeShipment.latestPosition.lat.toFixed(4)}, ${activeShipment.latestPosition.lng.toFixed(4)} (${activeShipment.latestPosition.speedKmh} km/h)`
                  : "Awaiting first ping"}
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {["OUT_FOR_DELIVERY", "DELAYED", "IN_TRANSIT"].map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={busy}
                    onClick={() => updateStatus(activeShipment.id, st)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Mark {st}
                  </button>
                ))}
              </div>

              <div className="border-t border-slate-200 pt-2.5">
                <div className="mb-1.5 font-semibold text-slate-700">GPS Telemetry Simulator</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => sendTelemetry(activeShipment.id, "normal")}
                    className="rounded bg-blue-600 px-2.5 py-1 text-white hover:bg-blue-700"
                  >
                    Send Valid Ping
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => sendTelemetry(activeShipment.id, "late")}
                    className="rounded bg-amber-600 px-2.5 py-1 text-white hover:bg-amber-700"
                  >
                    Send Late Out-of-Order Ping
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => sendTelemetry(activeShipment.id, "impossible")}
                    className="rounded bg-rose-600 px-2.5 py-1 text-white hover:bg-rose-700"
                  >
                    Test Impossible Jump (920 km/h)
                  </button>
                </div>
              </div>
            </div>

            <form
              onSubmit={(e) => submitPod(e, activeShipment.id)}
              className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3.5 text-xs"
            >
              <h4 className="font-semibold text-slate-900">Capture Proof of Delivery (POD)</h4>
              <input
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Recipient Name"
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={signatureText}
                  onChange={(e) => setSignatureText(e.target.value)}
                  placeholder="Signature"
                  className="rounded border border-slate-300 px-2.5 py-1.5"
                  required
                />
                <input
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="4-6 digit OTP"
                  className="rounded border border-slate-300 px-2.5 py-1.5"
                  required
                />
              </div>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Complete Delivery & Save POD
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
