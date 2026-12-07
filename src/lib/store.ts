import crypto from "crypto";
import { estimateEtaIso, resolveGpsEvent } from "./gps-engine";
import { validateStatusTransition } from "./state-machine";
import {
  AuthUser,
  DeliveryProof,
  Driver,
  GpsPosition,
  MaintenanceRecord,
  NotificationItem,
  Shipment,
  ShipmentStatus,
  StatusTransitionLog,
  Vehicle,
  WarehouseHub,
} from "./types";

interface StoreState {
  hubs: WarehouseHub[];
  vehicles: Vehicle[];
  drivers: Driver[];
  shipments: Shipment[];
  gpsHistory: Record<string, GpsPosition[]>;
  transitions: StatusTransitionLog[];
  maintenance: MaintenanceRecord[];
  notifications: NotificationItem[];
  idempotencyCache: Record<string, { status: number; body: unknown }>;
}

function createInitialState(): StoreState {
  const now = Date.now();
  const iso = (offsetMin: number) => new Date(now + offsetMin * 60_000).toISOString();

  const hubs: WarehouseHub[] = [
    {
      id: "hub-ny",
      code: "JFK-HUB-01",
      name: "Newark Northeast Fulfillment Hub",
      city: "Newark, NJ",
      lat: 40.7128,
      lng: -74.006,
      dockTotal: 16,
      dockOccupied: 11,
      stagedShipments: 24,
      inboundToday: 18,
      outboundToday: 29,
    },
    {
      id: "hub-phl",
      code: "PHL-HUB-02",
      name: "Philadelphia Mid-Atlantic Cross-Dock",
      city: "Philadelphia, PA",
      lat: 39.9526,
      lng: -75.1652,
      dockTotal: 12,
      dockOccupied: 7,
      stagedShipments: 15,
      inboundToday: 12,
      outboundToday: 14,
    },
    {
      id: "hub-bos",
      code: "BOS-HUB-03",
      name: "Boston Port Cold-Chain Depot",
      city: "Boston, MA",
      lat: 42.3601,
      lng: -71.0589,
      dockTotal: 10,
      dockOccupied: 5,
      stagedShipments: 9,
      inboundToday: 8,
      outboundToday: 11,
    },
  ];

  const vehicles: Vehicle[] = [
    {
      id: "veh-201",
      code: "TRK-201",
      plateNumber: "NJ-842-RS",
      type: "BOX_TRUCK",
      maxWeightKg: 4500,
      maxVolumeM3: 28,
      status: "ON_ROUTE",
      homeHubId: "hub-ny",
      odometerKm: 48210,
      currentLat: 40.3573,
      currentLng: -74.6672,
      fuelOrBatteryPct: 74,
    },
    {
      id: "veh-202",
      code: "EV-202",
      plateNumber: "NY-519-EV",
      type: "EV_SPRINTER",
      maxWeightKg: 1800,
      maxVolumeM3: 14,
      status: "AVAILABLE",
      homeHubId: "hub-ny",
      odometerKm: 19450,
      currentLat: 40.7357,
      currentLng: -74.1724,
      fuelOrBatteryPct: 91,
    },
    {
      id: "veh-203",
      code: "RFR-203",
      plateNumber: "PA-307-CC",
      type: "REEFER",
      maxWeightKg: 3500,
      maxVolumeM3: 22,
      status: "ON_ROUTE",
      homeHubId: "hub-phl",
      odometerKm: 61820,
      currentLat: 41.3083,
      currentLng: -72.9279,
      fuelOrBatteryPct: 58,
    },
    {
      id: "veh-204",
      code: "VAN-204",
      plateNumber: "MA-994-LD",
      type: "CARGO_VAN",
      maxWeightKg: 1400,
      maxVolumeM3: 11,
      status: "MAINTENANCE",
      homeHubId: "hub-bos",
      odometerKm: 83910,
      currentLat: 42.3601,
      currentLng: -71.0589,
      fuelOrBatteryPct: 40,
    },
  ];

  const drivers: Driver[] = [
    {
      id: "drv-101",
      name: "Marcus Cole",
      licenseNumber: "CDL-A-88341",
      phone: "+1-555-0141",
      status: "ON_DUTY",
      assignedVehicleId: "veh-201",
      onTimeRatePct: 97.4,
      completedDeliveries: 418,
    },
    {
      id: "drv-102",
      name: "Sofia Alvarez",
      licenseNumber: "CDL-B-49210",
      phone: "+1-555-0188",
      status: "AVAILABLE",
      assignedVehicleId: "veh-202",
      onTimeRatePct: 98.9,
      completedDeliveries: 306,
    },
    {
      id: "drv-103",
      name: "Devon Brooks",
      licenseNumber: "CDL-A-71209",
      phone: "+1-555-0162",
      status: "ON_DUTY",
      assignedVehicleId: "veh-203",
      onTimeRatePct: 93.1,
      completedDeliveries: 274,
    },
  ];

  const pos1: GpsPosition = {
    eventId: "gps-seed-1",
    lat: 40.3573,
    lng: -74.6672,
    speedKmh: 62,
    headingDeg: 215,
    eventTimestamp: iso(-6),
    receivedAt: iso(-6),
    source: "SIMULATED",
    appliedAsLatest: true,
    quarantined: false,
  };

  const pos2: GpsPosition = {
    eventId: "gps-seed-2",
    lat: 41.3083,
    lng: -72.9279,
    speedKmh: 48,
    headingDeg: 62,
    eventTimestamp: iso(-9),
    receivedAt: iso(-9),
    source: "SIMULATED",
    appliedAsLatest: true,
    quarantined: false,
  };

  const shipments: Shipment[] = [
    {
      id: "shp-9001",
      trackingCode: "RS-2026-9001",
      customerName: "Jordan Avery",
      customerEmail: "jordan.avery@acme-retail.com",
      originHubId: "hub-ny",
      originAddress: "450 Port Newark Rd, Newark, NJ",
      destinationAddress: "1700 Market St, Philadelphia, PA",
      destinationLat: 39.9526,
      destinationLng: -75.1652,
      weightKg: 1250,
      volumeM3: 8.4,
      priority: "EXPRESS",
      status: "IN_TRANSIT",
      assignedDriverId: "drv-101",
      assignedVehicleId: "veh-201",
      etaIso: iso(72),
      promisedByIso: iso(120),
      latestPosition: pos1,
      stops: [
        {
          id: "stp-1",
          sequence: 1,
          label: "Princeton Medical Depot",
          address: "100 Nassau St, Princeton, NJ",
          lat: 40.3573,
          lng: -74.6672,
          demandKg: 420,
          windowStartIso: iso(-30),
          windowEndIso: iso(45),
          completed: true,
        },
        {
          id: "stp-2",
          sequence: 2,
          label: "Acme Flagship Distribution",
          address: "1700 Market St, Philadelphia, PA",
          lat: 39.9526,
          lng: -75.1652,
          demandKg: 830,
          windowStartIso: iso(30),
          windowEndIso: iso(120),
          completed: false,
        },
      ],
      deliveryProof: null,
      createdAt: iso(-180),
      updatedAt: iso(-6),
    },
    {
      id: "shp-9002",
      trackingCode: "RS-2026-9002",
      customerName: "BioMed Northeast",
      customerEmail: "ops@biomed-ne.org",
      originHubId: "hub-phl",
      originAddress: "2100 Pattison Ave, Philadelphia, PA",
      destinationAddress: "800 Boylston St, Boston, MA",
      destinationLat: 42.3601,
      destinationLng: -71.0589,
      weightKg: 980,
      volumeM3: 6.2,
      priority: "COLD_CHAIN",
      status: "DELAYED",
      assignedDriverId: "drv-103",
      assignedVehicleId: "veh-203",
      etaIso: iso(165),
      promisedByIso: iso(110),
      latestPosition: pos2,
      stops: [
        {
          id: "stp-3",
          sequence: 1,
          label: "New Haven Cold Relay",
          address: "50 Long Wharf Dr, New Haven, CT",
          lat: 41.3083,
          lng: -72.9279,
          demandKg: 980,
          windowStartIso: iso(45),
          windowEndIso: iso(110),
          completed: false,
        },
      ],
      deliveryProof: null,
      createdAt: iso(-240),
      updatedAt: iso(-9),
    },
    {
      id: "shp-9003",
      trackingCode: "RS-2026-9003",
      customerName: "Jordan Avery",
      customerEmail: "jordan.avery@acme-retail.com",
      originHubId: "hub-ny",
      originAddress: "450 Port Newark Rd, Newark, NJ",
      destinationAddress: "350 5th Ave, New York, NY",
      destinationLat: 40.7484,
      destinationLng: -73.9857,
      weightKg: 460,
      volumeM3: 3.1,
      priority: "STANDARD",
      status: "CREATED",
      assignedDriverId: null,
      assignedVehicleId: null,
      etaIso: iso(180),
      promisedByIso: iso(240),
      latestPosition: null,
      stops: [
        {
          id: "stp-4",
          sequence: 1,
          label: "Midtown Retail Dock B",
          address: "350 5th Ave, New York, NY",
          lat: 40.7484,
          lng: -73.9857,
          demandKg: 460,
          windowStartIso: iso(60),
          windowEndIso: iso(240),
          completed: false,
        },
      ],
      deliveryProof: null,
      createdAt: iso(-40),
      updatedAt: iso(-40),
    },
    {
      id: "shp-9004",
      trackingCode: "RS-2026-9004",
      customerName: "Atlantic Hardware Co",
      customerEmail: "receiving@atlantichardware.com",
      originHubId: "hub-ny",
      originAddress: "450 Port Newark Rd, Newark, NJ",
      destinationAddress: "120 Exchange Pl, Jersey City, NJ",
      destinationLat: 40.7165,
      destinationLng: -74.0341,
      weightKg: 610,
      volumeM3: 4.5,
      priority: "STANDARD",
      status: "DELIVERED",
      assignedDriverId: "drv-102",
      assignedVehicleId: "veh-202",
      etaIso: iso(-70),
      promisedByIso: iso(-50),
      latestPosition: {
        eventId: "gps-seed-4",
        lat: 40.7165,
        lng: -74.0341,
        speedKmh: 0,
        headingDeg: 0,
        eventTimestamp: iso(-72),
        receivedAt: iso(-72),
        source: "SIMULATED",
        appliedAsLatest: true,
        quarantined: false,
      },
      stops: [],
      deliveryProof: {
        id: "pod-9004",
        shipmentId: "shp-9004",
        recipientName: "K. Morales (Dock Supervisor)",
        signatureText: "K. Morales",
        otpCode: "4829",
        photoDataRef: "pod-evidence://shp-9004-bay3.jpg",
        notes: "2 pallets verified intact and scanned into Jersey City dock.",
        capturedByUserId: "usr-drv-2",
        capturedAt: iso(-71),
      },
      createdAt: iso(-320),
      updatedAt: iso(-71),
    },
  ];

  const maintenance: MaintenanceRecord[] = [
    {
      id: "mnt-1",
      vehicleId: "veh-204",
      title: "ABS brake sensor & rear axle inspection",
      severity: "CRITICAL",
      status: "IN_PROGRESS",
      costUsd: 1180,
      reportedAt: iso(-420),
    },
    {
      id: "mnt-2",
      vehicleId: "veh-201",
      title: "60,000 km scheduled preventive oil & tire rotation",
      severity: "ROUTINE",
      status: "RESOLVED",
      costUsd: 340,
      reportedAt: iso(-4320),
      resolvedAt: iso(-4000),
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: "ntf-1",
      shipmentId: "shp-9001",
      channel: "EMAIL",
      recipient: "jordan.avery@acme-retail.com",
      subject: "Shipment RS-2026-9001 is in transit (ETA 72 mins)",
      status: "SENT",
      attempts: 1,
      createdAt: iso(-30),
    },
    {
      id: "ntf-2",
      shipmentId: "shp-9002",
      channel: "WEBHOOK",
      recipient: "https://sandbox.routesphere.local/webhooks/biomed",
      subject: "Delay Alert: RS-2026-9002 behind promised cold-chain window",
      status: "DEAD_LETTER",
      attempts: 3,
      lastError: "503 Service Unavailable from downstream partner webhook",
      createdAt: iso(-8),
    },
  ];

  const transitions: StatusTransitionLog[] = [
    {
      id: "trn-1",
      shipmentId: "shp-9001",
      fromStatus: "ASSIGNED",
      toStatus: "IN_TRANSIT",
      reason: "Departed Newark hub dock 4",
      actorUserId: "usr-drv-1",
      actorRole: "driver",
      correlationId: "seed-corr-1",
      occurredAt: iso(-85),
    },
    {
      id: "trn-2",
      shipmentId: "shp-9002",
      fromStatus: "IN_TRANSIT",
      toStatus: "DELAYED",
      reason: "I-95 corridor congestion near New Haven",
      actorUserId: "usr-disp-1",
      actorRole: "dispatcher",
      correlationId: "seed-corr-2",
      occurredAt: iso(-12),
    },
  ];

  return {
    hubs,
    vehicles,
    drivers,
    shipments,
    gpsHistory: {
      "shp-9001": [pos1],
      "shp-9002": [pos2],
    },
    transitions,
    maintenance,
    notifications,
    idempotencyCache: {},
  };
}

