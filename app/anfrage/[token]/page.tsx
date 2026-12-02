import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { Logo } from "@/components/logo";
import { PublicRequestForm } from "@/components/web/public-request-form";
import { createAnonClient } from "@/lib/db/anon";

export const metadata: Metadata = { title: "Anfrage senden", robots: { index: false } };

async function RequestPage({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  if (!/^[0-9a-f]{24}$/.test(token)) notFound();
  const { data: form } = await createAnonClient().rpc("web_form_public", { p_token: token }).maybeSingle();
  if (!form) notFound();
  return (
    <>
      <h1 className="text-h1">Anfrage an {form.organization_name}</h1>
      {form.intro ? <p className="mt-2 text-body-lg text-ink-muted whitespace-pre-line">{form.intro}</p> : null}
      <div className="mt-6">
        <PublicRequestForm token={token} categories={form.categories} organization={form.organization_name} />
      </div>
    </>
  );
}

/** Public request form of an organization, as a link or embedded in a website (iframe). */
export default function PublicRequestPage({ params }: PageProps<"/anfrage/[token]">) {
  return (
    <div className="flex flex-1 flex-col items-center px-4 py-8">
      <main className="w-full max-w-[560px] rounded-lg border border-line bg-card p-6 shadow-card">
        <Suspense fallback={<p className="text-body text-ink-muted">Formular wird geladen …</p>}>
          <RequestPage params={params} />
        </Suspense>
      </main>
      <p className="mt-6 flex items-center gap-2 text-body-sm text-ink-muted">
        Läuft mit <Logo fontSize={16} />
      </p>
    </div>
  );
}
