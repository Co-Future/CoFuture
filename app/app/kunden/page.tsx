import { ArrowRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CustomerForm } from "@/components/customers/customer-form";
import { WebFormSettings } from "@/components/web/web-form-settings";
import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/auth/current-user";
import { REQUEST_STATUS_LABELS, URGENCY_LABELS } from "@/lib/customers";
import { createClient } from "@/lib/db/server";
import { formatDate } from "@/lib/format";
import { getCurrentOrganization } from "@/lib/organizations/current";

export const metadata: Metadata = { title: "Kunden – CoFuture" };

async function Customers({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const user = await getCurrentUser();
  const org = await getCurrentOrganization(user.id);
  if (!org || org.role === "guest") {
    return <p className="text-body text-ink-muted">Kunden sehen nur Mitglieder einer Organisation, keine Gäste.</p>;
  }
  const supabase = await createClient();
  const search = (q ?? "").trim().slice(0, 100);
  let customersQuery = supabase
    .from("customers")
    .select("id, name, contact_name, updated_at")
    .eq("organization_id", org.id)
    .order("updated_at", { ascending: false })
    .limit(100);
  if (search) customersQuery = customersQuery.ilike("name", `%${search.replace(/[%_]/g, "")}%`);
  const [{ data: customers }, { data: requests }, { data: webForm }, { data: teams }, headerList] = await Promise.all([
    customersQuery,
    supabase
      .from("customer_requests")
      .select("id, title, status, urgency, source, created_at, customer_id, customers(name), teams(name)")
      .eq("organization_id", org.id)
      .neq("status", "done")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("web_forms").select("*").eq("organization_id", org.id).maybeSingle(),
    supabase.from("teams").select("id, name").eq("organization_id", org.id).order("name"),
    headers(),
  ]);
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "localhost:3000";
  const origin = `${headerList.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;

  return (
    <div className="flex max-w-[880px] flex-col gap-10">
      <header className="flex max-w-[680px] flex-col gap-3">
        <h1 className="text-h1">Kunden</h1>
        <p className="text-body-lg text-ink-muted">
          Kundenkartei für {org.name}: Verlauf mit Anfragen, Notizen und E-Mails an einem Ort, Anfragen einem Team zuweisen. Alle in der
          Organisation sehen dasselbe.
        </p>
      </header>

      <section aria-labelledby="open-requests-heading">
        <h2 id="open-requests-heading" className="mb-4 text-h2">
          Offene Anfragen
        </h2>
        {(requests ?? []).length === 0 ? (
          <p className="text-body text-ink-muted">Keine offenen Anfragen.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {(requests ?? []).map((r) => (
              <li key={r.id}>
                <Link
                  href={`/app/kunden/${r.customer_id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-line bg-card p-4 shadow-card hover:border-border-strong"
                >
                  <span className="flex flex-col gap-1">
                    <span className="text-body font-semibold">{r.title}</span>
                    <span className="text-body-sm text-ink-muted">
                      {r.customers?.name} · {REQUEST_STATUS_LABELS[r.status]} · Dringlichkeit {URGENCY_LABELS[r.urgency]} ·{" "}
                      {r.teams?.name ?? "kein Team"} · {formatDate(r.created_at)}
                    </span>
                  </span>
                  <ArrowRight aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="customers-heading">
        <h2 id="customers-heading" className="mb-4 text-h2">
          Alle Kunden
        </h2>
        <form role="search" className="mb-4 flex max-w-[680px] gap-2">
          <label htmlFor="customer-search" className="sr-only">
            Kunden suchen
          </label>
          <input
            id="customer-search"
            name="q"
            defaultValue={search}
            placeholder="Nach Namen suchen"
            className="min-h-11 flex-1 rounded-md border border-border-strong bg-card px-3 text-body"
          />
          <button type="submit" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border-strong bg-card px-4 text-label hover:bg-sunken">
            <Search size={20} strokeWidth={1.75} aria-hidden />
            Suchen
          </button>
        </form>
        {(customers ?? []).length === 0 ? (
          <p className="text-body text-ink-muted">{search ? "Kein Kunde gefunden." : "Noch keine Kunden angelegt."}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-card">
            {(customers ?? []).map((c) => (
              <li key={c.id}>
                <Link href={`/app/kunden/${c.id}`} className="flex min-h-11 items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                  <span className="flex flex-col">
                    <span className="text-body font-semibold">{c.name}</span>
                    {c.contact_name ? <span className="text-body-sm text-ink-muted">{c.contact_name}</span> : null}
                  </span>
                  <span className="text-body-sm text-ink-muted">zuletzt {formatDate(c.updated_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="web-form-heading" className="max-w-[680px]">
        <h2 id="web-form-heading" className="mb-1 text-h2">
          Anfrageformular für die Webseite
        </h2>
        <p className="mb-4 text-body-sm text-ink-muted">
          Öffentliches Formular als Link oder eingebettet. Neue Anfragen landen hier mit Kategorie, Dringlichkeit und Kurzfassung.
          Spamschutz über ein verstecktes Feld und ein Limit je Absender.
        </p>
        {org.role === "owner" ? (
          <WebFormSettings
            teams={teams ?? []}
            origin={origin}
            initial={{
              active: Boolean(webForm?.active),
              defaultTeamId: webForm?.default_team_id ?? null,
              intro: webForm?.intro ?? "",
              categories: webForm?.categories ?? ["Angebot", "Support", "Rückfrage", "Sonstiges"],
              token: webForm?.token ?? null,
            }}
          />
        ) : (
          <p className="text-body text-ink-muted">
            {webForm?.active ? "Das Formular ist eingeschaltet." : "Das Formular ist ausgeschaltet."} Einrichten können es Inhaber der Organisation.
          </p>
        )}
      </section>

      <section aria-labelledby="new-customer-heading" className="max-w-[680px]">
        <h2 id="new-customer-heading" className="mb-4 text-h2">
          Kunde anlegen
        </h2>
        <div className="rounded-lg border border-line bg-card p-4 shadow-card">
          <CustomerForm />
        </div>
      </section>
    </div>
  );
}

export default function CustomersPage({ searchParams }: PageProps<"/app/kunden">) {
  return (
    <Suspense fallback={<p className="text-body text-ink-muted">Kunden werden geladen …</p>}>
      <Customers searchParams={searchParams as Promise<{ q?: string }>} />
    </Suspense>
  );
}