const globalForStore = globalThis as unknown as { __routeSphereStore?: StoreState };

export function getStore(): StoreState {
  if (!globalForStore.__routeSphereStore) {
    globalForStore.__routeSphereStore = createInitialState();
  }
  return globalForStore.__routeSphereStore;
}

export function resetStore(): StoreState {
  globalForStore.__routeSphereStore = createInitialState();
  return globalForStore.__routeSphereStore;
}

export function getShipmentsForUser(user: AuthUser): Shipment[] {
  const store = getStore();
  switch (user.role) {
    case "fleet_admin":
    case "dispatcher":
    case "warehouse_operator":
      return store.shipments;
    case "driver":
      return store.shipments.filter((s) => s.assignedDriverId === user.driverId);
    case "customer":
      return store.shipments
        .filter((s) => s.customerEmail.toLowerCase() === user.email.toLowerCase())
        .map((s) => sanitizeShipmentForCustomer(s));
  }
}

export function sanitizeShipmentForCustomer(s: Shipment): Shipment {
  return {
    ...s,
    latestPosition: s.latestPosition
      ? {
          ...s.latestPosition,
          // Coarse privacy-preserving coordinates (2 decimal places ~1.1km precision) for customers
          lat: Number(s.latestPosition.lat.toFixed(2)),
          lng: Number(s.latestPosition.lng.toFixed(2)),
          eventId: "redacted",
        }
      : null,
  };
}

