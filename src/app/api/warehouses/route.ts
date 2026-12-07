import { NextResponse } from "next/server";
import { z } from "zod";
import { hasRole, resolveRequestUser } from "@/lib/auth";
import { createCorrelationId } from "@/lib/logger";
import { getStore } from "@/lib/store";

const DockStageSchema = z.object({
  hubId: z.string().min(2),
  dockDelta: z.number().int().min(-5).max(5).default(0),
  stagedDelta: z.number().int().min(-20).max(20).default(1),
});

export async function GET(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["warehouse_operator", "dispatcher", "fleet_admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Warehouse dashboard restricted to operations staff." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  return NextResponse.json({ data: getStore().hubs, correlationId });
}

export async function POST(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["warehouse_operator", "fleet_admin", "dispatcher"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Only warehouse or dispatch roles may update dock staging." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  try {
    const parsed = DockStageSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid dock staging parameters." }, correlationId },
        { status: 400 }
      );
    }
    const hub = getStore().hubs.find((h) => h.id === parsed.data.hubId);
    if (!hub) {
      return NextResponse.json(
        { error: { code: "HUB_NOT_FOUND", message: "Warehouse hub not found." }, correlationId },
        { status: 404 }
      );
    }
    hub.dockOccupied = Math.max(0, Math.min(hub.dockTotal, hub.dockOccupied + parsed.data.dockDelta));
    hub.stagedShipments = Math.max(0, hub.stagedShipments + parsed.data.stagedDelta);
    if (parsed.data.stagedDelta > 0) hub.outboundToday += 1;
    return NextResponse.json({ data: hub, correlationId });
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed JSON payload." }, correlationId },
      { status: 400 }
    );
  }
}
