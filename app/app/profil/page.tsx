import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileForm } from "@/components/profile/profile-form";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/db/server";

export const metadata: Metadata = { title: "Profil – CoFuture" };

async function Profile() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("display_name, language").eq("id", user.id).single();
  return <ProfileForm initial={{ displayName: profile?.display_name ?? "", language: profile?.language ?? "de" }} />;
}

export default function ProfilePage() {
  return (
    <div className="flex max-w-[680px] flex-col gap-6">
      <h1 className="text-h1">Profil</h1>
      <Suspense fallback={<p className="text-body text-ink-muted">Profil wird geladen …</p>}>
        <Profile />
      </Suspense>
    </div>
  );
}
