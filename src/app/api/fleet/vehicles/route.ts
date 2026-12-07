import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hasRole, resolveRequestUser } from "@/lib/auth";
import { createCorrelationId } from "@/lib/logger";
import { getStore } from "@/lib/store";

const VehicleSchema = z.object({
  code: z.string().min(3).max(20),
  plateNumber: z.string().min(4).max(20),
  type: z.enum(["BOX_TRUCK", "CARGO_VAN", "REEFER", "EV_SPRINTER"]),
  maxWeightKg: z.number().positive().max(30000),
  maxVolumeM3: z.number().positive().max(120),
  homeHubId: z.string().min(2),
});

export async function GET(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["dispatcher", "fleet_admin", "warehouse_operator", "driver"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Fleet directory unavailable for customer accounts." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  return NextResponse.json({ data: getStore().vehicles, correlationId });
}

export async function POST(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["fleet_admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Only fleet administrators may register vehicles." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  try {
    const parsed = VehicleSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid vehicle specification.", issues: parsed.error.issues }, correlationId },
        { status: 400 }
      );
    }
    const store = getStore();
    const hub = store.hubs.find((h) => h.id === parsed.data.homeHubId);
    if (!hub) {
      return NextResponse.json(
        { error: { code: "HUB_NOT_FOUND", message: "Home hub does not exist." }, correlationId },
        { status: 404 }
      );
    }
    const vehicle = {
      id: `veh-${crypto.randomUUID().slice(0, 6)}`,
      ...parsed.data,
      status: "AVAILABLE" as const,
      odometerKm: 0,
      currentLat: hub.lat,
      currentLng: hub.lng,
      fuelOrBatteryPct: 100,
    };
    store.vehicles.push(vehicle);
    return NextResponse.json({ data: vehicle, correlationId }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed JSON payload." }, correlationId },
      { status: 400 }
    );
  }
}
