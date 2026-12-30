"use client";
import { AlertTriangle, Check, Minus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { BotStatus } from "@/lib/bot-status";

/** Tone is never the only signal: each status has its own icon and word. */
const STATUS_BADGE = {
  working: { variant: "success", Icon: Check, label: "Working" },
  quiet: { variant: "warning", Icon: AlertTriangle, label: "Quiet" },
  unused: { variant: "outline", Icon: Minus, label: "Not used yet" },
} as const;

export default function BotStatusBadge({ status }: { status: BotStatus }) {
  const { variant, Icon, label } = STATUS_BADGE[status];
  return <Badge variant={variant}><Icon aria-hidden />{label}</Badge>;
}
