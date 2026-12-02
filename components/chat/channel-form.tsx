"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, FormError } from "@/components/ui/form";
import { apiFetch } from "@/lib/api/client";
import { chatChannelSchema, parseSlackChannelLink } from "@/lib/validation/chat";

/** Team lead approves a Slack channel by pasting its link (Kanal → Details → Link kopieren). */
export function ChannelForm({ teamId }: { teamId: string }) {
  const router = useRouter();
  const [link, setLink] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError(null);
    const ids = parseSlackChannelLink(link);
    if (!ids) return setError("Im Link fehlen Workspace- und Kanal-ID. Kopier den Link über die Kanaldetails in Slack.");
    const parsed = chatChannelSchema.safeParse({ ...ids, name: name || "Slack-Kanal" });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Prüf deine Eingaben.");
    setPending(true);
    const result = await apiFetch<{ id: string }>(`/api/teams/${teamId}/chat-channels`, { method: "POST", body: parsed.data });
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    form.reset();
    setLink("");
    setName("");
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-lg border border-line bg-card p-4 shadow-card">
      {error ? <FormError>{error}</FormError> : null}
      <Field
        id="chat-link"
        label="Link zum Kanal"
        value={link}
        onChange={(e) => setLink(e.target.value)}
        placeholder="https://app.slack.com/client/T0123ABCD/C0456EFGH"
        hint="In Slack: Kanalname anklicken, dann unten „Link kopieren“. Die CoFuture-App muss im Kanal sein (/invite @CoFuture)."
      />
      <Field id="chat-name" label="Name in CoFuture" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="#projekt" />
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Wird freigegeben …" : "Kanal freigeben"}
      </Button>
    </form>
  );
}
