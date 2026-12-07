import crypto from "crypto";
import { AuthUser, UserRole } from "./types";

const DEV_JWT_FALLBACK = "routesphere-dev-signing-key-change-in-production";

function getSigningSecret(): string {
  return process.env.JWT_SECRET || DEV_JWT_FALLBACK;
}

export const DEMO_USERS: Record<UserRole, AuthUser> = {
  dispatcher: {
    id: "usr-disp-1",
    name: "Elena Vance",
    email: "elena.dispatcher@routesphere.io",
    role: "dispatcher",
  },
  driver: {
    id: "usr-drv-1",
    name: "Marcus Cole",
    email: "marcus.driver@routesphere.io",
    role: "driver",
    driverId: "drv-101",
  },
  warehouse_operator: {
    id: "usr-wh-1",
    name: "Priya Nair",
    email: "priya.warehouse@routesphere.io",
    role: "warehouse_operator",
    warehouseId: "hub-ny",
  },
  customer: {
    id: "usr-cust-1",
    name: "Jordan Avery",
    email: "jordan.avery@acme-retail.com",
    role: "customer",
  },
  fleet_admin: {
    id: "usr-adm-1",
    name: "Vikram Rao",
    email: "vikram.admin@routesphere.io",
    role: "fleet_admin",
  },
};

const revokedTokens = new Set<string>();

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export function signToken(user: AuthUser, ttlSeconds = 3600): string {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      driverId: user.driverId,
      warehouseId: user.warehouseId,
      jti: crypto.randomUUID(),
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    })
  );
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(`${header}.${payload}`)
    .digest();
  return `${header}.${payload}.${b64url(sig)}`;
}

export function verifyToken(token: string): AuthUser | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  const expected = b64url(
    crypto.createHmac("sha256", getSigningSecret()).update(`${header}.${payload}`).digest()
  );
  if (signature !== expected) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return {
      id: decoded.sub,
      name: decoded.name,
      email: decoded.email,
      role: decoded.role,
      driverId: decoded.driverId,
      warehouseId: decoded.warehouseId,
    };
  } catch {
    return null;
  }
}

export function revokeToken(token: string): void {
  if (token) revokedTokens.add(token);
}

/**
 * Extracts authenticated user from Authorization Bearer JWT or explicit x-demo-role header
 * ONLY for documented evaluation demo flows when no Bearer token is provided.
 * Never trusts client-supplied arbitrary user IDs when a JWT is present.
 */
export function resolveRequestUser(headers: Headers): AuthUser | null {
  const authHeader = headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    return verifyToken(token);
  }
  const demoRole = headers.get("x-demo-role") as UserRole | null;
  if (demoRole && demoRole in DEMO_USERS) {
    return DEMO_USERS[demoRole];
  }
  return null;
}

export function hasRole(user: AuthUser | null, allowed: UserRole[]): user is AuthUser {
  return Boolean(user && allowed.includes(user.role));
}