export function createShipmentRecord(params: {
  customerName: string;
  customerEmail: string;
  originHubId: string;
  destinationAddress: string;
  destinationLat: number;
  destinationLng: number;
  weightKg: number;
  volumeM3: number;
  priority: "STANDARD" | "EXPRESS" | "COLD_CHAIN";
  idempotencyKey?: string | null;
  actor: AuthUser;
  correlationId: string;
}): { status: number; body: unknown } {
  const store = getStore();
  if (params.idempotencyKey && store.idempotencyCache[params.idempotencyKey]) {
    return store.idempotencyCache[params.idempotencyKey];
  }
  const hub = store.hubs.find((h) => h.id === params.originHubId);
  if (!hub) {
    return { status: 404, body: { error: { code: "HUB_NOT_FOUND", message: "Origin warehouse hub not found." } } };
  }
  const eta = estimateEtaIso(hub.lat, hub.lng, params.destinationLat, params.destinationLng);
  const id = `shp-${9005 + store.shipments.length}`;
  const trackingCode = `RS-2026-${9005 + store.shipments.length}`;
  const now = new Date().toISOString();
  const shipment: Shipment = {
    id,
    trackingCode,
    customerName: params.customerName,
    customerEmail: params.customerEmail,
    originHubId: hub.id,
    originAddress: `${hub.name}, ${hub.city}`,
    destinationAddress: params.destinationAddress,
    destinationLat: params.destinationLat,
    destinationLng: params.destinationLng,
    weightKg: params.weightKg,
    volumeM3: params.volumeM3,
    priority: params.priority,
    status: "CREATED",
    assignedDriverId: null,
    assignedVehicleId: null,
    etaIso: eta.etaIso,
    promisedByIso: new Date(Date.now() + 240 * 60_000).toISOString(),
    latestPosition: null,
    stops: [
      {
        id: `stp-${crypto.randomUUID().slice(0, 6)}`,
        sequence: 1,
        label: params.customerName,
        address: params.destinationAddress,
        lat: params.destinationLat,
        lng: params.destinationLng,
        demandKg: params.weightKg,
        windowStartIso: now,
        windowEndIso: new Date(Date.now() + 240 * 60_000).toISOString(),
        completed: false,
      },
    ],
    deliveryProof: null,
    createdAt: now,
    updatedAt: now,
  };
  store.shipments.unshift(shipment);
  store.transitions.unshift({
    id: `trn-${crypto.randomUUID().slice(0, 8)}`,
    shipmentId: shipment.id,
    fromStatus: null,
    toStatus: "CREATED",
    reason: "Shipment order created",
    actorUserId: params.actor.id,
    actorRole: params.actor.role,
    correlationId: params.correlationId,
    occurredAt: now,
  });

  const response = { status: 201, body: { data: shipment, correlationId: params.correlationId } };
  if (params.idempotencyKey) {
    store.idempotencyCache[params.idempotencyKey] = response;
  }
  return response;
}

