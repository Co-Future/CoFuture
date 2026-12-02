"use client";

import { Bell, CalendarClock, Contact, FileText, Gavel, Megaphone, MessageCircleQuestion, MessagesSquare, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button, FormError } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format";
import type { AppNotification, NotificationKind } from "@/lib/notifications/load";

const ICON: Record<NotificationKind, ReactNode> = {
  round: <Send size={20} strokeWidth={1.75} aria-hidden />,
  deadline: <CalendarClock size={20} strokeWidth={1.75} aria-hidden />,
  summary: <FileText size={20} strokeWidth={1.75} aria-hidden />,
  decision: <Gavel size={20} strokeWidth={1.75} aria-hidden />,
  reply: <MessagesSquare size={20} strokeWidth={1.75} aria-hidden />,
  briefing: <Megaphone size={20} strokeWidth={1.75} aria-hidden />,
  clarification: <MessageCircleQuestion size={20} strokeWidth={1.75} aria-hidden />,
  customer_request: <Contact size={20} strokeWidth={1.75} aria-hidden />,
};

/** Your notifications. Opening one marks it as read; all at once with one button. */
export function NotificationList({ items }: { items: AppNotification[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const unread = items.filter((n) => !n.read).length;

  async function markAll() {
    setPending(true);
    const result = await apiFetch("/api/notifications/read", { method: "POST", body: {} });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    router.refresh();
  }

  async function open(n: AppNotification) {
    if (!n.read) await apiFetch("/api/notifications/read", { method: "POST", body: { ids: [n.id] } });
    router.push(n.link);
  }

  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-line bg-card p-4 text-body text-ink-muted">
        Noch keine Benachrichtigungen. Hier erscheint, wenn dich ein Austausch fragt, eine Frist endet, ein Beschluss steht oder
        jemand im Rückkanal antwortet.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body text-ink-muted">
          {unread === 0 ? "Alles gelesen." : unread === 1 ? "1 ungelesen" : `${unread} ungelesen`}
        </p>
        {unread > 0 ? (
          <Button variant="secondary" onClick={markAll} disabled={pending}>
            Alle als gelesen markieren
          </Button>
        ) : null}
      </div>
      {error ? <FormError>{error}</FormError> : null}
      <ul className="flex flex-col gap-2">
        {items.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              onClick={() => open(n)}
              className={`flex w-full items-start gap-3 rounded-lg border p-4 text-left hover:border-border-strong ${
                n.read ? "border-line bg-paper" : "border-line bg-card shadow-card"
              }`}
            >
              <span className="mt-0.5 shrink-0 text-ink-muted">{ICON[n.kind] ?? <Bell size={20} strokeWidth={1.75} aria-hidden />}</span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className={`text-body ${n.read ? "text-ink-muted" : "font-semibold text-ink"}`}>{n.title}</span>
                {n.body ? <span className="line-clamp-2 text-body-sm text-ink-muted">{n.body}</span> : null}
                <span className="text-caption text-ink-muted">{formatDateTime(n.createdAt)}</span>
              </span>
              {n.read ? null : (
                <span className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-caption font-semibold text-primary">
                  <span aria-hidden className="size-1.5 rounded-full bg-primary" />
                  Neu
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
