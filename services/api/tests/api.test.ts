import request from "supertest";
import { describe, expect, it } from "vitest";
import { buildExpressApp } from "../src/app.js";

describe("RouteSphere Express Core API (Assessments 02, 04, 07, 08)", () => {
  it("enforces JWT login, role scoping, idempotent creation, and maintenance/conflict guards", async () => {
    const app = buildExpressApp();

    const unauth = await request(app).get("/api/v1/shipments");
    expect(unauth.status).toBe(401);

    const loginRes = await request(app).post("/api/v1/auth/login").send({ role: "dispatcher" });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.accessToken;

    const create1 = await request(app)
      .post("/api/v1/shipments")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "order-idem-1")
      .send({ customerEmail: "buyer@corp.com", weightKg: 350 });
    expect(create1.status).toBe(201);

    const createDup = await request(app)
      .post("/api/v1/shipments")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "order-idem-1")
      .send({ customerEmail: "buyer@corp.com", weightKg: 350 });
    expect(createDup.status).toBe(201);
    expect(createDup.body.data.id).toBe(create1.body.data.id);

    const maintBlocked = await request(app)
      .post(`/api/v1/shipments/${create1.body.data.id}/dispatch`)
      .set("Authorization", `Bearer ${token}`)
      .send({ driverId: "drv-102", vehicleId: "veh-204" });
    expect(maintBlocked.status).toBe(409);

    const dispatchOk = await request(app)
      .post(`/api/v1/shipments/${create1.body.data.id}/dispatch`)
      .set("Authorization", `Bearer ${token}`)
      .send({ driverId: "drv-102", vehicleId: "veh-202" });
    expect(dispatchOk.status).toBe(200);
    expect(dispatchOk.body.data.status).toBe("ASSIGNED");
  });

  it("handles notification provider outage and dead-letter queue fallback cleanly", async () => {
    const app = buildExpressApp();
    const failRes = await request(app)
      .post("/api/v1/notifications")
      .set("x-demo-role", "dispatcher")
      .send({ recipient: "ops@acme.com", subject: "Delay", simulateOutage: true });
    expect(failRes.status).toBe(502);
    expect(failRes.body.deadLettered).toBe(true);

    const labelRes = await request(app)
      .post("/api/v1/labels")
      .set("x-demo-role", "warehouse_operator")
      .send({ trackingCode: "RS-2026-9001", destination: "Philadelphia PA" });
    expect(labelRes.status).toBe(200);
    expect(labelRes.body.data.label.barcode).toContain("RS");
  });
});
