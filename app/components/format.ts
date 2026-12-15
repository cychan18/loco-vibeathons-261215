import { ConvexError } from "convex/values";

const HAN = /[\u3400-\u9fff]/u;

export function statusLabel(status: string): string {
  if (status === "CRITICAL_RISK") return "緊急";
  if (status === "WARNING_REORDER") return "警戒";
  if (status === "HEALTHY") return "正常";
  return status;
}

export function statusRank(status: string): number {
  if (status === "CRITICAL_RISK") return 0;
  if (status === "WARNING_REORDER") return 1;
  if (status === "HEALTHY") return 2;
  return 3;
}

export function categoryLabel(category: string): string {
  if (category === "special_order") return "特殊訂購";
  if (category === "standard") return "標準件";
  return category;
}

export function formatRatio(value: number): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return n.toFixed(3);
}

export function healthBarPercent(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(100, n * 100);
}

export function formatCount(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(Number(value))) return "—";
  return String(value);
}

export function requestStatusLabel(status: string): string {
  if (status === "pending") return "待審";
  if (status === "approved") return "已批核";
  if (status === "shipped") return "出貨";
  if (status === "in_transit") return "途中";
  if (status === "received") return "站點收貨";
  if (status === "rejected") return "已拒絕";
  return status;
}

export function approvalActionLabel(action: string): string {
  if (action === "approved") return "批准";
  if (action === "rejected") return "拒絕";
  if (action === "shipped") return "出貨";
  if (action === "in_transit") return "途中";
  if (action === "received") return "站點收貨";
  return action;
}

export function formatHongKongDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat("zh-HK", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(timestamp);
}

export function hongKongDateLabel(now = new Date()): string {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return `${day}（香港時間）`;
}

export function chineseMutationError(error: unknown, fallback: string): string {
  if (error instanceof ConvexError) {
    const data: unknown = error.data;
    if (typeof data === "string" && HAN.test(data)) return data;
    if (data && typeof data === "object" && "message" in data) {
      const message = (data as { message: unknown }).message;
      if (typeof message === "string" && HAN.test(message)) return message;
    }
  }
  if (error instanceof Error) {
    const cleaned = error.message
      .replace(/^\[CONVEX.*?\]\s*/u, "")
      .replace(/^Uncaught Error:\s*/u, "")
      .trim();
    if (HAN.test(cleaned)) return cleaned;
  }
  return fallback;
}
