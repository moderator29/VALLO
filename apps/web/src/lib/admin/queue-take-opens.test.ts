import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * "TAKE IT" OPENS THE ROW (1 December 2026). The founder took an application
 * from the queue and landed back on the list with nothing in front of him.
 * Taking a row now opens its own review screen; a row somebody else holds, or
 * a take that failed, goes back to the queue with the banner that says so.
 */
const rpc = vi.fn();
const redirect = vi.fn((href: string) => {
  throw new Error(`REDIRECT ${href}`);
});

vi.mock("next/navigation", () => ({ redirect: (href: string) => redirect(href) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/catalogue/invalidate", () => ({ catalogueChanged: () => undefined }));
vi.mock("../supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("../locale", () => ({ getLocale: async () => "en" }));
vi.mock("./audit", () => ({ writeAudit: async () => undefined }));
vi.mock("./actions", () => ({ reviewAgentApplication: vi.fn(), reviewListing: vi.fn(), setTicketStatus: vi.fn() }));
vi.mock("./guard", () => ({
  requireAdmin: async () => ({ state: "admin", userClient: { rpc }, supabase: {}, user: { id: "me" } }),
}));

import { takeRow } from "./queue-desk-actions";

const ID = "511a42a7-92d6-43f3-a3d3-28b2bb5dec9b";
const form = (kind: string, extra: Record<string, string> = {}) => {
  const data = new FormData();
  data.set("item", `${kind}:${ID}`);
  for (const [key, value] of Object.entries(extra)) data.set(key, value);
  return data;
};

describe("taking a row", () => {
  beforeEach(() => {
    rpc.mockReset();
    redirect.mockClear();
  });

  it("opens an application's own review screen once it is yours", async () => {
    rpc.mockResolvedValue({ data: { status: "ok" }, error: null });
    await expect(takeRow(form("application", { tab: "applications" }))).rejects.toThrow(`REDIRECT /admin/agents/${ID}?claim=taken`);
    expect(rpc).toHaveBeenCalledWith("queue_take", { p_kind: "application", p_item: ID });
  });

  it("opens a listing, a report and a ticket the same way", async () => {
    rpc.mockResolvedValue({ data: { status: "ok" }, error: null });
    await expect(takeRow(form("listing"))).rejects.toThrow(`REDIRECT /admin/listings/${ID}?claim=taken`);
    await expect(takeRow(form("report"))).rejects.toThrow(`REDIRECT /admin/queue/reports/${ID}?claim=taken`);
    await expect(takeRow(form("ticket"))).rejects.toThrow(`REDIRECT /admin/support?ticket=${ID}&claim=taken`);
  });

  it("opens a host application's own review screen", async () => {
    rpc.mockResolvedValue({ data: { status: "ok" }, error: null });
    await expect(takeRow(form("business", { tab: "businesses" }))).rejects.toThrow(`REDIRECT /admin/businesses/${ID}?claim=taken`);
    expect(rpc).toHaveBeenCalledWith("queue_take", { p_kind: "business", p_item: ID });
  });

  it("goes back to the queue when somebody else holds it", async () => {
    rpc.mockResolvedValue({ data: { status: "taken" }, error: null });
    await expect(takeRow(form("application", { tab: "applications" }))).rejects.toThrow("REDIRECT /admin/queue?tab=applications&claim=held");
  });
});
