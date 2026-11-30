import type { Metadata } from "next";
import { Suspense } from "react";
import { NotificationList } from "@/components/notifications/notification-list";
import { createClient } from "@/lib/db/server";
import { loadNotifications } from "@/lib/notifications/load";

export const metadata: Metadata = { title: "Benachrichtigungen – CoFuture" };

async function Notifications() {
  const supabase = await createClient();
  const items = await loadNotifications(supabase);
  return <NotificationList items={items} />;
}

export default function NotificationsPage() {
  return (
    <div className="max-w-[760px]">
      <h1 className="text-h1">Benachrichtigungen</h1>
      <p className="mt-2 mb-6 text-body-lg text-ink-muted">
        Was dich betrifft: neue Fragen an dich, Fristen, Zusammenfassungen, Beschlüsse und Antworten.
      </p>
      <Suspense fallback={<p className="text-body text-ink-muted">Wird geladen …</p>}>
        <Notifications />
      </Suspense>
    </div>
  );
}
