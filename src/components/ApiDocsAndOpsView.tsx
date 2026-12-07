"use client";

import { useState } from "react";

export function ApiDocsAndOpsView() {
  const [endpoint, setEndpoint] = useState("/api/health");
  const [responseText, setResponseText] = useState("");

  async function probe(path: string) {
    setEndpoint(path);
    const res = await fetch(path, { headers: { "x-demo-role": "dispatcher" } });
    const json = await res.json();
    setResponseText(JSON.stringify(json, null, 2));
  }

  return (
    <div className="space-y-5 text-xs">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Live OpenAPI 3.1 Probe & Observability</h3>
          <p className="text-slate-500">
            Test RouteSphere REST endpoints directly and inspect correlation IDs, health probes, and OpenAPI schema.
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              "/api/health",
              "/api/ready",
              "/api/openapi.json",
              "/api/shipments",
              "/api/tracking/eta/shp-9001",
              "/api/track/RS-2026-9001",
            ].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => probe(p)}
                className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] ${
                  endpoint === p ? "border-blue-600 bg-blue-50 text-blue-800" : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                GET {p}
              </button>
            ))}
          </div>
          {responseText && (
            <pre className="max-h-64 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-slate-100">
              {responseText}
            </pre>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Architecture & Capstone Incident Safeguards</h3>
          <ul className="space-y-2 text-slate-600">
            <li>
              <strong className="text-slate-900">Multi-Service Modular Architecture:</strong> Next.js 16 App Router UI + Express 5 Core API + Python FastAPI Tracking & Route Optimizer + PostgreSQL 16 + Redis/BullMQ worker.
            </li>
            <li>
              <strong className="text-slate-900">Capstone GPS Ordering Guarantee:</strong> Late/out-of-order GPS events append to `gps_events` audit history (`appliedAsLatest=false`) without overwriting newer `latest_position`.
            </li>
            <li>
              <strong className="text-slate-900">Impossible Jump Quarantine:</strong> Coordinates outside [-90..90, -180..180] or implied speeds above 180 km/h are quarantined (`422`) before reaching customer ETAs.
            </li>
            <li>
              <strong className="text-slate-900">Idempotency & Concurrency:</strong> `Idempotency-Key` prevents duplicate order creation or double dispatch; `409 Conflict` blocks concurrent driver/vehicle double-booking or maintenance-grounded trucks.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
