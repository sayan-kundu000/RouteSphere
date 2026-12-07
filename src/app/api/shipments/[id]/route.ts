import { NextResponse } from "next/server";
import { resolveRequestUser } from "@/lib/auth";
import { createCorrelationId } from "@/lib/logger";
import { getStore, sanitizeShipmentForCustomer } from "@/lib/store";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Authentication required." }, correlationId },
      { status: 401 }
    );
  }
  const { id } = await context.params;
  const store = getStore();
  const shipment = store.shipments.find((s) => s.id === id);
  if (!shipment) {
    return NextResponse.json(
      { error: { code: "SHIPMENT_NOT_FOUND", message: "Shipment not found." }, correlationId },
      { status: 404 }
    );
  }
  if (user.role === "driver" && shipment.assignedDriverId !== user.driverId) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Drivers can only view shipments assigned to them." }, correlationId },
      { status: 403 }
    );
  }
  if (user.role === "customer") {
    if (shipment.customerEmail.toLowerCase() !== user.email.toLowerCase()) {
      return NextResponse.json(
        { error: { code: "FORBIDDEN", message: "Customers can only view their own shipments." }, correlationId },
        { status: 403 }
      );
    }
    return NextResponse.json({ data: sanitizeShipmentForCustomer(shipment), gpsHistory: [], correlationId });
  }
  return NextResponse.json({
    data: shipment,
    gpsHistory: store.gpsHistory[shipment.id] || [],
    transitions: store.transitions.filter((t) => t.shipmentId === shipment.id),
    correlationId,
  });
}
