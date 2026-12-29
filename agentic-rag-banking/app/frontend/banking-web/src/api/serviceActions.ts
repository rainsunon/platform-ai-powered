import { z } from "zod";
import { getAuthToken } from "@/api/authToken";
import { ApiError, readApiError } from "@/api/errors";

export const operations = ["request_statement", "change_address", "request_cheque_book", "update_kyc"] as const;
export type Operation = typeof operations[number];
export const actionSchema = z.object({
  action_id: z.string().uuid(), operation: z.enum(operations),
  status: z.enum(["AWAITING_CONSENT", "EXECUTING", "ACCEPTED", "COMPLETED", "FAILED", "UNCERTAIN", "DECLINED", "EXPIRED"]),
  version: z.number().int().positive(), summary: z.string(), created_at: z.string(), expires_at: z.string(),
  bank_reference: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/).nullable(), data_source: z.string().nullable(),
}).superRefine((row, ctx) => {
  if ((row.status === "COMPLETED" || row.status === "ACCEPTED") && (!row.bank_reference || row.data_source !== "BANK_ADAPTER")) {
    ctx.addIssue({code: "custom", message: "Verified bank receipt required"});
  }
});
export type ServiceAction = z.infer<typeof actionSchema>;
const eventSchema = z.object({status: z.enum(["AWAITING_CONSENT", "EXECUTING", "ACCEPTED", "COMPLETED", "FAILED", "UNCERTAIN", "DECLINED", "EXPIRED"]), version: z.number().int(), created_at: z.string()});
export type ActionEvent = z.infer<typeof eventSchema>;
const base = process.env.NEXT_PUBLIC_RESPONSES_BFF_URL || "";
async function call<T>(path: string, schema: z.ZodType<T>, signal: AbortSignal, payload?: unknown): Promise<T> {
  const token = getAuthToken();
  if (!token) throw new ApiError("AUTH_REQUIRED");
  const response = await fetch(`${base}/service-actions${path}`, {
    method: payload === undefined ? "GET" : "POST", signal, cache: "no-store", redirect: "error",
    headers: {Authorization: `Bearer ${token}`, "Content-Type": "application/json"},
    ...(payload === undefined ? {} : {body: JSON.stringify(payload)}),
  });
  if (!response.ok) throw await readApiError(response);
  const parsed = schema.safeParse(await response.json());
  signal.throwIfAborted();
  if (!parsed.success) throw new ApiError("SERVICE_UNAVAILABLE");
  return parsed.data;
}
export const listActions = (signal: AbortSignal) => call("", z.array(actionSchema), signal);
export const actionEvents = (id: string, signal: AbortSignal) => call(`/${encodeURIComponent(id)}/events`, z.array(eventSchema), signal);
export const previewAction = (operation: Operation, parameters: Record<string, string | number>, idempotencyKey: string, signal: AbortSignal) =>
  call("/preview", actionSchema, signal, {operation, parameters, idempotency_key: idempotencyKey});
export const decideAction = (id: string, approve: boolean, signal: AbortSignal) =>
  call(`/${encodeURIComponent(id)}/decision`, actionSchema, signal, {approve});