export function dispatchShipmentRecord(params: {
  shipmentId: string;
  driverId: string;
  vehicleId: string;
  idempotencyKey?: string | null;
  actor: AuthUser;
  correlationId: string;
}): { status: number; body: unknown } {
  const store = getStore();
  const cacheKey = params.idempotencyKey ? `dispatch:${params.shipmentId}:${params.idempotencyKey}` : null;
  if (cacheKey && store.idempotencyCache[cacheKey]) {
    return store.idempotencyCache[cacheKey];
  }

  const shipment = store.shipments.find((s) => s.id === params.shipmentId);
  if (!shipment) {
    return { status: 404, body: { error: { code: "SHIPMENT_NOT_FOUND", message: "Shipment not found." } } };
  }
  const vehicle = store.vehicles.find((v) => v.id === params.vehicleId);
  if (!vehicle) {
    return { status: 404, body: { error: { code: "VEHICLE_NOT_FOUND", message: "Vehicle not found." } } };
  }
  const driver = store.drivers.find((d) => d.id === params.driverId);
  if (!driver) {
    return { status: 404, body: { error: { code: "DRIVER_NOT_FOUND", message: "Driver not found." } } };
  }

  if (vehicle.status === "MAINTENANCE" || vehicle.status === "RETIRED") {
    return {
      status: 409,
      body: {
        error: {
          code: "VEHICLE_IN_MAINTENANCE",
          message: `Vehicle ${vehicle.code} is currently ${vehicle.status} and cannot be dispatched.`,
        },
      },
    };
  }
  if (shipment.weightKg > vehicle.maxWeightKg) {
    return {
      status: 422,
      body: {
        error: {
          code: "CAPACITY_EXCEEDED",
          message: `Cargo weight ${shipment.weightKg} kg exceeds ${vehicle.code} max capacity ${vehicle.maxWeightKg} kg.`,
        },
      },
    };
  }

  const activeConflictVehicle = store.shipments.find(
    (s) =>
      s.id !== shipment.id &&
      s.assignedVehicleId === vehicle.id &&
      !["DELIVERED", "CANCELLED", "FAILED"].includes(s.status)
  );
  if (activeConflictVehicle) {
    return {
      status: 409,
      body: {
        error: {
          code: "CONCURRENT_VEHICLE_CONFLICT",
          message: `Vehicle ${vehicle.code} is already actively assigned to shipment ${activeConflictVehicle.trackingCode}.`,
        },
      },
    };
  }

  const activeConflictDriver = store.shipments.find(
    (s) =>
      s.id !== shipment.id &&
      s.assignedDriverId === driver.id &&
      !["DELIVERED", "CANCELLED", "FAILED"].includes(s.status)
  );
  if (activeConflictDriver) {
    return {
      status: 409,
      body: {
        error: {
          code: "CONCURRENT_DRIVER_CONFLICT",
          message: `Driver ${driver.name} is already actively assigned to shipment ${activeConflictDriver.trackingCode}.`,
        },
      },
    };
  }

  const transitionCheck = validateStatusTransition(shipment.status, "ASSIGNED", params.actor.role);
  if (!transitionCheck.ok) {
    return {
      status: transitionCheck.statusCode,
      body: { error: { code: transitionCheck.code, message: transitionCheck.message } },
    };
  }

  const now = new Date().toISOString();
  const prevStatus = shipment.status;
  shipment.assignedDriverId = driver.id;
  shipment.assignedVehicleId = vehicle.id;
  shipment.status = "ASSIGNED";
  shipment.updatedAt = now;
  vehicle.status = "ON_ROUTE";
  driver.status = "ON_DUTY";
  driver.assignedVehicleId = vehicle.id;

  store.transitions.unshift({
    id: `trn-${crypto.randomUUID().slice(0, 8)}`,
    shipmentId: shipment.id,
    fromStatus: prevStatus,
    toStatus: "ASSIGNED",
    reason: `Dispatched to ${driver.name} (${vehicle.code})`,
    actorUserId: params.actor.id,
    actorRole: params.actor.role,
    correlationId: params.correlationId,
    occurredAt: now,
  });

  store.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    shipmentId: shipment.id,
    channel: "EMAIL",
    recipient: shipment.customerEmail,
    subject: `Dispatch confirmed for ${shipment.trackingCode} (${vehicle.code})`,
    status: "SENT",
    attempts: 1,
    createdAt: now,
  });

  const response = { status: 200, body: { data: shipment, correlationId: params.correlationId } };
  if (cacheKey) store.idempotencyCache[cacheKey] = response;
  return response;
}

