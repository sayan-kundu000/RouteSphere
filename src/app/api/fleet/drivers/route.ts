import { NextResponse } from "next/server";
import { hasRole, resolveRequestUser } from "@/lib/auth";
import { createCorrelationId } from "@/lib/logger";
import { getStore } from "@/lib/store";

export async function GET(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["dispatcher", "fleet_admin", "warehouse_operator"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Driver roster restricted to operations roles." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  return NextResponse.json({ data: getStore().drivers, correlationId });
}
