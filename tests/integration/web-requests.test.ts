import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/types";
import { env, setUpTeam, signUp, type TestUser } from "./helpers";

/** Webseiten-Anfragen: public form per organization, submissions land in the Kundenkontakt. */
describe("web requests", () => {
  let owner: TestUser;
  let member: TestUser;
  let orgId: string;
  let teamId: string;
  let token: string;
  const anon = createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const hash = (n: number) => n.toString(16).padStart(64, "0");
  const submit = (h: string, email = "jana@nordlicht.example", t = token) =>
    anon.rpc("submit_web_request", {
      p_token: t,
      p_client_hash: h,
      p_name: "Jana Keller",
      p_company: "Nordlicht AG",
      p_email: email,
      p_phone: "",
      p_category: "Angebot",
      p_message: "Wir brauchen ein Angebot für 20 Lizenzen bis Freitag.",
    });

  beforeAll(async () => {
    [owner, member] = await Promise.all([signUp("web-owner"), signUp("web-member")]);
    ({ orgId, teamId } = await setUpTeam(owner, [{ user: member }], "Web"));
  });

  it("only owners set up the form; the public view shows only name, intro and categories", async () => {
    const args = { p_organization_id: orgId, p_active: true, p_default_team_id: teamId, p_intro: "Schreib uns.", p_categories: ["Angebot", "Support", " "] };
    expect((await member.client.rpc("set_web_form", args)).error?.code).toBe("42501");
    const { data, error } = await owner.client.rpc("set_web_form", args);
    expect(error).toBeNull();
    token = data!.token;
    expect(token).toMatch(/^[0-9a-f]{24}$/);
    const { data: pub } = await anon.rpc("web_form_public", { p_token: token }).single();
    expect(pub).toEqual({ organization_name: expect.any(String), intro: "Schreib uns.", categories: expect.arrayContaining(["Angebot", "Support"]) });
    expect((await anon.from("web_forms").select("token")).data ?? []).toEqual([]);
  });

  it("a submission creates customer and request for the default team; the same e-mail reuses the customer", async () => {
    const { data: id, error } = await submit(hash(1));
    expect(error).toBeNull();
    const { data: req } = await member.client.from("customer_requests").select("source, team_id, category, customer_id, customers(name, contact_name)").eq("id", id!).single();
    expect(req).toMatchObject({ source: "web", team_id: teamId, category: "Angebot", customers: { name: "Nordlicht AG", contact_name: "Jana Keller" } });
    const { data: id2 } = await submit(hash(2), "JANA@nordlicht.example");
    const { data: req2 } = await member.client.from("customer_requests").select("customer_id").eq("id", id2!).single();
    expect(req2!.customer_id).toBe(req!.customer_id);
    const { data: notes } = await owner.client.from("notifications").select("kind").eq("ref_id", id!);
    expect(notes).toEqual([{ kind: "customer_request" }]);
  });

  it("limits submissions per client and rejects unknown or switched-off forms", async () => {
    for (let i = 0; i < 4; i++) expect((await submit(hash(9))).error).toBeNull();
    expect((await submit(hash(9))).error).toBeNull();
    expect((await submit(hash(9))).error?.hint).toBe("rate_limited");
    expect((await submit(hash(3), undefined, "0".repeat(24))).error?.hint).toBe("not_found");
    await owner.client.rpc("set_web_form", { p_organization_id: orgId, p_active: false, p_default_team_id: teamId, p_intro: "", p_categories: ["Angebot"] });
    expect((await submit(hash(4))).error?.hint).toBe("not_found");
  });

  it("a new token makes the old link stop working", async () => {
    const { data } = await owner.client.rpc("set_web_form", { p_organization_id: orgId, p_active: true, p_default_team_id: teamId, p_intro: "", p_categories: ["Angebot"], p_new_token: true });
    expect(data!.token).not.toBe(token);
    expect((await anon.rpc("web_form_public", { p_token: token })).data).toEqual([]);
  });
});
