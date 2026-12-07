export type Role = "dispatcher" | "driver" | "warehouse_operator" | "customer" | "fleet_admin";

export type ShipmentStatus =
  | "CREATED"
  | "ASSIGNED"
  | "PICKED_UP"
  | "IN_TRANSIT"
  | "OUT_FOR_DELIVERY"
  | "DELAYED"
  | "DELIVERED"
  | "FAILED"
  | "CANCELLED";

export interface ApiShipment {
  id: string;
  trackingCode: string;
  customerEmail: string;
  weightKg: number;
  status: ShipmentStatus;
  assignedDriverId: string | null;
  assignedVehicleId: string | null;
  deliveryProof?: { recipientName: string; otpCode: string; capturedAt: string } | null;
}

export interface ApiVehicle {
  id: string;
  code: string;
  maxWeightKg: number;
  status: "AVAILABLE" | "ON_ROUTE" | "MAINTENANCE";
}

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

export function createApiStore() {
  return {
    vehicles: [
      { id: "veh-201", code: "TRK-201", maxWeightKg: 4500, status: "ON_ROUTE" as const },
      { id: "veh-202", code: "EV-202", maxWeightKg: 1800, status: "AVAILABLE" as const },
      { id: "veh-204", code: "VAN-204", maxWeightKg: 1400, status: "MAINTENANCE" as const },
    ] as ApiVehicle[],
    shipments: [
      {
        id: "shp-9001",
        trackingCode: "RS-2026-9001",
        customerEmail: "jordan.avery@acme-retail.com",
        weightKg: 1250,
        status: "IN_TRANSIT" as const,
        assignedDriverId: "drv-101",
        assignedVehicleId: "veh-201",
      },
      {
        id: "shp-9003",
        trackingCode: "RS-2026-9003",
        customerEmail: "jordan.avery@acme-retail.com",
        weightKg: 460,
        status: "CREATED" as const,
        assignedDriverId: null,
        assignedVehicleId: null,
      },
    ] as ApiShipment[],
    idempotency: new Map<string, { status: number; body: unknown }>(),
  };
}
