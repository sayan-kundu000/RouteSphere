export type UserRole =
  | "dispatcher"
  | "driver"
  | "warehouse_operator"
  | "customer"
  | "fleet_admin";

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

export type VehicleStatus = "AVAILABLE" | "ON_ROUTE" | "MAINTENANCE" | "RETIRED";
export type DriverStatus = "AVAILABLE" | "ON_DUTY" | "OFF_DUTY";
export type MaintenanceSeverity = "ROUTINE" | "HIGH" | "CRITICAL";
export type MaintenanceStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  driverId?: string;
  warehouseId?: string;
}

export interface StopPoint {
  id: string;
  sequence: number;
  label: string;
  address: string;
  lat: number;
  lng: number;
  demandKg: number;
  windowStartIso: string;
  windowEndIso: string;
  completed: boolean;
}

export interface GpsPosition {
  eventId: string;
  lat: number;
  lng: number;
  speedKmh: number;
  headingDeg: number;
  eventTimestamp: string;
  receivedAt: string;
  source: "SIMULATED" | "DEVICE" | "WEBHOOK";
  appliedAsLatest: boolean;
  quarantined: boolean;
  anomalyReason?: string;
}

export interface DeliveryProof {
  id: string;
  shipmentId: string;
  recipientName: string;
  signatureText: string;
  otpCode: string;
  photoDataRef: string;
  notes: string;
  capturedByUserId: string;
  capturedAt: string;
}

export interface StatusTransitionLog {
  id: string;
  shipmentId: string;
  fromStatus: ShipmentStatus | null;
  toStatus: ShipmentStatus;
  reason: string;
  actorUserId: string;
  actorRole: UserRole;
  correlationId: string;
  occurredAt: string;
}

export interface Shipment {
  id: string;
  trackingCode: string;
  customerName: string;
  customerEmail: string;
  originHubId: string;
  originAddress: string;
  destinationAddress: string;
  destinationLat: number;
  destinationLng: number;
  weightKg: number;
  volumeM3: number;
  priority: "STANDARD" | "EXPRESS" | "COLD_CHAIN";
  status: ShipmentStatus;
  assignedDriverId: string | null;
  assignedVehicleId: string | null;
  etaIso: string;
  promisedByIso: string;
  latestPosition: GpsPosition | null;
  stops: StopPoint[];
  deliveryProof: DeliveryProof | null;
  createdAt: string;
  updatedAt: string;
}

export interface Vehicle {
  id: string;
  code: string;
  plateNumber: string;
  type: "BOX_TRUCK" | "CARGO_VAN" | "REEFER" | "EV_SPRINTER";
  maxWeightKg: number;
  maxVolumeM3: number;
  status: VehicleStatus;
  homeHubId: string;
  odometerKm: number;
  currentLat: number;
  currentLng: number;
  fuelOrBatteryPct: number;
}

export interface Driver {
  id: string;
  name: string;
  licenseNumber: string;
  phone: string;
  status: DriverStatus;
  assignedVehicleId: string | null;
  onTimeRatePct: number;
  completedDeliveries: number;
}

export interface WarehouseHub {
  id: string;
  code: string;
  name: string;
  city: string;
  lat: number;
  lng: number;
  dockTotal: number;
  dockOccupied: number;
  stagedShipments: number;
  inboundToday: number;
  outboundToday: number;
}

export interface MaintenanceRecord {
  id: string;
  vehicleId: string;
  title: string;
  severity: MaintenanceSeverity;
  status: MaintenanceStatus;
  costUsd: number;
  reportedAt: string;
  resolvedAt?: string;
}

export interface NotificationItem {
  id: string;
  shipmentId: string;
  channel: "EMAIL" | "SMS" | "WEBHOOK";
  recipient: string;
  subject: string;
  status: "SENT" | "RETRYING" | "DEAD_LETTER";
  attempts: number;
  lastError?: string;
  createdAt: string;
}

export interface RoutePlanStopInput {
  id: string;
  label: string;
  lat: number;
  lng: number;
  demandKg: number;
  windowStartHour: number;
  windowEndHour: number;
}

export interface RouteOptimizationResult {
  feasible: boolean;
  totalDistanceKm: number;
  estimatedMinutes: number;
  totalLoadKg: number;
  capacityKg: number;
  utilizationPct: number;
  orderedStops: Array<RoutePlanStopInput & { sequence: number; legDistanceKm: number; etaHour: number; withinWindow: boolean }>;
  violations: string[];
  algorithm: string;
  limitations: string[];
}
