import crypto from "crypto";

export interface LogEntry {
  timestamp: string;
  level: "INFO" | "WARN" | "ERROR";
  correlationId: string;
  service: string;
  event: string;
  details?: Record<string, unknown>;
}

const REDACT_KEYS = new Set(["password", "secret", "token", "authorization", "apikey", "jwt"]);

function sanitize(obj?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!obj) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (REDACT_KEYS.has(k.toLowerCase())) {
      out[k] = "[REDACTED]";
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = sanitize(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function createCorrelationId(incoming?: string | null): string {
  return incoming && incoming.trim().length > 0 ? incoming.trim() : `req-${crypto.randomUUID().slice(0, 12)}`;
}

export function logStructured(
  level: LogEntry["level"],
  correlationId: string,
  event: string,
  details?: Record<string, unknown>
): LogEntry {
  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    correlationId,
    service: "routesphere-web",
    event,
    details: sanitize(details),
  };
  if (process.env.NODE_ENV !== "test") {
    console.log(JSON.stringify(entry));
  }
  return entry;
}
