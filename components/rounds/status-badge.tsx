import { CircleCheck, CircleX, Clock, Lock } from "lucide-react";
import { statusLabel, type RoundForm } from "@/lib/rounds/forms";

type Status = "open" | "closed" | "decided";

const config = {
  open: { Icon: Clock, className: "bg-primary-soft text-ink" },
  closed: { Icon: Lock, className: "bg-sunken text-ink-muted" },
  decided: { Icon: CircleCheck, className: "bg-success-soft text-success-ink" },
  rejected: { Icon: CircleX, className: "bg-warning-soft text-warning-ink" },
} as const;

export function StatusBadge({ status, form = "exchange", accepted = null }: { status: Status; form?: RoundForm; accepted?: boolean | null }) {
  const label = statusLabel(status, form, accepted);
  const look =
    status === "closed" && (form === "question" || accepted === true)
      ? "decided"
      : status === "closed" && form === "vote" && accepted === false
        ? "rejected"
        : status;
  const { Icon, className } = config[look];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-body-sm ${className}`}>
      <Icon size={16} strokeWidth={1.75} aria-hidden />
      {label}
    </span>
  );
}
