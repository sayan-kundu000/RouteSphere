import { NextResponse } from "next/server";
import { z } from "zod";
import { hasRole, resolveRequestUser } from "@/lib/auth";
import { createCorrelationId } from "@/lib/logger";
import { submitDeliveryProof } from "@/lib/store";

const PodSchema = z.object({
  recipientName: z.string().min(2).max(100),
  signatureText: z.string().min(2).max(100),
  otpCode: z.string().regex(/^\d{4,6}$/, "OTP must be 4-6 digits"),
  notes: z.string().max(300).default(""),
});

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["driver", "dispatcher", "fleet_admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Only assigned drivers or dispatchers may record POD." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  try {
    const parsed = PodSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid proof of delivery data.", issues: parsed.error.issues }, correlationId },
        { status: 400 }
      );
    }
    const { id } = await context.params;
    const result = submitDeliveryProof({ shipmentId: id, ...parsed.data, actor: user, correlationId });
    return NextResponse.json(result.body, { status: result.status });
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed JSON payload." }, correlationId },
      { status: 400 }
    );
  }
}
