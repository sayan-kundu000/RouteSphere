import { NextResponse } from "next/server";
import { createCorrelationId } from "@/lib/logger";
import { getStore } from "@/lib/store";

export async function GET(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const store = getStore();
  return NextResponse.json({
    status: "ok",
    service: "routesphere-web",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
    metrics: {
      shipmentsCount: store.shipments.length,
      vehiclesCount: store.vehicles.length,
      driversCount: store.drivers.length,
      hubsCount: store.hubs.length,
    },
    correlationId,
  });
}
