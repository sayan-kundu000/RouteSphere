import { NextResponse } from "next/server";
import { z } from "zod";
import { hasRole, resolveRequestUser } from "@/lib/auth";
import { createCorrelationId, logStructured } from "@/lib/logger";
import { createShipmentRecord, getShipmentsForUser } from "@/lib/store";

const CreateShipmentSchema = z.object({
  customerName: z.string().min(2).max(120),
  customerEmail: z.string().email(),
  originHubId: z.string().min(2),
  destinationAddress: z.string().min(5).max(200),
  destinationLat: z.number().min(-90).max(90),
  destinationLng: z.number().min(-180).max(180),
  weightKg: z.number().positive().max(25000),
  volumeM3: z.number().positive().max(120),
  priority: z.enum(["STANDARD", "EXPRESS", "COLD_CHAIN"]).default("STANDARD"),
});

export async function GET(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Provide Bearer JWT or x-demo-role." }, correlationId },
      { status: 401 }
    );
  }
  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get("page") || "1"));
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") || "20")));
  const statusFilter = url.searchParams.get("status");

  let items = getShipmentsForUser(user);
  if (statusFilter) items = items.filter((s) => s.status === statusFilter);
  const total = items.length;
  const paginated = items.slice((page - 1) * limit, page * limit);

  return NextResponse.json({
    data: paginated,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    correlationId,
  });
}

export async function POST(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["dispatcher", "fleet_admin", "warehouse_operator"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Only dispatchers, warehouse operators, or fleet admins may create shipments." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  try {
    const parsed = CreateShipmentSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid shipment payload.", issues: parsed.error.issues }, correlationId },
        { status: 400 }
      );
    }
    const idempotencyKey = req.headers.get("idempotency-key");
    const result = createShipmentRecord({ ...parsed.data, idempotencyKey, actor: user, correlationId });
    logStructured("INFO", correlationId, "shipment.created", { status: result.status });
    return NextResponse.json(result.body, { status: result.status });
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed JSON body." }, correlationId },
      { status: 400 }
    );
  }
}
