import { NextResponse } from "next/server";
import { z } from "zod";
import { DEMO_USERS, signToken } from "@/lib/auth";
import { createCorrelationId, logStructured } from "@/lib/logger";

const LoginSchema = z.object({
  role: z.enum(["dispatcher", "driver", "warehouse_operator", "customer", "fleet_admin"]),
});

export async function POST(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  try {
    const raw = await req.json();
    const parsed = LoginSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Valid role is required.", issues: parsed.error.issues }, correlationId },
        { status: 400 }
      );
    }
    const user = DEMO_USERS[parsed.data.role];
    const accessToken = signToken(user, 3600);
    const refreshToken = signToken(user, 86400);
    logStructured("INFO", correlationId, "auth.login", { role: user.role, userId: user.id });
    return NextResponse.json({ user, accessToken, refreshToken, tokenType: "Bearer", correlationId });
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." }, correlationId },
      { status: 400 }
    );
  }
}
