import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hasRole, resolveRequestUser } from "@/lib/auth";
import { createCorrelationId } from "@/lib/logger";
import { getStore } from "@/lib/store";

const LabelSchema = z.object({
  shipmentId: z.string().min(2),
  format: z.enum(["ZPL", "JSON", "PDF_META"]).default("ZPL"),
});

export async function POST(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const user = resolveRequestUser(req.headers);
  if (!hasRole(user, ["dispatcher", "warehouse_operator", "fleet_admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Label generation restricted to warehouse/dispatch/admin." }, correlationId },
      { status: user ? 403 : 401 }
    );
  }
  try {
    const parsed = LabelSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "shipmentId is required." }, correlationId },
        { status: 400 }
      );
    }
    const shipment = getStore().shipments.find((s) => s.id === parsed.data.shipmentId);
    if (!shipment) {
      return NextResponse.json(
        { error: { code: "SHIPMENT_NOT_FOUND", message: "Shipment not found." }, correlationId },
        { status: 404 }
      );
    }
    const barcode = `RS${shipment.trackingCode.replaceAll("-", "")}${crypto.randomInt(100, 999)}`;
    const zpl = `^XA^FO40,40^ADN,36,20^FDROUTESPHERE EXPRESS^FS^FO40,95^ADN,24,12^FDTRK: ${shipment.trackingCode}^FS^FO40,135^ADN,20,10^FDTO: ${shipment.destinationAddress}^FS^FO40,180^BCN,90,Y,N,N^FD${barcode}^FS^XZ`;
    return NextResponse.json({
      data: {
        shipmentId: shipment.id,
        trackingCode: shipment.trackingCode,
        barcode,
        format: parsed.data.format,
        providerMode: "sandbox-label-mock",
        payload: parsed.data.format === "ZPL" ? zpl : { barcode, weightKg: shipment.weightKg, priority: shipment.priority },
        generatedAt: new Date().toISOString(),
      },
      correlationId,
    });
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed JSON payload." }, correlationId },
      { status: 400 }
    );
  }
}
