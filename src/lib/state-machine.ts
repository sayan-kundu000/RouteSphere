import { ShipmentStatus, UserRole } from "./types";

export const ALLOWED_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  CREATED: ["ASSIGNED", "CANCELLED"],
  ASSIGNED: ["PICKED_UP", "DELAYED", "CANCELLED"],
  PICKED_UP: ["IN_TRANSIT", "DELAYED", "FAILED"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY", "DELAYED", "FAILED"],
  OUT_FOR_DELIVERY: ["DELIVERED", "DELAYED", "FAILED"],
  DELAYED: ["ASSIGNED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED", "CANCELLED"],
  DELIVERED: [],
  FAILED: ["ASSIGNED", "CANCELLED"],
  CANCELLED: [],
};

const ROLE_ALLOWED_TARGETS: Record<UserRole, ShipmentStatus[]> = {
  fleet_admin: [
    "CREATED",
    "ASSIGNED",
    "PICKED_UP",
    "IN_TRANSIT",
    "OUT_FOR_DELIVERY",
    "DELAYED",
    "DELIVERED",
    "FAILED",
    "CANCELLED",
  ],
  dispatcher: [
    "ASSIGNED",
    "PICKED_UP",
    "IN_TRANSIT",
    "OUT_FOR_DELIVERY",
    "DELAYED",
    "FAILED",
    "CANCELLED",
  ],
  driver: ["PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELAYED", "DELIVERED", "FAILED"],
  warehouse_operator: ["PICKED_UP", "DELAYED"],
  customer: [],
};

export function validateStatusTransition(
  fromStatus: ShipmentStatus,
  toStatus: ShipmentStatus,
  role: UserRole
): { ok: true } | { ok: false; code: string; message: string; statusCode: number } {
  if (!ROLE_ALLOWED_TARGETS[role].includes(toStatus)) {
    return {
      ok: false,
      code: "FORBIDDEN_STATUS_ROLE",
      message: `Role '${role}' is not permitted to transition shipments to '${toStatus}'.`,
      statusCode: 403,
    };
  }
  const allowedNext = ALLOWED_TRANSITIONS[fromStatus] || [];
  if (!allowedNext.includes(toStatus)) {
    return {
      ok: false,
      code: "INVALID_STATE_TRANSITION",
      message: `Invalid transition from '${fromStatus}' to '${toStatus}'. Allowed: ${
        allowedNext.length ? allowedNext.join(", ") : "none (terminal state)"
      }.`,
      statusCode: 422,
    };
  }
  return { ok: true };
}
