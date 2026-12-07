import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hasRole, resolveRequestUser } from "@/lib/auth";
import { createCorrelationId } from "@/lib/logger";
import { getStore } from "@/lib/store";

const NotifySchema = z.object({
  action: z.enum(["SEND", "RETRY_DLQ"]).default("SEND"),
  notificationId: z.string().optional(),
  shipmentId: z.string().optional(),
  channel: z.enum(["EMAIL", "SMS", "WEBHOOK"]).default("EMAIL"),
  recipient: z.string().min(3).optional(),
  subject: z.string().min(3).optional(),
  simulateProviderOutage: z.boolean().default(false),
});

export async function GET(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["dispatcher", "fleet_admin", "warehouse_operator"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Notification queue unavailable for this role." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  return NextResponse.json({ data: getStore().notifications, correlationId });
}

export async function POST(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["dispatcher", "fleet_admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Only dispatchers or fleet admins may trigger or replay notifications." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  try {
    const parsed = NotifySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid notification payload." }, correlationId },
        { status: 400 }
      );
    }
    const store = getStore();
    if (parsed.data.action === "RETRY_DLQ") {
      const target = store.notifications.find(
        (n) => n.id === parsed.data.notificationId || n.status === "DEAD_LETTER"
      );
      if (!target) {
        return NextResponse.json(
          { error: { code: "NOT_FOUND", message: "No dead-letter notification found to replay." }, correlationId },
          { status: 404 }
        );
      }
      target.attempts += 1;
      if (parsed.data.simulateProviderOutage) {
        target.status = "DEAD_LETTER";
        target.lastError = "503 Simulated upstream notification outage during replay";
        return NextResponse.json({ data: target, replayed: false, correlationId }, { status: 502 });
      }
      target.status = "SENT";
      target.lastError = undefined;
      return NextResponse.json({ data: target, replayed: true, correlationId });
    }

    const item = {
      id: `ntf-${crypto.randomUUID().slice(0, 6)}`,
      shipmentId: parsed.data.shipmentId || "shp-9001",
      channel: parsed.data.channel,
      recipient: parsed.data.recipient || "ops@routesphere.io",
      subject: parsed.data.subject || "RouteSphere operational alert",
      status: parsed.data.simulateProviderOutage ? ("DEAD_LETTER" as const) : ("SENT" as const),
      attempts: parsed.data.simulateProviderOutage ? 3 : 1,
      lastError: parsed.data.simulateProviderOutage
        ? "Provider timeout after 3 exponential backoff attempts"
        : undefined,
      createdAt: new Date().toISOString(),
    };
    store.notifications.unshift(item);
    return NextResponse.json(
      { data: item, mode: "sandbox-mock", correlationId },
      { status: parsed.data.simulateProviderOutage ? 502 : 201 }
    );
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed JSON payload." }, correlationId },
      { status: 400 }
    );
  }
}
