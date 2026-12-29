import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/api/errors";
import { operations, listActions, previewAction, decideAction, actionEvents, type Operation, type ServiceAction, type ActionEvent } from "@/api/serviceActions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from "@/components/ui/alert-dialog";

const labels: Record<Operation, string> = {request_statement: "Statement request", change_address: "Change of address", request_cheque_book: "Cheque book request", update_kyc: "KYC update"};
const fields: Record<Operation, string[]> = {request_statement: ["product_number", "month"], change_address: ["street", "city", "postal_code", "country"], request_cheque_book: ["product_number", "quantity"], update_kyc: ["verification_reference"]};
const fieldLabels: Record<string, string> = {product_number: "Account number", month: "Statement month", street: "Street", city: "City", postal_code: "Postal code", country: "Country code", quantity: "Cheque quantity", verification_reference: "Bank verification reference"};
type Preview = {receipt: ServiceAction; details: Record<string, string | number>};

export default function ServiceRequests() {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const [operation, setOperation] = useState<Operation>("request_statement");
  const [values, setValues] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<ServiceAction[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [timeline, setTimeline] = useState<{id: string; events: ActionEvent[]} | null>(null);
  const controller = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const recover = useCallback(async (signal: AbortSignal) => { const next = await listActions(signal); if (!signal.aborted) setRows(next); }, []);
  const failed = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.code === "AUTH_REQUIRED") { logout(); return; }
    setError("Service request unavailable or result uncertain. Refresh status before starting another request.");
  }, [logout]);
  useEffect(() => {
    const c = new AbortController(); controller.current = c;
    void recover(c.signal).catch(err => { if (!c.signal.aborted) failed(err); });
    return () => { c.abort(); controller.current = null; };
  }, [recover, failed]);
  async function perform(task: (signal: AbortSignal) => Promise<void>) {
    const c = controller.current;
    if (!c || inFlight.current) return;
    inFlight.current = true; setBusy(true); setError("");
    try { await task(c.signal); }
    catch (err) { if (!c.signal.aborted) { failed(err); await recover(c.signal).catch(() => {}); } }
    finally { inFlight.current = false; if (!c.signal.aborted) setBusy(false); }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const details: Record<string, string | number> = Object.fromEntries(fields[operation].map(key => [key, key === "quantity" ? Number(values[key] || "25") : values[key] || ""]));
    void perform(async signal => {
      try {
        const receipt = await previewAction(operation, details, crypto.randomUUID(), signal);
        setApproved(false);
        if (receipt.status === "AWAITING_CONSENT") setPreview({receipt, details});
        await recover(signal);
      } finally { if (!signal.aborted) setValues({}); }
    });
  }
  function decide(id: string, approve: boolean) {
    // Only the exact in-memory preview can be approved. Restored rows are read/decline only.
    if (approve && (!preview || preview.receipt.action_id !== id || !approved)) return;
    setPreview(null); setApproved(false); setValues({});
    void perform(async signal => { await decideAction(id, approve, signal); await recover(signal); });
  }
  return <div className="p-6 max-w-5xl mx-auto space-y-6">
    <h1 className="text-2xl font-semibold">{t("Service requests")}</h1>
    <p>{t("Use these protected forms for personal details. Never send addresses, documents, credentials or verification references in chat.")}</p>
    <p className="text-sm text-muted-foreground">{t("A request is complete only when its receipt says COMPLETED. ACCEPTED means pending bank processing. EXECUTING or UNCERTAIN must be checked with the bank; do not resend.")}</p>
    {error && <p role="alert" className="text-destructive">{t(error)}</p>}
    <Card><CardHeader><CardTitle>{t("New request")}</CardTitle></CardHeader><CardContent>
      <form onSubmit={submit} className="space-y-4" autoComplete="off">
        <label className="block">{t("Request type")}<select className="block border rounded p-2 w-full bg-background" value={operation} disabled={busy} onChange={e => {setOperation(e.target.value as Operation); setValues({});}}>
          {operations.map(op => <option key={op} value={op}>{t(labels[op])}</option>)}
        </select></label>
        {operation === "update_kyc" && <p>{t("Enter only the reference from the bank's secure verification process. Do not upload identity documents or enter an ID number.")}</p>}
        {fields[operation].map(key => <label key={key} className="block">{t(fieldLabels[key])}
          {key === "quantity" ? <select className="block border rounded p-2 bg-background" value={values[key] || "25"} disabled={busy} onChange={e => setValues({...values, [key]: e.target.value})}><option value="25">25</option><option value="50">50</option></select> :
          <input className="block border rounded p-2 w-full bg-background" name={key} type={key === "month" ? "month" : "text"} required disabled={busy} value={values[key] || ""} maxLength={key === "country" ? 2 : 200} pattern={key === "country" ? "[A-Z]{2}" : key === "verification_reference" ? "[A-Za-z0-9_-]{8,200}" : undefined} onChange={e => setValues({...values, [key]: e.target.value})} />}
        </label>)}
        <Button type="submit" disabled={busy || !!preview}>{t("Review exact request")}</Button>
      </form>
    </CardContent></Card>
    <div className="flex justify-between"><h2 className="text-xl font-semibold">{t("Your request receipts")}</h2><Button variant="outline" disabled={busy} onClick={() => void perform(recover)}>{t("Refresh status")}</Button></div>
    {rows.length === 0 && <p>{t("No service requests yet.")}</p>}
    {rows.map(row => <Card key={row.action_id}><CardContent className="pt-6 space-y-2">
      <p className="font-medium">{t(labels[row.operation])} — {t(row.status)}</p>
      <p className="break-all text-sm">{t("Request ID")}: {row.action_id}</p>
      <p>{t("Created")}: {new Date(row.created_at).toLocaleString()}</p>
      {row.bank_reference && <p>{t("Bank reference")}: {row.bank_reference}</p>}
      {row.status === "AWAITING_CONSENT" && <><p>{t("Restored previews cannot be approved. Decline this preview and create a new one to review exact details.")}</p><Button variant="outline" disabled={busy} onClick={() => decide(row.action_id, false)}>{t("Decline request")}</Button></>}
      <Button variant="outline" disabled={busy} onClick={() => void perform(async signal => { const events = await actionEvents(row.action_id, signal); setTimeline({id: row.action_id, events}); })}>{t("View audit trail")}</Button>
      {timeline?.id === row.action_id && <ol>{timeline.events.map(e => <li key={e.version}>{e.version}. {t(e.status)} — {new Date(e.created_at).toLocaleString()}</li>)}</ol>}
    </CardContent></Card>)}
    <AlertDialog open={!!preview}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("Review exact request")}</AlertDialogTitle><AlertDialogDescription>{t("These exact details will be sent to the bank only after your approval. They are not sent to the chat model.")}</AlertDialogDescription></AlertDialogHeader>
        {preview && <><p>{t(labels[preview.receipt.operation])}</p><dl className="space-y-1 break-words">{Object.entries(preview.details).map(([key, value]) => <div key={key}><dt className="font-medium">{t(fieldLabels[key])}</dt><dd>{value}</dd></div>)}</dl>
        <p>{t("Approval expires")}: {new Date(preview.receipt.expires_at).toLocaleString()}</p>
        <label><input type="checkbox" checked={approved} onChange={e => setApproved(e.target.checked)} /> {t("I approve sending these exact details to the bank.")}</label>
        <AlertDialogFooter><Button variant="outline" disabled={busy} onClick={() => decide(preview.receipt.action_id, false)}>{t("Decline request")}</Button><Button disabled={busy || !approved} onClick={() => decide(preview.receipt.action_id, true)}>{t("Approve request")}</Button></AlertDialogFooter></>}
      </AlertDialogContent>
    </AlertDialog>
  </div>;
}