export function transitionShipmentStatus(params: {
  shipmentId: string;
  toStatus: ShipmentStatus;
  reason: string;
  actor: AuthUser;
  correlationId: string;
}): { status: number; body: unknown } {
  const store = getStore();
  const shipment = store.shipments.find((s) => s.id === params.shipmentId);
  if (!shipment) {
    return { status: 404, body: { error: { code: "SHIPMENT_NOT_FOUND", message: "Shipment not found." } } };
  }
  if (params.actor.role === "driver" && shipment.assignedDriverId !== params.actor.driverId) {
    return {
      status: 403,
      body: {
        error: {
          code: "FORBIDDEN_DRIVER_SCOPE",
          message: "Drivers may only update shipments assigned to them.",
        },
      },
    };
  }
  const check = validateStatusTransition(shipment.status, params.toStatus, params.actor.role);
  if (!check.ok) {
    return { status: check.statusCode, body: { error: { code: check.code, message: check.message } } };
  }

  const now = new Date().toISOString();
  const prevStatus = shipment.status;
  shipment.status = params.toStatus;
  shipment.updatedAt = now;

  if (["DELIVERED", "CANCELLED", "FAILED"].includes(params.toStatus)) {
    const vehicle = store.vehicles.find((v) => v.id === shipment.assignedVehicleId);
    if (vehicle && vehicle.status === "ON_ROUTE") vehicle.status = "AVAILABLE";
    const driver = store.drivers.find((d) => d.id === shipment.assignedDriverId);
    if (driver && driver.status === "ON_DUTY") driver.status = "AVAILABLE";
  }

  store.transitions.unshift({
    id: `trn-${crypto.randomUUID().slice(0, 8)}`,
    shipmentId: shipment.id,
    fromStatus: prevStatus,
    toStatus: params.toStatus,
    reason: params.reason,
    actorUserId: params.actor.id,
    actorRole: params.actor.role,
    correlationId: params.correlationId,
    occurredAt: now,
  });

  return { status: 200, body: { data: shipment, correlationId: params.correlationId } };
}

