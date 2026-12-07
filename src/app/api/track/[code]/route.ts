import { NextResponse } from "next/server";
import { createCorrelationId } from "@/lib/logger";
import { getStore, sanitizeShipmentForCustomer } from "@/lib/store";

export async function GET(req: Request, context: { params: Promise<{ code: string }> }) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const { code } = await context.params;
  const store = getStore();
  const shipment = store.shipments.find(
    (s) => s.trackingCode.toLowerCase() === code.trim().toLowerCase() || s.id.toLowerCase() === code.trim().toLowerCase()
  );
  if (!shipment) {
    return NextResponse.json(
      { error: { code: "TRACKING_NOT_FOUND", message: `No shipment matches tracking code '${code}'.` }, correlationId },
      { status: 404 }
    );
  }
  const safeShipment = sanitizeShipmentForCustomer(shipment);
  const milestones = store.transitions
    .filter((t) => t.shipmentId === shipment.id)
    .map((t) => ({
      status: t.toStatus,
      summary: t.reason,
      occurredAt: t.occurredAt,
    }));

  return NextResponse.json({
    data: {
      trackingCode: safeShipment.trackingCode,
      status: safeShipment.status,
      priority: safeShipment.priority,
      originAddress: safeShipment.originAddress,
      destinationAddress: safeShipment.destinationAddress,
      etaIso: safeShipment.etaIso,
      promisedByIso: safeShipment.promisedByIso,
      coarseCorridorLocation: safeShipment.latestPosition
        ? { lat: safeShipment.latestPosition.lat, lng: safeShipment.latestPosition.lng }
        : null,
      milestones,
      deliveryProof: safeShipment.deliveryProof
        ? {
            recipientName: safeShipment.deliveryProof.recipientName,
            capturedAt: safeShipment.deliveryProof.capturedAt,
            notes: safeShipment.deliveryProof.notes,
          }
        : null,
      privacyNote: "Sensitive raw GPS history and driver personal details are redacted for customer tracking.",
    },
    correlationId,
  });
}
