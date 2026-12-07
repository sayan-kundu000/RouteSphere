import { NextResponse } from "next/server";
import { z } from "zod";
import { hasRole, resolveRequestUser } from "@/lib/auth";
import { createCorrelationId } from "@/lib/logger";
import { optimizeRouteSequence } from "@/lib/route-optimizer";

const RouteOptimizeSchema = z.object({
  originLat: z.number().min(-90).max(90),
  originLng: z.number().min(-180).max(180),
  vehicleCapacityKg: z.number().positive().max(35000),
  startHour: z.number().min(0).max(23).default(8),
  stops: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        demandKg: z.number().nonnegative(),
        windowStartHour: z.number().min(0).max(24),
        windowEndHour: z.number().min(0).max(24),
      })
    )
    .min(1)
    .max(50),
});

export async function POST(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["dispatcher", "fleet_admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Only dispatchers or fleet admins may run route optimization." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  try {
    const parsed = RouteOptimizeSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid route optimization input.", issues: parsed.error.issues }, correlationId },
        { status: 400 }
      );
    }
    const result = optimizeRouteSequence(parsed.data);
    return NextResponse.json({ data: result, engine: "RouteSphere Heuristic Planner", correlationId });
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed JSON payload." }, correlationId },
      { status: 400 }
    );
  }
}
