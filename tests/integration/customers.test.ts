import { beforeAll, describe, expect, it } from "vitest";
import { setUpTeam, signUp, type TestUser } from "./helpers";

/** Kundenkontakt: customer records per organization, requests with team and status, timeline. */
describe("customers", () => {
  let owner: TestUser;
  let member: TestUser;
  let guest: TestUser;
  let outsider: TestUser;
  let orgId: string;
  let teamId: string;
  let otherTeamId: string;

  beforeAll(async () => {
    [owner, member, guest, outsider] = await Promise.all([signUp("cu-owner"), signUp("cu-member"), signUp("cu-guest"), signUp("cu-out")]);
    ({ orgId, teamId } = await setUpTeam(owner, [{ user: member }, { user: guest, role: "guest" }], "Vertrieb"));
    ({ teamId: otherTeamId } = await setUpTeam(outsider, [], "Fremd"));
  });

  const addCustomer = (by: TestUser, name = "Nordlicht AG") =>
    by.client.from("customers").insert({ organization_id: orgId, name, created_by: by.userId }).select("id").single();

  it("staff create and see customers; guests and outsiders see nothing", async () => {
    const { data, error } = await addCustomer(member);
    expect(error).toBeNull();
    expect((await owner.client.from("customers").select("name").eq("id", data!.id)).data).toEqual([{ name: "Nordlicht AG" }]);
    expect((await guest.client.from("customers").select("id").eq("id", data!.id)).data).toEqual([]);
    expect((await outsider.client.from("customers").select("id").eq("id", data!.id)).data).toEqual([]);
    expect((await addCustomer(guest)).error).not.toBeNull();
  });

  it("requests land in the timeline, assignment notifies the team lead, foreign teams are rejected", async () => {
    const { data: c } = await addCustomer(member, "Südwind GmbH");
    const { data: r, error } = await member.client
      .from("customer_requests")
      .insert({ organization_id: orgId, customer_id: c!.id, title: "Angebot für 20 Lizenzen", created_by: member.userId })
      .select("id")
      .single();
    expect(error).toBeNull();
    await member.client.from("customer_requests").update({ team_id: teamId, status: "in_progress" }).eq("id", r!.id);
    const { data: events } = await member.client.from("customer_events").select("kind, title").eq("customer_id", c!.id).order("created_at");
    expect(events!.map((e) => e.kind)).toEqual(["request", "status", "status"]);
    expect(events!.some((e) => e.title.startsWith("Zugewiesen an Vertrieb"))).toBe(true);
    const { data: notes } = await owner.client.from("notifications").select("kind, link").eq("ref_id", r!.id);
    expect(notes).toEqual([{ kind: "customer_request", link: `/app/kunden/${c!.id}` }]);
    const foreign = await member.client.from("customer_requests").update({ team_id: otherTeamId }).eq("id", r!.id);
    expect(foreign.error?.hint).toBe("invalid_team");
  });

  it("notes by staff; status entries cannot be written by hand", async () => {
    const { data: c } = await addCustomer(member, "Ostwind KG");
    const note = await member.client.from("customer_events").insert({ organization_id: orgId, customer_id: c!.id, kind: "note", title: "Anruf", created_by: member.userId });
    expect(note.error).toBeNull();
    const fake = await member.client.from("customer_events").insert({ organization_id: orgId, customer_id: c!.id, kind: "status", title: "Erledigt", created_by: member.userId });
    expect(fake.error).not.toBeNull();
  });

  it("only owners delete, and deleting removes everything", async () => {
    const { data: c } = await addCustomer(member, "Westwind");
    await member.client.from("customer_requests").insert({ organization_id: orgId, customer_id: c!.id, title: "Frage", created_by: member.userId });
    expect((await member.client.from("customers").delete().eq("id", c!.id).select("id")).data).toEqual([]);
    expect((await owner.client.from("customers").delete().eq("id", c!.id).select("id")).data).toHaveLength(1);
    expect((await owner.client.from("customer_events").select("id").eq("customer_id", c!.id)).data).toEqual([]);
    expect((await owner.client.from("customer_requests").select("id").eq("customer_id", c!.id)).data).toEqual([]);
  });
});
