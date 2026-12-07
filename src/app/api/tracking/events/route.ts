import { NextResponse } from "next/server";
import { z } from "zod";
import { hasRole, resolveRequestUser } from "@/lib/auth";
import { createCorrelationId, logStructured } from "@/lib/logger";
import { ingestGpsForShipment } from "@/lib/store";

const GpsEventSchema = z.object({
  shipmentId: z.string().min(2),
  eventId: z.string().optional(),
  lat: z.number(),
  lng: z.number(),
  speedKmh: z.number().default(55),
  headingDeg: z.number().min(0).max(360).default(0),
  eventTimestamp: z.string().min(10),
  source: z.enum(["SIMULATED", "DEVICE", "WEBHOOK"]).default("SIMULATED"),
});

export async function POST(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["driver", "dispatcher", "fleet_admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Only assigned drivers, dispatchers, or admins may publish GPS events." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  try {
    const parsed = GpsEventSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid GPS telemetry payload.", issues: parsed.error.issues }, correlationId },
        { status: 400 }
      );
    }
    const result = ingestGpsForShipment({ ...parsed.data, actor: user, correlationId });
    logStructured("INFO", correlationId, "gps.ingested", { shipmentId: parsed.data.shipmentId, status: result.status });
    return NextResponse.json(result.body, { status: result.status });
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed JSON payload." }, correlationId },
      { status: 400 }
    );
  }
}
