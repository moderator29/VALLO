import { describe, expect, it, vi } from "vitest";

vi.mock("../../supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("../guard", () => ({ requireAdmin: async () => ({ state: "not-admin" }) }));

import { mandateStep, type MandateRow } from "./listings";

const row = (over: Partial<MandateRow>): MandateRow => ({
  id: "m1",
  listingId: "l1",
  listingTitle: null,
  listingReference: null,
  kind: "letter",
  principalName: "Owner",
  principalPhone: null,
  exclusive: null,
  signedOn: null,
  expiresOn: null,
  hasDocument: true,
  supersededAt: null,
  status: "pending",
  rejectionReason: null,
  reviewedAt: null,
  createdAt: "2026-11-30T10:00:00Z",
  ...over,
});

/* The same three conditions the publish gate asks: approved, not superseded, in date. */
describe("the mandate step of going live (1 December 2026)", () => {
  const today = "2026-12-01";
  it("is not needed for an owner's own listing", () => {
    expect(mandateStep("owner", [], today).state).toBe("not_needed");
  });
  it("is missing for an agent's listing with none filed", () => {
    expect(mandateStep("agent", [], today).state).toBe("missing");
  });
  it("waits on a pending one", () => {
    expect(mandateStep("firm", [row({ status: "pending" })], today).state).toBe("pending");
  });
  it("is live only when approved, not superseded and in date", () => {
    expect(mandateStep("agent", [row({ status: "approved" })], today).state).toBe("live");
    expect(mandateStep("agent", [row({ status: "approved", expiresOn: "2026-11-30" })], today).state).toBe("expired");
    expect(mandateStep("agent", [row({ status: "approved", supersededAt: "2026-11-01T00:00:00Z" })], today).state).toBe("missing");
    expect(mandateStep("agent", [row({ status: "rejected" })], today).state).toBe("rejected");
  });
});
