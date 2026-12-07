import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_USERS, signToken, verifyToken, revokeToken } from "@/lib/auth";
import { optimizeRouteSequence } from "@/lib/route-optimizer";
import {
  createShipmentRecord,
  dispatchShipmentRecord,
  getShipmentsForUser,
  ingestGpsForShipment,
  resetStore,
  submitDeliveryProof,
  transitionShipmentStatus,
} from "@/lib/store";

describe("RouteSphere Domain, Security, Optimization & Incident RCA Tests", () => {
  beforeEach(() => {
    resetStore();
  });

  it("issues, verifies, and revokes HMAC JWT tokens cleanly", () => {
    const token = signToken(DEMO_USERS.dispatcher, 300);
    const parsed = verifyToken(token);
    expect(parsed?.role).toBe("dispatcher");
    revokeToken(token);
    expect(verifyToken(token)).toBeNull();
  });

  it("enforces driver and customer resource-level authorization boundaries (Assessment 04)", () => {
    const driverShipments = getShipmentsForUser(DEMO_USERS.driver);
    expect(driverShipments.every((s) => s.assignedDriverId === "drv-101")).toBe(true);

    const customerShipments = getShipmentsForUser(DEMO_USERS.customer);
    expect(customerShipments.every((s) => s.customerEmail === DEMO_USERS.customer.email)).toBe(true);
    expect(customerShipments[0].latestPosition?.eventId).toBe("redacted");

    // Driver cannot update another driver's shipment
    const forbiddenUpdate = transitionShipmentStatus({
      shipmentId: "shp-9002",
      toStatus: "DELIVERED",
      reason: "Unauthorized attempt",
      actor: DEMO_USERS.driver,
      correlationId: "test-corr-1",
    });
    expect(forbiddenUpdate.status).toBe(403);
  });

  it("enforces shipment state machine, idempotent creation, maintenance block, and concurrent dispatch guard (Assessments 07 & 12)", () => {
    const created1 = createShipmentRecord({
      customerName: "FreshCo",
      customerEmail: "ops@freshco.com",
      originHubId: "hub-ny",
      destinationAddress: "120 Broadway, NY",
      destinationLat: 40.708,
      destinationLng: -74.011,
      weightKg: 900,
      volumeM3: 6,
      priority: "EXPRESS",
      idempotencyKey: "idem-order-1",
      actor: DEMO_USERS.dispatcher,
      correlationId: "test-corr-2",
    });
    expect(created1.status).toBe(201);
    const createdDup = createShipmentRecord({
      customerName: "FreshCo",
      customerEmail: "ops@freshco.com",
      originHubId: "hub-ny",
      destinationAddress: "120 Broadway, NY",
      destinationLat: 40.708,
      destinationLng: -74.011,
      weightKg: 900,
      volumeM3: 6,
      priority: "EXPRESS",
      idempotencyKey: "idem-order-1",
      actor: DEMO_USERS.dispatcher,
      correlationId: "test-corr-2b",
    });
    expect(createdDup.status).toBe(201);
    expect((createdDup.body as { data: { id: string } }).data.id).toBe(
      (created1.body as { data: { id: string } }).data.id
    );

    const id = (created1.body as { data: { id: string } }).data.id;

    // Grounded vehicle (veh-204 in MAINTENANCE) is blocked
    const blockedMaint = dispatchShipmentRecord({
      shipmentId: id,
      driverId: "drv-102",
      vehicleId: "veh-204",
      actor: DEMO_USERS.dispatcher,
      correlationId: "test-corr-3",
    });
    expect(blockedMaint.status).toBe(409);

    // Active vehicle conflict (veh-201 already on shp-9001) is blocked
    const blockedActive = dispatchShipmentRecord({
      shipmentId: id,
      driverId: "drv-102",
      vehicleId: "veh-201",
      actor: DEMO_USERS.dispatcher,
      correlationId: "test-corr-4",
    });
    expect(blockedActive.status).toBe(409);

    // Valid dispatch succeeds
    const okDispatch = dispatchShipmentRecord({
      shipmentId: id,
      driverId: "drv-102",
      vehicleId: "veh-202",
      actor: DEMO_USERS.dispatcher,
      correlationId: "test-corr-5",
    });
    expect(okDispatch.status).toBe(200);

    // Invalid state transition ASSIGNED -> DELIVERED skipped is rejected (422)
    const badTransition = transitionShipmentStatus({
      shipmentId: id,
      toStatus: "DELIVERED",
      reason: "Skip steps",
      actor: DEMO_USERS.fleet_admin,
      correlationId: "test-corr-6",
    });
    expect(badTransition.status).toBe(422);

    // Dispatcher role attempting direct DELIVERED override is blocked (403)
    const roleForbidden = transitionShipmentStatus({
      shipmentId: id,
      toStatus: "DELIVERED",
      reason: "Role guard test",
      actor: DEMO_USERS.dispatcher,
      correlationId: "test-corr-6b",
    });
    expect(roleForbidden.status).toBe(403);
  });

  it("handles Capstone Challenge: out-of-order, duplicate, and impossible GPS telemetry without poisoning latestPosition (Assessment 15)", () => {
    const tBase = Date.now();
    const tNewer = new Date(tBase).toISOString();
    const tOlder = new Date(tBase - 1_800_000).toISOString();

    const newer = ingestGpsForShipment({
      shipmentId: "shp-9001",
      eventId: "cap-gps-newer",
      lat: 40.30,
      lng: -74.70,
      speedKmh: 58,
      eventTimestamp: tNewer,
      actor: DEMO_USERS.driver,
      correlationId: "cap-1",
    });
    expect(newer.status).toBe(200);

    // Duplicate ignored
    const dup = ingestGpsForShipment({
      shipmentId: "shp-9001",
      eventId: "cap-gps-newer",
      lat: 40.30,
      lng: -74.70,
      speedKmh: 58,
      eventTimestamp: tNewer,
      actor: DEMO_USERS.driver,
      correlationId: "cap-2",
    });
    expect((dup.body as { data: { duplicate: boolean } }).data.duplicate).toBe(true);

    // Late out-of-order GPS: appended to history, MUST preserve newer latestPosition
    const late = ingestGpsForShipment({
      shipmentId: "shp-9001",
      eventId: "cap-gps-late",
      lat: 40.55,
      lng: -74.35,
      speedKmh: 50,
      eventTimestamp: tOlder,
      actor: DEMO_USERS.driver,
      correlationId: "cap-3",
    });
    expect(late.status).toBe(200);
    const lateData = (late.body as { data: { outOfOrder: boolean; latestPosition: { eventId: string } } }).data;
    expect(lateData.outOfOrder).toBe(true);
    expect(lateData.latestPosition.eventId).toBe("cap-gps-newer");

    // Impossible speed / teleport jump quarantined (422)
    const impossible = ingestGpsForShipment({
      shipmentId: "shp-9001",
      eventId: "cap-gps-jump",
      lat: 48.85,
      lng: 2.35,
      speedKmh: 920,
      eventTimestamp: new Date(tBase + 60_000).toISOString(),
      actor: DEMO_USERS.driver,
      correlationId: "cap-4",
    });
    expect(impossible.status).toBe(422);
  });

  it("validates route optimization capacity, time windows, and proof-of-delivery flow (Assessments 05 & 02)", () => {
    const feasiblePlan = optimizeRouteSequence({
      originLat: 40.7128,
      originLng: -74.006,
      vehicleCapacityKg: 2000,
      stops: [
        { id: "a", label: "Stop A", lat: 40.70, lng: -73.98, demandKg: 500, windowStartHour: 8, windowEndHour: 12 },
        { id: "b", label: "Stop B", lat: 40.35, lng: -74.66, demandKg: 700, windowStartHour: 9, windowEndHour: 15 },
      ],
    });
    expect(feasiblePlan.feasible).toBe(true);
    expect(feasiblePlan.totalLoadKg).toBe(1200);

    const overloadPlan = optimizeRouteSequence({
      originLat: 40.7128,
      originLng: -74.006,
      vehicleCapacityKg: 600,
      stops: [
        { id: "a", label: "Heavy", lat: 40.70, lng: -73.98, demandKg: 950, windowStartHour: 8, windowEndHour: 12 },
      ],
    });
    expect(overloadPlan.feasible).toBe(false);
    expect(overloadPlan.violations[0]).toContain("exceeds vehicle capacity");

    const pod = submitDeliveryProof({
      shipmentId: "shp-9001",
      recipientName: "Alex Receiver",
      signatureText: "A. Receiver",
      otpCode: "1942",
      notes: "Dock 2 signed",
      actor: DEMO_USERS.driver,
      correlationId: "pod-1",
    });
    expect(pod.status).toBe(200);
  });
});