export function ingestGpsForShipment(params: {
  shipmentId: string;
  eventId?: string;
  lat: number;
  lng: number;
  speedKmh: number;
  headingDeg?: number;
  eventTimestamp: string;
  source?: "SIMULATED" | "DEVICE" | "WEBHOOK";
  actor: AuthUser;
  correlationId: string;
}): { status: number; body: unknown } {
  const store = getStore();
  const shipment = store.shipments.find((s) => s.id === params.shipmentId);
  if (!shipment) {
    return { status: 404, body: { error: { code: "SHIPMENT_NOT_FOUND", message: "Shipment not found." } } };
  }
  if (params.actor.role === "driver" && shipment.assignedDriverId !== params.actor.driverId) {
    return {
      status: 403,
      body: {
        error: {
          code: "FORBIDDEN_DRIVER_TELEMETRY",
          message: "Drivers may only report GPS telemetry for their assigned shipment.",
        },
      },
    };
  }

  const history = store.gpsHistory[shipment.id] || (store.gpsHistory[shipment.id] = []);
  const outcome = resolveGpsEvent(history, shipment.latestPosition, {
    eventId: params.eventId,
    lat: params.lat,
    lng: params.lng,
    speedKmh: params.speedKmh,
    headingDeg: params.headingDeg,
    eventTimestamp: params.eventTimestamp,
    source: params.source,
  });

  if (outcome.position) {
    history.push(outcome.position);
  }
  if (!outcome.accepted) {
    return {
      status: 422,
      body: {
        error: { code: "GPS_TELEMETRY_REJECTED", message: outcome.reason },
        quarantined: outcome.quarantined,
        latestPosition: shipment.latestPosition,
        correlationId: params.correlationId,
      },
    };
  }

  shipment.latestPosition = outcome.nextLatest ?? shipment.latestPosition;
  if (!outcome.duplicate && !outcome.outOfOrder && shipment.latestPosition) {
    const eta = estimateEtaIso(
      shipment.latestPosition.lat,
      shipment.latestPosition.lng,
      shipment.destinationLat,
      shipment.destinationLng,
      Math.max(params.speedKmh, 42)
    );
    shipment.etaIso = eta.etaIso;
    shipment.updatedAt = new Date().toISOString();
    const vehicle = store.vehicles.find((v) => v.id === shipment.assignedVehicleId);
    if (vehicle) {
      vehicle.currentLat = shipment.latestPosition.lat;
      vehicle.currentLng = shipment.latestPosition.lng;
    }
    if (Date.parse(shipment.etaIso) > Date.parse(shipment.promisedByIso) && shipment.status === "IN_TRANSIT") {
      shipment.status = "DELAYED";
    }
  }

  return {
    status: 200,
    body: {
      data: {
        accepted: outcome.accepted,
        duplicate: outcome.duplicate,
        outOfOrder: outcome.outOfOrder,
        reason: outcome.reason,
        latestPosition: shipment.latestPosition,
        etaIso: shipment.etaIso,
        historyCount: history.length,
      },
      correlationId: params.correlationId,
    },
  };
}

