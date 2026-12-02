import type { Metadata } from "next";
import { Suspense } from "react";
import { EmailDigestTool } from "@/components/email/email-digest";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/db/server";
import { getCurrentOrganization } from "@/lib/organizations/current";

export const metadata: Metadata = { title: "E-Mail zusammenfassen – CoFuture" };

/** Customers of the organization, so a summary can go into a customer's timeline (not for guests). */
async function Tool() {
  const user = await getCurrentUser();
  const org = await getCurrentOrganization(user.id);
  const supabase = await createClient();
  const { data: customers } =
    org && org.role !== "guest"
      ? await supabase.from("customers").select("id, name").eq("organization_id", org.id).order("name").limit(500)
      : { data: [] };
  return <EmailDigestTool customers={customers ?? []} />;
}

export default function EmailPage() {
  return (
    <div className="max-w-[880px]">
      <h1 className="text-h1">E-Mail zusammenfassen</h1>
      <p className="mt-2 mb-6 max-w-[680px] text-body-lg text-ink-muted">
        Füg einen E-Mail-Verlauf ein oder lade eine .eml-Datei. AsyncMeet fasst zusammen, zeigt offene Fragen und Fristen mit Quelle
        und schreibt einen Antwortentwurf, den du anpasst und selbst versendest.
      </p>
      <Suspense fallback={<EmailDigestTool />}>
        <Tool />
      </Suspense>
    </div>
  );
}
