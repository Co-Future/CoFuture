import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CustomerForm } from "@/components/customers/customer-form";
import { DeleteCustomer } from "@/components/customers/delete-customer";
import { NoteForm } from "@/components/customers/note-form";
import { RequestControls } from "@/components/customers/request-controls";
import { RequestForm } from "@/components/customers/request-form";
import { SummaryButton } from "@/components/customers/summary-button";
import type { CustomerPoint } from "@/lib/ai/customer-summary";
import { getCurrentUser } from "@/lib/auth/current-user";
import { EVENT_LABELS, SOURCE_LABELS, URGENCY_LABELS } from "@/lib/customers";
import { createClient } from "@/lib/db/server";
import { formatDate, formatDateTime } from "@/lib/format";
import { getCurrentOrganization } from "@/lib/organizations/current";
import { uuidSchema } from "@/lib/validation/team";

export const metadata: Metadata = { title: "Kunde – CoFuture" };

async function Customer({ params }: { params: Promise<{ customerId: string }> }) {
  const { customerId } = await params;
  if (!uuidSchema.safeParse(customerId).success) notFound();
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: customer } = await supabase.from("customers").select("*").eq("id", customerId).maybeSingle();
  if (!customer) notFound();
  const org = await getCurrentOrganization(user.id);
  const [{ data: requests }, { data: events }, { data: summary }, { data: teams }] = await Promise.all([
    supabase
      .from("customer_requests")
      .select("id, title, body, category, urgency, status, source, summary, team_id, created_at")
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false }),
    supabase
      .from("customer_events")
      .select("id, kind, title, body, created_at, profiles(display_name)")
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("customer_summaries").select("points, open_items, created_at, event_count").eq("customer_id", customerId).maybeSingle(),
    supabase.from("teams").select("id, name").eq("organization_id", customer.organization_id).order("name"),
  ]);
  const isOwner = org?.id === customer.organization_id && org.role === "owner";
  const eventById = new Map((events ?? []).map((e) => [e.id, e]));
  const source = (ids: string[]) =>
    ids
      .map((id) => eventById.get(id))
      .filter((e): e is NonNullable<typeof e> => Boolean(e))
      .map((e) => (
        <a key={e.id} href={`#e-${e.id}`} className="text-primary underline">
          {EVENT_LABELS[e.kind]} vom {formatDate(e.created_at)}
        </a>
      ));
  const points = (summary?.points ?? []) as unknown as CustomerPoint[];
  const openItems = (summary?.open_items ?? []) as unknown as CustomerPoint[];

  return (
    <div className="flex max-w-[880px] flex-col gap-10">
      <Link href="/app/kunden" className="inline-flex min-h-11 items-center gap-2 text-label text-primary underline">
        <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
        Alle Kunden
      </Link>
      <header className="-mt-6 flex max-w-[680px] flex-col gap-2">
        <h1 className="text-h1">{customer.name}</h1>
        <p className="text-body text-ink-muted">
          {[customer.contact_name, customer.email, customer.phone].filter(Boolean).join(" · ") || "Keine Kontaktdaten"}
        </p>
        {customer.notes ? <p className="text-body whitespace-pre-line">{customer.notes}</p> : null}
      </header>

      <section aria-labelledby="summary-heading" className="rounded-lg border border-line bg-sunken p-4">
        <h2 id="summary-heading" className="mb-1 text-h2">
          Zusammenfassung
        </h2>
        <p className="mb-4 text-body-sm text-ink-muted">
          {summary
            ? `AsyncMeet hat am ${formatDateTime(summary.created_at)} die letzten ${summary.event_count} Einträge zusammengefasst. Jede Aussage nennt ihre Quelle.`
            : "AsyncMeet fasst den Verlauf zusammen, jede Aussage mit Quelle. Namen, E-Mail-Adressen und Telefonnummern gehen nicht an die KI."}
        </p>
        {points.length > 0 ? (
          <ul className="mb-4 flex flex-col gap-2">
            {points.map((p, i) => (
              <li key={i} className="rounded-md border border-line bg-card px-3 py-2">
                <span className="text-body">{p.text}</span>
                <span className="mt-1 flex flex-wrap gap-x-2 text-body-sm text-ink-muted">Quelle: {source(p.event_ids)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {openItems.length > 0 ? (
          <>
            <h3 className="mb-2 text-h3">Offen</h3>
            <ul className="mb-4 flex flex-col gap-2">
              {openItems.map((p, i) => (
                <li key={i} className="rounded-md border border-line bg-card px-3 py-2">
                  <span className="text-body">{p.text}</span>
                  <span className="mt-1 flex flex-wrap gap-x-2 text-body-sm text-ink-muted">Quelle: {source(p.event_ids)}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {(events ?? []).length > 0 ? <SummaryButton customerId={customer.id} hasSummary={Boolean(summary)} /> : null}
      </section>

      <section aria-labelledby="requests-heading">
        <h2 id="requests-heading" className="mb-4 text-h2">
          Anfragen
        </h2>
        {(requests ?? []).length === 0 ? (
          <p className="mb-4 text-body text-ink-muted">Noch keine Anfragen.</p>
        ) : (
          <ul className="mb-6 flex flex-col gap-3">
            {(requests ?? []).map((r) => (
              <li key={r.id} className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4 shadow-card">
                <div className="flex flex-col gap-1">
                  <span className="text-body font-semibold">{r.title}</span>
                  <span className="text-body-sm text-ink-muted">
                    {SOURCE_LABELS[r.source]} · Dringlichkeit {URGENCY_LABELS[r.urgency]}
                    {r.category ? ` · ${r.category}` : ""} · {formatDate(r.created_at)}
                  </span>
                  {r.summary ? <p className="text-body">{r.summary}</p> : null}
                  {r.body ? (
                    <details className="text-body">
                      <summary className="min-h-11 cursor-pointer py-2 text-label text-primary">Originaltext</summary>
                      <p className="whitespace-pre-line">{r.body}</p>
                    </details>
                  ) : null}
                </div>
                <RequestControls requestId={r.id} status={r.status} teamId={r.team_id} teams={teams ?? []} />
              </li>
            ))}
          </ul>
        )}
        <details className="rounded-lg border border-line bg-card p-4">
          <summary className="min-h-11 cursor-pointer text-label text-primary">Neue Anfrage anlegen</summary>
          <div className="mt-4">
            <RequestForm customerId={customer.id} teams={teams ?? []} />
          </div>
        </details>
      </section>

      <section aria-labelledby="timeline-heading">
        <h2 id="timeline-heading" className="mb-4 text-h2">
          Verlauf
        </h2>
        <details className="mb-4 rounded-lg border border-line bg-card p-4">
          <summary className="min-h-11 cursor-pointer text-label text-primary">Notiz hinzufügen</summary>
          <div className="mt-4">
            <NoteForm customerId={customer.id} />
          </div>
        </details>
        {(events ?? []).length === 0 ? (
          <p className="text-body text-ink-muted">Noch keine Einträge.</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {(events ?? []).map((e) => (
              <li key={e.id} id={`e-${e.id}`} className="scroll-mt-24 rounded-md border border-line bg-card px-4 py-3">
                <p className="text-body-sm text-ink-muted">
                  {EVENT_LABELS[e.kind]} · {formatDateTime(e.created_at)}
                  {e.profiles?.display_name ? ` · ${e.profiles.display_name}` : ""}
                </p>
                <p className="text-body font-semibold">{e.title}</p>
                {e.body ? <p className="text-body whitespace-pre-line">{e.body}</p> : null}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="edit-heading" className="max-w-[680px]">
        <h2 id="edit-heading" className="mb-4 text-h2">
          Stammdaten
        </h2>
        <div className="flex flex-col gap-6 rounded-lg border border-line bg-card p-4 shadow-card">
          <CustomerForm
            customerId={customer.id}
            initial={{
              name: customer.name,
              contactName: customer.contact_name ?? "",
              email: customer.email ?? "",
              phone: customer.phone ?? "",
              notes: customer.notes ?? "",
            }}
          />
          {isOwner ? <DeleteCustomer customerId={customer.id} name={customer.name} /> : null}
        </div>
      </section>
    </div>
  );
}

export default function CustomerPage({ params }: PageProps<"/app/kunden/[customerId]">) {
  return (
    <Suspense fallback={<p className="text-body text-ink-muted">Kunde wird geladen …</p>}>
      <Customer params={params} />
    </Suspense>
  );
}
