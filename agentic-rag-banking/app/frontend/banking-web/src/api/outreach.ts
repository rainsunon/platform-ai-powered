import { z } from "zod";
import { getAuthToken } from "./authToken";
import { ApiError, readApiError } from "./errors";

const base = process.env.NEXT_PUBLIC_RESPONSES_BFF_URL || "";
const draftSchema = z.object({
  customer_id: z.string(), channel: z.enum(["email", "whatsapp"]),
  recipient: z.string(), subject: z.string(), body: z.string(),
  template_name: z.string().nullable(), template_language: z.string(),
  idempotency_key: z.string().uuid(),
});
export const approvalSchema = z.object({
  id: z.string().uuid(), customer_id: z.string(), created_by: z.string(),
  channel: z.enum(["email", "whatsapp"]),
  status: z.enum(["PENDING", "SENDING", "SENT", "REJECTED", "UNCERTAIN", "FAILED"]),
  version: z.number().int().positive(), draft: draftSchema,
});
export type OutreachDraft = z.infer<typeof draftSchema>;
export type Approval = z.infer<typeof approvalSchema>;

async function request(path: string, signal: AbortSignal, body?: unknown): Promise<unknown> {
  const token = getAuthToken();
  if (!token) throw new ApiError("AUTH_REQUIRED");
  const response = await fetch(`${base}/outreach${path}`, {
    method: body === undefined ? "GET" : "POST", signal, cache: "no-store", redirect: "error",
    headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw await readApiError(response);
  const value = await response.json();
  signal.throwIfAborted();
  return value;
}

export async function listApprovals(signal: AbortSignal, offset = 0): Promise<Approval[]> {
  return z.array(approvalSchema).parse(await request(`?offset=${offset}`, signal));
}

export async function createOutreach(draft: OutreachDraft, signal: AbortSignal): Promise<Approval> {
  return approvalSchema.parse(await request("", signal, draftSchema.parse(draft)));
}

export async function decideOutreach(item: Approval, approve: boolean, signal: AbortSignal): Promise<Approval> {
  return approvalSchema.parse(await request(`/${item.id}/decision`, signal, { approve, version: item.version }));
}

export async function generateDraft(instructions: string, locale: string, signal: AbortSignal): Promise<string> {
  const result = z.object({ body: z.string(), status: z.literal("DRAFT") }).parse(await request("/draft", signal, { instructions, locale }));
  return result.body;
}