export function submitDeliveryProof(params: {
  shipmentId: string;
  recipientName: string;
  signatureText: string;
  otpCode: string;
  notes: string;
  actor: AuthUser;
  correlationId: string;
}): { status: number; body: unknown } {
  const store = getStore();
  const shipment = store.shipments.find((s) => s.id === params.shipmentId);
  if (!shipment) {
    return { status: 404, body: { error: { code: "SHIPMENT_NOT_FOUND", message: "Shipment not found." } } };
  }
  if (params.actor.role === "driver" && shipment.assignedDriverId !== params.actor.driverId) {
    return {
      status: 403,
      body: { error: { code: "FORBIDDEN_POD_DRIVER", message: "Cannot submit POD for unassigned shipment." } },
    };
  }
  if (!["IN_TRANSIT", "OUT_FOR_DELIVERY", "DELAYED", "PICKED_UP"].includes(shipment.status)) {
    return {
      status: 422,
      body: {
        error: {
          code: "INVALID_POD_STATE",
          message: `Cannot capture proof of delivery while shipment is in '${shipment.status}'.`,
        },
      },
    };
  }

  const now = new Date().toISOString();
  const pod: DeliveryProof = {
    id: `pod-${crypto.randomUUID().slice(0, 8)}`,
    shipmentId: shipment.id,
    recipientName: params.recipientName,
    signatureText: params.signatureText,
    otpCode: params.otpCode,
    photoDataRef: `pod-evidence://${shipment.id}-${Date.now()}.jpg`,
    notes: params.notes,
    capturedByUserId: params.actor.id,
    capturedAt: now,
  };
  const prevStatus = shipment.status;
  shipment.deliveryProof = pod;
  shipment.status = "DELIVERED";
  shipment.updatedAt = now;

  const vehicle = store.vehicles.find((v) => v.id === shipment.assignedVehicleId);
  if (vehicle && vehicle.status === "ON_ROUTE") vehicle.status = "AVAILABLE";
  const driver = store.drivers.find((d) => d.id === shipment.assignedDriverId);
  if (driver && driver.status === "ON_DUTY") {
    driver.status = "AVAILABLE";
    driver.completedDeliveries += 1;
  }

  store.transitions.unshift({
    id: `trn-${crypto.randomUUID().slice(0, 8)}`,
    shipmentId: shipment.id,
    fromStatus: prevStatus,
    toStatus: "DELIVERED",
    reason: `POD captured by ${params.actor.name} (recipient: ${params.recipientName})`,
    actorUserId: params.actor.id,
    actorRole: params.actor.role,
    correlationId: params.correlationId,
    occurredAt: now,
  });

  return { status: 200, body: { data: { shipment, deliveryProof: pod }, correlationId: params.correlationId } };
}
