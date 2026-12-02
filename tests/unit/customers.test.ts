import { describe, expect, it, vi } from "vitest";
import { finalizeCustomerSummary } from "@/lib/ai/customer-summary";
import { customerRequestSchema, customerRequestUpdateSchema, customerSchema } from "@/lib/validation/customer";
import { fakeClient, jsonRequest, params, type FakeClient } from "./support/fake-supabase";

const state = vi.hoisted(() => ({ client: null as unknown, org: null as unknown }));
vi.mock("@/lib/db/server", () => ({ createClient: async () => state.client }));
vi.mock("@/lib/organizations/current", () => ({ getCurrentOrganization: async () => state.org }));

import { POST } from "@/app/api/customers/route";
import { DELETE } from "@/app/api/customers/[customerId]/route";

const setClient = (client: FakeClient) => ((state.client = client), client);
const CUSTOMER = "33333333-3333-4333-8333-333333333333";

describe("Kundenkontakt", () => {
  it("summary points keep only valid sources and get names back", () => {
    const out = finalizeCustomerSummary(
      {
        points: [
          { text: "Person A wartet auf das Angebot (E1)", source_ids: ["e1", "E9"] },
          { text: "Ohne Quelle", source_ids: [] },
          { text: "Zweiter Punkt", source_ids: ["2"] },
        ],
        open_items: [{ text: "Rückruf bei Person A", source_ids: ["E2"] }],
      },
      { E1: "ev-1", E2: "ev-2" },
      { "Person A": "Jana Keller" },
    );
    expect(out.points).toEqual([
      { text: "Jana Keller wartet auf das Angebot", event_ids: ["ev-1"] },
      { text: "Zweiter Punkt", event_ids: ["ev-2"] },
    ]);
    expect(out.open_items).toEqual([{ text: "Rückruf bei Jana Keller", event_ids: ["ev-2"] }]);
  });

  it("validates customers and request changes", () => {
    expect(customerSchema.safeParse({ name: "Nordlicht AG", email: "" }).data).toMatchObject({ email: null, phone: null });
    expect(customerSchema.safeParse({ name: "X", email: "kein-mail" }).success).toBe(false);
    expect(customerRequestUpdateSchema.safeParse({}).success).toBe(false);
    // The browser sends what it parsed itself: null for empty fields must pass again on the server.
    expect(customerRequestSchema.safeParse({ title: "Angebot", category: null, teamId: null }).success).toBe(true);
    expect(customerRequestUpdateSchema.safeParse({ status: "done" }).success).toBe(true);
  });

  it("guests cannot create customers", async () => {
    state.org = { id: "org", name: "Org", role: "guest" };
    setClient(fakeClient({}));
    expect((await POST(jsonRequest({ name: "Nordlicht" }))).status).toBe(403);
  });

  it("deleting without the right reports forbidden", async () => {
    setClient(fakeClient({ tables: { customers: [{ data: [] }] } }));
    const res = await DELETE(new Request("http://localhost", { method: "DELETE" }), params({ customerId: CUSTOMER }));
    expect(res.status).toBe(403);
  });
});
