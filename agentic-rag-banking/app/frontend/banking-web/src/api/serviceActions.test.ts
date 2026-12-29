import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listActions, previewAction, decideAction } from "./serviceActions";
const fetchMock = vi.fn();
const receipt = { action_id: "10000000-0000-4000-8000-000000000001", operation: "change_address", status: "AWAITING_CONSENT", version: 1, summary: "Change address", created_at: "2026-12-27T00:00:00Z", expires_at: "2026-12-27T00:10:00Z", bank_reference: null, data_source: null };
beforeEach(() => { vi.stubGlobal("localStorage", {getItem: () => "synthetic-jwt"}); vi.stubGlobal("fetch", fetchMock); fetchMock.mockReset().mockResolvedValue(new Response(JSON.stringify(receipt))); });
afterEach(() => vi.unstubAllGlobals());
describe("protected service actions", () => {
  it("previews exact private data through the BFF with identity only in headers", async () => {
    const parameters = {street: "123 Private Street", city: "Toronto", postal_code: "M1M1M1", country: "CA"};
    await previewAction("change_address", parameters, receipt.action_id, new AbortController().signal);
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/service-actions\/preview$/);
    expect(url).not.toContain("Private Street");
    expect(JSON.parse(request.body)).toEqual({operation: "change_address", parameters, idempotency_key: receipt.action_id});
    expect(request.headers.Authorization).toBe("Bearer synthetic-jwt");
    expect(request.cache).toBe("no-store"); expect(request.redirect).toBe("error");
  });
  it("sends only the opaque action ID and explicit boolean on approval", async () => {
    await decideAction(receipt.action_id, true, new AbortController().signal);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/decision$/);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({approve: true});
  });
  it("never retries an uncertain POST", async () => {
    fetchMock.mockRejectedValue(new TypeError("Network error"));
    await expect(decideAction(receipt.action_id, true, new AbortController().signal)).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("rejects unknown states", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify([{...receipt, status: "MAGIC_SUCCESS"}])));
    await expect(listActions(new AbortController().signal)).rejects.toMatchObject({code: "SERVICE_UNAVAILABLE"});
  });
});

it.each(["ACCEPTED", "COMPLETED"])("rejects %s without a verified bank receipt", async status => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify([{...receipt, status}])));
  await expect(listActions(new AbortController().signal)).rejects.toMatchObject({code: "SERVICE_UNAVAILABLE"});
});
