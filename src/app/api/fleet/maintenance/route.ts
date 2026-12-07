import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hasRole, resolveRequestUser } from "@/lib/auth";
import { createCorrelationId } from "@/lib/logger";
import { getStore } from "@/lib/store";

const MaintenanceSchema = z.object({
  vehicleId: z.string().min(2),
  title: z.string().min(4).max(160),
  severity: z.enum(["ROUTINE", "HIGH", "CRITICAL"]),
  costUsd: z.number().nonnegative().max(100000),
});

export async function GET(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["dispatcher", "fleet_admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Maintenance logs restricted to dispatchers and fleet admins." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  return NextResponse.json({ data: getStore().maintenance, correlationId });
}

export async function POST(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["fleet_admin", "dispatcher"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Only fleet admins or dispatchers may log maintenance." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  try {
    const parsed = MaintenanceSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid maintenance record.", issues: parsed.error.issues }, correlationId },
        { status: 400 }
      );
    }
    const store = getStore();
    const vehicle = store.vehicles.find((v) => v.id === parsed.data.vehicleId);
    if (!vehicle) {
      return NextResponse.json(
        { error: { code: "VEHICLE_NOT_FOUND", message: "Vehicle not found." }, correlationId },
        { status: 404 }
      );
    }
    const record = {
      id: `mnt-${crypto.randomUUID().slice(0, 6)}`,
      ...parsed.data,
      status: "OPEN" as const,
      reportedAt: new Date().toISOString(),
    };
    store.maintenance.unshift(record);
    if (parsed.data.severity === "CRITICAL" || parsed.data.severity === "HIGH") {
      vehicle.status = "MAINTENANCE";
    }
    return NextResponse.json({ data: record, vehicleStatus: vehicle.status, correlationId }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed JSON payload." }, correlationId },
      { status: 400 }
    );
  }
}
