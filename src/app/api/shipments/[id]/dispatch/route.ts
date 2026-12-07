import { NextResponse } from "next/server";
import { z } from "zod";
import { hasRole, resolveRequestUser } from "@/lib/auth";
import { createCorrelationId, logStructured } from "@/lib/logger";
import { dispatchShipmentRecord } from "@/lib/store";

const DispatchSchema = z.object({
  driverId: z.string().min(2),
  vehicleId: z.string().min(2),
});

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["dispatcher", "fleet_admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Only dispatchers or fleet admins may dispatch shipments." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  try {
    const parsed = DispatchSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "driverId and vehicleId are required.", issues: parsed.error.issues }, correlationId },
        { status: 400 }
      );
    }
    const { id } = await context.params;
    const result = dispatchShipmentRecord({
      shipmentId: id,
      driverId: parsed.data.driverId,
      vehicleId: parsed.data.vehicleId,
      idempotencyKey: req.headers.get("idempotency-key"),
      actor: user,
      correlationId,
    });
    logStructured("INFO", correlationId, "shipment.dispatch", { shipmentId: id, status: result.status });
    return NextResponse.json(result.body, { status: result.status });
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed JSON payload." }, correlationId },
      { status: 400 }
    );
  }
}
