import { type ReactElement, type ReactNode, isValidElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ServiceRequests from "./ServiceRequests";
const h = vi.hoisted(() => ({cursor: 0, refsCursor: 0, states: [] as unknown[], refs: [] as Array<{current: unknown}>, effects: [] as Array<() => void | (() => void)>, list: vi.fn(), preview: vi.fn(), decide: vi.fn(), events: vi.fn(), logout: vi.fn()}));
vi.mock("react", async original => ({...await original<typeof import("react")>(),
 useState: (value: unknown) => { const i = h.cursor++; if (!(i in h.states)) h.states[i] = value; return [h.states[i], (next: unknown) => {h.states[i] = typeof next === "function" ? next(h.states[i]) : next;}]; },
 useRef: (value: unknown) => {const i = h.refsCursor++; if (!(i in h.refs)) h.refs[i] = {current: value}; return h.refs[i];},
 useEffect: (effect: () => void | (() => void)) => {h.effects.push(effect);},
 useCallback: (callback: unknown) => callback,
}));
vi.mock("react-i18next", () => ({useTranslation: () => ({t: (key: string) => key})}));
vi.mock("@/context/AuthContext", () => ({useAuth: () => ({logout: h.logout})}));
vi.mock("@/api/serviceActions", () => ({operations: ["request_statement", "change_address", "request_cheque_book", "update_kyc"], listActions: h.list, previewAction: h.preview, decideAction: h.decide, actionEvents: h.events}));
function nodes(node: ReactNode): ReactElement<Record<string, unknown>>[] {
 if (Array.isArray(node)) return node.flatMap(nodes);
 if (!isValidElement<Record<string, unknown>>(node)) return [];
 return [node, ...nodes(node.props.children as ReactNode)];
}
function text(node: ReactNode): string { if (Array.isArray(node)) return node.map(text).join(""); if (isValidElement<{children?: ReactNode}>(node)) return text(node.props.children); return typeof node === "string" || typeof node === "number" ? String(node) : ""; }
function render() {h.cursor = 0; h.refsCursor = 0; h.effects = []; return ServiceRequests();}
const receipt = {action_id: "10000000-0000-4000-8000-000000000001", operation: "change_address", status: "AWAITING_CONSENT", version: 1, summary: "Change address", created_at: "2026-12-27T00:00:00Z", expires_at: "2026-12-27T00:10:00Z", bank_reference: null, data_source: null};
beforeEach(() => {vi.clearAllMocks(); h.states = []; h.refs = []; h.effects = []; h.list.mockResolvedValue([]); h.preview.mockResolvedValue(receipt); h.decide.mockResolvedValue({...receipt,status: "COMPLETED"});});
async function settle() { for (let i=0;i<8;i++) await Promise.resolve(); }
describe("service form consent and recovery", () => {
 it("offers no approval for a restored preview", () => {
   h.states = ["change_address", {}, [receipt], null, false, false, "", null];
   const tree = render();
   expect(text(tree)).toContain("Restored previews cannot be approved.");
   expect(text(tree)).not.toContain("Approve request");
   expect(text(tree)).toContain("Decline request");
 });
 it("requires exact local review and explicit consent before dispatch", async () => {
   const details = {street: "123 Private Street", city: "Toronto", postal_code: "M1M1M1", country: "CA"};
   h.states = ["change_address", details, [], null, false, false, "", null];
   let tree = render(); h.effects[0](); await settle();
   const form = nodes(tree).find(n => n.type === "form")!;
   (form.props.onSubmit as (e: unknown) => void)({preventDefault: vi.fn()}); await settle();
   expect(h.preview).toHaveBeenCalledWith("change_address", details, expect.any(String), expect.any(AbortSignal));
   expect(h.decide).not.toHaveBeenCalled();
   tree = render(); expect(text(tree)).toContain("123 Private Street");
   const approve = nodes(tree).find(n => n.props.children === "Approve request")!;
   expect(approve.props.disabled).toBe(true);
   (approve.props.onClick as () => void)(); expect(h.decide).not.toHaveBeenCalled();
   const checkbox = nodes(tree).find(n => n.type === "input" && n.props.type === "checkbox")!;
   (checkbox.props.onChange as (e: unknown) => void)({target: {checked: true}});
   tree = render(); const ready = nodes(tree).find(n => n.props.children === "Approve request")!;
   (ready.props.onClick as () => void)(); await settle();
   expect(h.decide).toHaveBeenCalledTimes(1);
   expect(h.decide).toHaveBeenCalledWith(receipt.action_id, true, expect.any(AbortSignal));
   expect(text(render())).not.toContain("123 Private Street");
 });
 it("aborts outstanding recovery when the authenticated view unmounts", () => {
   h.list.mockImplementation(() => new Promise(() => {})); render();
   const cleanup = h.effects[0]() as () => void;
   const signal = h.list.mock.calls[0][0] as AbortSignal;
   cleanup(); expect(signal.aborted).toBe(true);
 });
});
