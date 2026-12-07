import cors from "cors";
import express from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { ALLOWED_TRANSITIONS, createApiStore, Role } from "./domain.js";
import {
  generateShippingLabelSandbox,
  geocodeAddressSandbox,
  sendNotificationWithRetry,
} from "./integrations.js";
import { IdempotentWorkerQueue } from "./worker.js";

const JWT_SECRET = process.env.JWT_SECRET || "routesphere-dev-signing-key-change-in-production";

export function buildExpressApp() {
  const app = express();
  const store = createApiStore();
  const worker = new IdempotentWorkerQueue();

  app.use(cors());
  app.use(express.json());

  app.use((req, res, next) => {
    const corr = (req.headers["x-correlation-id"] as string) || `exp-${Date.now()}`;
    res.setHeader("x-correlation-id", corr);
    next();
  });

  function requireAuth(allowed: Role[]) {
    return (req: express.Request, res: express.Response, next: express.NextFunction) => {
      const auth = req.headers.authorization;
      let role: Role | null = null;
      let driverId: string | undefined;
      if (auth?.startsWith("Bearer ")) {
        try {
          const decoded = jwt.verify(auth.slice(7), JWT_SECRET) as { role: Role; driverId?: string };
          role = decoded.role;
          driverId = decoded.driverId;
        } catch {
          return res.status(401).json({ error: { code: "INVALID_TOKEN", message: "JWT expired or invalid." } });
        }
      } else if (req.headers["x-demo-role"]) {
        role = req.headers["x-demo-role"] as Role;
        driverId = role === "driver" ? "drv-101" : undefined;
      }
      if (!role) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Auth required." } });
      if (!allowed.includes(role)) {
        return res.status(403).json({ error: { code: "FORBIDDEN", message: `Role ${role} forbidden.` } });
      }
      (req as express.Request & { user?: { role: Role; driverId?: string } }).user = { role, driverId };
      next();
    };
  }

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "routesphere-express-api", shipments: store.shipments.length });
  });

  app.get("/ready", (_req, res) => {
    res.json({ ready: true });
  });

  app.post("/api/v1/auth/login", (req, res) => {
    const parsed = z.object({ role: z.enum(["dispatcher", "driver", "warehouse_operator", "customer", "fleet_admin"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid role." } });
    const driverId = parsed.data.role === "driver" ? "drv-101" : undefined;
    const token = jwt.sign({ role: parsed.data.role, driverId }, JWT_SECRET, { expiresIn: "1h" });
    res.json({ accessToken: token, role: parsed.data.role });
  });

  app.get("/api/v1/shipments", requireAuth(["dispatcher", "driver", "warehouse_operator", "customer", "fleet_admin"]), (req, res) => {
    const user = (req as express.Request & { user: { role: Role; driverId?: string } }).user;
    const list =
      user.role === "driver"
        ? store.shipments.filter((s) => s.assignedDriverId === user.driverId)
        : store.shipments;
    res.json({ data: list });
  });

  app.post("/api/v1/shipments", requireAuth(["dispatcher", "fleet_admin", "warehouse_operator"]), (req, res) => {
    const key = req.headers["idempotency-key"] as string | undefined;
    if (key && store.idempotency.has(key)) {
      const cached = store.idempotency.get(key)!;
      return res.status(cached.status).json(cached.body);
    }
    const parsed = z
      .object({
        customerEmail: z.string().email(),
        weightKg: z.number().positive().max(25000),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid shipment payload." } });
    }
    const shipment = {
      id: `shp-${9010 + store.shipments.length}`,
      trackingCode: `RS-2026-${9010 + store.shipments.length}`,
      customerEmail: parsed.data.customerEmail,
      weightKg: parsed.data.weightKg,
      status: "CREATED" as const,
      assignedDriverId: null,
      assignedVehicleId: null,
    };
    store.shipments.push(shipment);
    const out = { status: 201, body: { data: shipment } };
    if (key) store.idempotency.set(key, out);
    res.status(201).json(out.body);
  });

  app.post("/api/v1/shipments/:id/dispatch", requireAuth(["dispatcher", "fleet_admin"]), (req, res) => {
    const parsed = z.object({ driverId: z.string().min(2), vehicleId: z.string().min(2) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid dispatch body." } });

    const shipment = store.shipments.find((s) => s.id === req.params.id);
    if (!shipment) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Shipment not found." } });

    const vehicle = store.vehicles.find((v) => v.id === parsed.data.vehicleId);
    if (!vehicle) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Vehicle not found." } });
    if (vehicle.status === "MAINTENANCE") {
      return res.status(409).json({ error: { code: "VEHICLE_IN_MAINTENANCE", message: "Vehicle grounded for maintenance." } });
    }
    if (vehicle.status === "ON_ROUTE") {
      return res.status(409).json({ error: { code: "CONCURRENT_CONFLICT", message: "Vehicle already assigned." } });
    }
    if (!ALLOWED_TRANSITIONS[shipment.status].includes("ASSIGNED")) {
      return res.status(422).json({ error: { code: "INVALID_STATE_TRANSITION", message: "Cannot dispatch from current status." } });
    }

    shipment.assignedDriverId = parsed.data.driverId;
    shipment.assignedVehicleId = parsed.data.vehicleId;
    shipment.status = "ASSIGNED";
    vehicle.status = "ON_ROUTE";
    res.json({ data: shipment });
  });

  app.post("/api/v1/labels", requireAuth(["dispatcher", "warehouse_operator", "fleet_admin"]), async (req, res) => {
    const parsed = z.object({ trackingCode: z.string().min(4), destination: z.string().min(4) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid label payload." } });
    const geo = await geocodeAddressSandbox(parsed.data.destination);
    const label = generateShippingLabelSandbox(parsed.data.trackingCode, parsed.data.destination);
    res.json({ data: { label, geo } });
  });

  app.post("/api/v1/notifications", requireAuth(["dispatcher", "fleet_admin"]), async (req, res) => {
    const parsed = z
      .object({ recipient: z.string().min(3), subject: z.string().min(3), simulateOutage: z.boolean().default(false) })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid notification payload." } });
    const result = await sendNotificationWithRetry(parsed.data);
    if (!result.delivered) {
      await worker.process(
        { id: `job-${Date.now()}`, type: "SEND_NOTIFICATION", payload: parsed.data, idempotencyKey: `key-${Date.now()}` },
        store.shipments
      );
      return res.status(502).json({ error: { code: "PROVIDER_UNAVAILABLE", message: result.error }, deadLettered: true });
    }
    res.status(201).json({ data: result });
  });

  return app;
}
