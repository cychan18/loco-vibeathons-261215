import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";

export type RadarSnapshot = FunctionReturnType<typeof api.inventory.radar>;
export type RadarItem = RadarSnapshot["items"][number];
export type KioskStockRow = FunctionReturnType<typeof api.inventory.kioskStock>[number];
export type SurgeSnapshot = FunctionReturnType<typeof api.dispatch.surgeAlerts>;
export type SurgeAlert = SurgeSnapshot["alerts"][number];
export type OutboundRow = FunctionReturnType<typeof api.dispatch.outbound>[number];
export type MovementRow = FunctionReturnType<typeof api.dispatch.movement>[number];
export type RequestBoardRow = FunctionReturnType<typeof api.dispatch.requestBoard>[number];
export type ApprovalLogRow = FunctionReturnType<typeof api.dispatch.approvalLog>[number];
export type InboundRow = FunctionReturnType<typeof api.dispatch.inbound>[number];
export type TransferSuggestion = NonNullable<SurgeAlert["transfer_suggestion"]>;
