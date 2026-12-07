import { NextResponse } from "next/server";
import { resolveRequestUser } from "@/lib/auth";
import { estimateEtaIso } from "@/lib/gps-engine";
import { createCorrelationId } from "@/lib/logger";
import { getStore } from "@/lib/store";

export async function GET(req: Request, context: { params: Promise<{ shipmentId: string }> }) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Authentication required." }, correlationId },
      { status: 401 }
    );
  }
  const { shipmentId } = await context.params;
  const store = getStore();
  const shipment = store.shipments.find((s) => s.id === shipmentId);
  if (!shipment) {
    return NextResponse.json(
      { error: { code: "SHIPMENT_NOT_FOUND", message: "Shipment not found." }, correlationId },
      { status: 404 }
    );
  }
  if (user.role === "driver" && shipment.assignedDriverId !== user.driverId) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Cannot access ETA for another driver's shipment." }, correlationId },
      { status: 403 }
    );
  }
  if (user.role === "customer" && shipment.customerEmail.toLowerCase() !== user.email.toLowerCase()) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Cannot access another customer's shipment ETA." }, correlationId },
      { status: 403 }
    );
  }

  const hub = store.hubs.find((h) => h.id === shipment.originHubId);
  const fromLat = shipment.latestPosition?.lat ?? hub?.lat ?? 40.7128;
  const fromLng = shipment.latestPosition?.lng ?? hub?.lng ?? -74.006;
  const eta = estimateEtaIso(
    fromLat,
    fromLng,
    shipment.destinationLat,
    shipment.destinationLng,
    shipment.latestPosition?.speedKmh || 52
  );

  return NextResponse.json({
    data: {
      shipmentId: shipment.id,
      trackingCode: shipment.trackingCode,
      status: shipment.status,
      remainingKm: eta.remainingKm,
      etaMinutes: eta.etaMinutes,
      etaIso: eta.etaIso,
      delayed: Date.parse(eta.etaIso) > Date.parse(shipment.promisedByIso),
    },
    correlationId,
  });
}
