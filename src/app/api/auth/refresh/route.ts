import { NextResponse } from "next/server";
import { z } from "zod";
import { revokeToken, signToken, verifyToken } from "@/lib/auth";
import { createCorrelationId } from "@/lib/logger";

const RefreshSchema = z.object({
  refreshToken: z.string().min(10),
  revoke: z.boolean().optional(),
});

export async function POST(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  try {
    const parsed = RefreshSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Valid refreshToken required." }, correlationId },
        { status: 400 }
      );
    }
    const user = verifyToken(parsed.data.refreshToken);
    if (!user) {
      return NextResponse.json(
        { error: { code: "INVALID_TOKEN", message: "Refresh token is invalid or revoked." }, correlationId },
        { status: 401 }
      );
    }
    if (parsed.data.revoke) {
      revokeToken(parsed.data.refreshToken);
      return NextResponse.json({ revoked: true, correlationId });
    }
    revokeToken(parsed.data.refreshToken);
    const accessToken = signToken(user, 3600);
    const refreshToken = signToken(user, 86400);
    return NextResponse.json({ user, accessToken, refreshToken, correlationId });
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON payload." }, correlationId },
      { status: 400 }
    );
  }
}
