import { NextResponse } from "next/server";
import { createCorrelationId } from "@/lib/logger";
import { getStore } from "@/lib/store";

export async function GET(req: Request) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  const store = getStore();
  const ready = store.hubs.length > 0 && store.vehicles.length > 0;
  return NextResponse.json(
    {
      ready,
      checks: {
        domainStore: "ok",
        expressGatewayConfigured: Boolean(process.env.EXPRESS_API_URL),
        fastApiTrackingConfigured: Boolean(process.env.FASTAPI_TRACKING_URL),
      },
      correlationId,
    },
    { status: ready ? 200 : 503 }
  );
}
