import { createHash } from "node:crypto";

export const VEHICLE_SHARE_LIFETIME_MS = 30 * 60 * 1000;

export function hashVehicleShareToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
