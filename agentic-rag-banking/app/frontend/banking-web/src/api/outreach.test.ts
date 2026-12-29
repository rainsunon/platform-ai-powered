import { afterEach, describe, expect, it, vi } from "vitest";
import { createOutreach, decideOutreach, listApprovals, type Approval } from "./outreach";

vi.mock("./authToken", () => ({ getAuthToken: () => "synthetic-staff-token" }));
const item: Approval = {
  id: "391c038a-3454-48ae-bd15-3dd6c347dc1d", customer_id: "customer", created_by: "author", channel: "email", status: "PENDING", version: 1,
  draft: { customer_id: "customer", channel: "email", recipient: "synthetic@example.com", subject: "Subject", body: "Exact message", template_name: null, template_language: "en_US", idempotency_key: "c6d65a35-0619-4ee9-9091-804ac845714a" },
};
afterEach(() => vi.unstubAllGlobals());

describe("reviewed outreach API", () => {
  it("queues an immutable draft through the BFF without approving it", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(item)));
    vi.stubGlobal("fetch", fetch);
    await createOutreach(item.draft, new AbortController().signal);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe("/outreach");
    expect(JSON.parse(options.body)).toEqual(item.draft);
    expect(options.headers.Authorization).toBe("Bearer synthetic-staff-token");
    expect(options.cache).toBe("no-store");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("approves only the displayed identifier and version", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...item, status: "SENT", version: 3 })));
    vi.stubGlobal("fetch", fetch);
    await decideOutreach(item, true, new AbortController().signal);
    expect(fetch.mock.calls[0][0]).toBe(`/outreach/${item.id}/decision`);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ approve: true, version: 1 });
  });

  it("rejects invalid queue responses and never sends a follow-up request", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('[{"status":"SENT"}]'));
    vi.stubGlobal("fetch", fetch);
    await expect(listApprovals(new AbortController().signal)).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
