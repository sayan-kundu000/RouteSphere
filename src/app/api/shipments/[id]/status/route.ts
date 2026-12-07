import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveRequestUser } from "@/lib/auth";
import { createCorrelationId } from "@/lib/logger";
import { transitionShipmentStatus } from "@/lib/store";

const StatusSchema = z.object({
  status: z.enum([
    "CREATED",
    "ASSIGNED",
    "PICKED_UP",
    "IN_TRANSIT",
    "OUT_FOR_DELIVERY",
    "DELAYED",
    "DELIVERED",
    "FAILED",
    "CANCELLED",
  ]),
  reason: z.string().min(2).max(200).default("Operational status update"),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Authentication required." }, correlationId },
      { status: 401 }
    );
  }
  try {
    const parsed = StatusSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Valid status is required.", issues: parsed.error.issues }, correlationId },
        { status: 400 }
      );
    }
    const { id } = await context.params;
    const result = transitionShipmentStatus({
      shipmentId: id,
      toStatus: parsed.data.status,
      reason: parsed.data.reason,
      actor: user,
      correlationId,
    });
    return NextResponse.json(result.body, { status: result.status });
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed JSON payload." }, correlationId },
      { status: 400 }
    );
  }
}
