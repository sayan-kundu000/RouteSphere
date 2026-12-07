import { NextResponse } from "next/server";
import { resolveRequestUser } from "@/lib/auth";
import { createCorrelationId } from "@/lib/logger";
import { getShipmentsForUser, getStore } from "@/lib/store";

export async function GET(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Authentication required." }, correlationId },
      { status: 401 }
    );
  }
  const store = getStore();
  const visibleShipments = getShipmentsForUser(user);
  const activeCount = visibleShipments.filter((s) => !["DELIVERED", "CANCELLED", "FAILED"].includes(s.status)).length;
  const delayedCount = visibleShipments.filter((s) => s.status === "DELAYED").length;
  const deliveredCount = visibleShipments.filter((s) => s.status === "DELIVERED").length;
  const onTimePct = visibleShipments.length
    ? Number((((visibleShipments.length - delayedCount) / visibleShipments.length) * 100).toFixed(1))
    : 100;

  return NextResponse.json({
    data: {
      role: user.role,
      kpis: {
        totalShipments: visibleShipments.length,
        activeShipments: activeCount,
        delayedShipments: delayedCount,
        deliveredShipments: deliveredCount,
        onTimeRatePct: onTimePct,
        vehiclesActive: store.vehicles.filter((v) => v.status === "ON_ROUTE").length,
        vehiclesTotal: store.vehicles.length,
        vehiclesMaintenance: store.vehicles.filter((v) => v.status === "MAINTENANCE").length,
        dlqNotifications: store.notifications.filter((n) => n.status === "DEAD_LETTER").length,
      },
      shipments: visibleShipments,
      hubs: store.hubs,
      vehicles: user.role === "customer" ? [] : store.vehicles,
      drivers: user.role === "customer" ? [] : store.drivers,
      maintenance: user.role === "customer" ? [] : store.maintenance,
      notifications: user.role === "customer" ? [] : store.notifications,
      transitions: user.role === "customer" ? [] : store.transitions.slice(0, 15),
    },
    correlationId,
  });
}
