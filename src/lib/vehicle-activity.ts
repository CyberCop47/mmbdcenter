import type { Prisma } from "@/generated/prisma/client";

export type VehicleActivityType =
  | "VEHICLE_ADDED"
  | "VEHICLE_EDITED"
  | "VEHICLE_REMOVED"
  | "VEHICLE_DELETED"
  | "VEHICLE_RELISTED"
  | "VEHICLE_SOLD"
  | "SALE_REQUESTED"
  | "SALE_DECLINED"
  | "REPORT_SUBMITTED"
  | "REPORT_UPHELD"
  | "REPORT_DISMISSED"
  | "REPORT_WITHDRAWN";

type VehicleActivityInput = {
  type: VehicleActivityType;
  title: string;
  message: string;
  actorId: number | null;
  actorName: string | null;
  ownerId: number | null;
  vehicleId: number | null;
  vehicleUid: string | null;
  vehicleName: string;
  createdAt?: Date;
};

export function recordVehicleActivity(
  transaction: Prisma.TransactionClient,
  activity: VehicleActivityInput,
) {
  return transaction.vehicleActivity.create({ data: activity });
}
