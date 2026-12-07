export interface NotificationResult {
  delivered: boolean;
  attempts: number;
  deadLettered: boolean;
  error?: string;
}

export async function geocodeAddressSandbox(address: string) {
  if (!address || address.trim().length < 4) {
    throw new Error("INVALID_ADDRESS_FOR_GEOCODING");
  }
  const hash = [...address].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return {
    provider: "sandbox-geocoder",
    address,
    lat: Number((40.1 + (hash % 220) / 100).toFixed(4)),
    lng: Number((-75.2 + (hash % 360) / 100).toFixed(4)),
  };
}

export function generateShippingLabelSandbox(trackingCode: string, destination: string) {
  return {
    provider: "sandbox-carrier-label",
    trackingCode,
    barcode: `RS-${trackingCode.replace(/[^A-Z0-9]/gi, "")}`,
    zpl: `^XA^FO30,30^FD${trackingCode}^FS^FO30,70^FD${destination}^FS^XZ`,
  };
}

export async function sendNotificationWithRetry(params: {
  recipient: string;
  subject: string;
  maxAttempts?: number;
  simulateOutage?: boolean;
}): Promise<NotificationResult> {
  const maxAttempts = params.maxAttempts ?? 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (!params.simulateOutage) {
      return { delivered: true, attempts: attempt, deadLettered: false };
    }
  }
  return {
    delivered: false,
    attempts: maxAttempts,
    deadLettered: true,
    error: "Upstream notification provider timeout (503) after max retries",
  };
}
