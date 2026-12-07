import { NextResponse } from "next/server";

const OPENAPI_SPEC = {
  openapi: "3.1.0",
  info: {
    title: "RouteSphere Logistics & Fleet Tracking API",
    version: "1.0.0",
    description:
      "REST API for shipment lifecycle, fleet/driver dispatch, warehouse staging, route optimization, out-of-order-safe GPS telemetry, ETA projection, delivery proof, maintenance, and webhook notifications.",
  },
  servers: [
    { url: "http://localhost:3000/api", description: "Local Next.js Full-Stack Server" },
    { url: "http://localhost:4000/api/v1", description: "Standalone Express Core API" },
    { url: "http://localhost:8000", description: "Python FastAPI Tracking & Optimization Service" },
  ],
  components: {
    securitySchemes: {
      BearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
  },
  paths: {
    "/health": { get: { summary: "Service health probe", tags: ["Observability"], responses: { "200": { description: "Healthy" } } } },
    "/ready": { get: { summary: "Service readiness probe", tags: ["Observability"], responses: { "200": { description: "Ready" } } } },
    "/auth/login": { post: { summary: "Issue JWT + refresh token for user role", tags: ["Auth"], responses: { "200": { description: "Token pair issued" } } } },
    "/auth/refresh": { post: { summary: "Rotate or revoke refresh token", tags: ["Auth"], responses: { "200": { description: "Token rotated/revoked" } } } },
    "/shipments": {
      get: { summary: "List RBAC-scoped paginated shipments", tags: ["Shipments"], security: [{ BearerAuth: [] }], responses: { "200": { description: "Paginated shipments" } } },
      post: { summary: "Create shipment order (supports Idempotency-Key)", tags: ["Shipments"], security: [{ BearerAuth: [] }], responses: { "201": { description: "Shipment created" } } },
    },
    "/shipments/{id}/dispatch": {
      post: { summary: "Assign driver & vehicle with conflict/maintenance guards", tags: ["Dispatch"], security: [{ BearerAuth: [] }], responses: { "200": { description: "Dispatched" }, "409": { description: "Conflict or maintenance block" } } },
    },
    "/shipments/{id}/status": {
      patch: { summary: "Transition shipment status via strict state machine", tags: ["Shipments"], security: [{ BearerAuth: [] }], responses: { "200": { description: "Transitioned" }, "422": { description: "Invalid transition" } } },
    },
    "/shipments/{id}/pod": {
      post: { summary: "Capture proof of delivery (signature, OTP, photo ref)", tags: ["Delivery Proof"], security: [{ BearerAuth: [] }], responses: { "200": { description: "POD recorded" } } },
    },
    "/fleet/vehicles": {
      get: { summary: "List fleet vehicles", tags: ["Fleet"], responses: { "200": { description: "Vehicles" } } },
      post: { summary: "Register new vehicle (fleet_admin only)", tags: ["Fleet"], responses: { "201": { description: "Vehicle added" } } },
    },
    "/fleet/maintenance": {
      get: { summary: "List vehicle maintenance logs", tags: ["Maintenance"], responses: { "200": { description: "Records" } } },
      post: { summary: "Create maintenance log (auto-grounds HIGH/CRITICAL vehicles)", tags: ["Maintenance"], responses: { "201": { description: "Maintenance logged" } } },
    },
    "/routes/optimize": {
      post: { summary: "Optimize multi-stop route sequence with capacity & time windows", tags: ["Route Planning"], responses: { "200": { description: "Optimized stop sequence" } } },
    },
    "/tracking/events": {
      post: { summary: "Ingest GPS telemetry (handles duplicate, out-of-order, and impossible jumps)", tags: ["GPS & Tracking"], responses: { "200": { description: "GPS processed" }, "422": { description: "Anomaly quarantined" } } },
    },
    "/tracking/eta/{shipmentId}": {
      get: { summary: "Calculate real-time ETA and remaining corridor distance", tags: ["ETA"], responses: { "200": { description: "Live ETA" } } },
    },
    "/labels": {
      post: { summary: "Generate ZPL/JSON shipping label (sandbox mock)", tags: ["Integrations"], responses: { "200": { description: "Shipping label payload" } } },
    },
    "/notifications": {
      get: { summary: "Inspect notification queue & dead-letter items", tags: ["Notifications"], responses: { "200": { description: "Notification queue" } } },
      post: { summary: "Send notification or replay DLQ message", tags: ["Notifications"], responses: { "201": { description: "Sent or replayed" } } },
    },
    "/track/{code}": {
      get: { summary: "Customer-safe tracking portal lookup (redacts sensitive GPS history)", tags: ["Customer Tracking"], responses: { "200": { description: "Sanitized tracking summary" } } },
    },
  },
};

export async function GET() {
  return NextResponse.json(OPENAPI_SPEC);
}
