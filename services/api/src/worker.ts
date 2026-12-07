import { ApiShipment } from "./domain.js";
import { sendNotificationWithRetry } from "./integrations.js";

export interface QueueJob {
  id: string;
  type: "SEND_NOTIFICATION" | "CHECK_DELAY";
  payload: Record<string, unknown>;
  idempotencyKey: string;
}

export class IdempotentWorkerQueue {
  private processedKeys = new Set<string>();
  public deadLetterQueue: QueueJob[] = [];

  async process(job: QueueJob, shipments: ApiShipment[]) {
    if (this.processedKeys.has(job.idempotencyKey)) {
      return { status: "SKIPPED_IDEMPOTENT", jobId: job.id };
    }

    if (job.type === "SEND_NOTIFICATION") {
      const res = await sendNotificationWithRetry({
        recipient: String(job.payload.recipient || "ops@routesphere.io"),
        subject: String(job.payload.subject || "Shipment update"),
        simulateOutage: Boolean(job.payload.simulateOutage),
      });
      if (!res.delivered) {
        this.deadLetterQueue.push(job);
        return { status: "DEAD_LETTERED", attempts: res.attempts, error: res.error };
      }
      this.processedKeys.add(job.idempotencyKey);
      return { status: "COMPLETED", attempts: res.attempts };
    }

    const activeDelayed = shipments.filter((s) => s.status === "DELAYED").map((s) => s.id);
    this.processedKeys.add(job.idempotencyKey);
    return { status: "COMPLETED", delayedShipmentIds: activeDelayed };
  }
}
