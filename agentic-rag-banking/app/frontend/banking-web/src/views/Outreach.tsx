import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/context/AuthContext";
import { createOutreach, decideOutreach, generateDraft, listApprovals, type Approval } from "@/api/outreach";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card } from "@/components/ui/card";

export default function Outreach() {
  const { user, sessionKey } = useAuth();
  const { t } = useTranslation();
  const client = useQueryClient();
  const [offset, setOffset] = useState(0);
  const key = ["outreach", sessionKey, user?.id, user?.identityVersion];
  const queue = useQuery({ queryKey: [...key, offset], queryFn: ({ signal }) => listApprovals(signal, offset), refetchInterval: 5000, retry: false });
  const controller = useRef(new AbortController());
  useEffect(() => { controller.current = new AbortController(); const active = controller.current; return () => active.abort(); }, []);
  const [channel, setChannel] = useState<"email" | "whatsapp">("email");
  const [customer, setCustomer] = useState("");
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [template, setTemplate] = useState("");
  const [language, setLanguage] = useState("en_US");
  const [instructions, setInstructions] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [review, setReview] = useState<Approval | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: key });
  const create = useMutation({
    mutationFn: () => createOutreach({ customer_id: customer, channel, recipient, subject, body, template_name: channel === "whatsapp" ? template : null, template_language: language, idempotency_key: idempotencyKey }, controller.current.signal),
    onSuccess: async () => { setBody(""); setIdempotencyKey(crypto.randomUUID()); await refresh(); },
    retry: false,
  });
  const decision = useMutation({
    mutationFn: ({ item, approve }: { item: Approval; approve: boolean }) => decideOutreach(item, approve, controller.current.signal),
    onSuccess: async () => { setReview(null); await refresh(); },
    onError: () => { void refresh(); }, retry: false,
  });
  const draft = useMutation({ mutationFn: () => generateDraft(instructions, user?.locale || "en", controller.current.signal), onSuccess: setBody, retry: false });
  function submit(event: FormEvent) { event.preventDefault(); if (!create.isPending) create.mutate(); }

  return <section className="space-y-6">
    <div><h2 className="text-2xl font-semibold">{t("Outreach approvals")}</h2><p className="text-muted-foreground">{t("A second staff member reviews the exact message before sending.")}</p></div>
    <Card className="p-5"><form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <label>{t("Customer ID")}<Input required value={customer} onChange={e => setCustomer(e.target.value)} /></label>
      <label>{t("Channel")}<select className="block w-full rounded border p-2" value={channel} onChange={e => setChannel(e.target.value as "email" | "whatsapp")}><option value="email">Email</option><option value="whatsapp">WhatsApp</option></select></label>
      <label>{t("Recipient")}<Input required type={channel === "email" ? "email" : "tel"} value={recipient} onChange={e => setRecipient(e.target.value)} /></label>
      <label>{t("Subject")}<Input value={subject} onChange={e => setSubject(e.target.value)} maxLength={200} /></label>
      {channel === "whatsapp" && <><label>{t("Approved template name")}<Input required value={template} onChange={e => setTemplate(e.target.value)} /></label><label>{t("Template language")}<Input required value={language} onChange={e => setLanguage(e.target.value)} /></label></>}
      <label className="sm:col-span-2">{t("Draft instructions")}<Input value={instructions} onChange={e => setInstructions(e.target.value)} maxLength={5000} /></label>
      <Button type="button" variant="outline" disabled={!instructions.trim() || draft.isPending} onClick={() => draft.mutate()}>{t("Generate draft")}</Button>
      <label className="sm:col-span-2">{t(channel === "whatsapp" ? "Template body parameter" : "Message")}<Textarea required value={body} onChange={e => setBody(e.target.value)} maxLength={20000} rows={5} /></label>
      <Button type="submit" disabled={create.isPending}>{t("Submit for review")}</Button>
      {(create.isError || draft.isError) && <p role="alert">{t("Request unavailable. Refresh the queue before trying again.")}</p>}
    </form></Card>
    {queue.isError && <p role="alert">{t("Approval queue unavailable")}</p>}
    {decision.isError && <p role="alert">{t("Review could not be completed. Refresh to check its status.")}</p>}
    {queue.isPending && <p role="status">{t("Loading approvals...")}</p>}
    {queue.data?.length === 0 && <p>{t("No outreach messages")}</p>}
    <div className="space-y-3">{queue.data?.map(item => <Card key={item.id} className="p-4 space-y-2">
      <p className="font-medium">{item.channel} · {item.draft.recipient}</p><p>{item.draft.subject}</p><p>{t(`outreach.status.${item.status}`)}</p>
      <Button variant="outline" onClick={() => setReview(item)}>{t("Review message")}</Button>
    </Card>)}</div>
    <div className="flex gap-2"><Button variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset-50))}>{t("Previous")}</Button><Button variant="outline" disabled={(queue.data?.length || 0) < 50} onClick={() => setOffset(offset+50)}>{t("Next")}</Button></div>
    <Dialog open={Boolean(review)} onOpenChange={open => { if (!open && !decision.isPending) setReview(null); }}>{review && <DialogContent className="max-h-[90vh] overflow-auto">
      <DialogHeader><DialogTitle>{t("Review message")}</DialogTitle><DialogDescription>{t("Review the recipient and exact content before approving.")}</DialogDescription></DialogHeader>
      <p>{review.draft.recipient}</p><p>{review.draft.subject}</p>
      {review.channel === "whatsapp" && <p>{review.draft.template_name} · {review.draft.template_language}</p>}
      <p className="whitespace-pre-wrap break-words">{review.draft.body}</p>
      <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={decision.isPending} onClick={() => setReview(null)}>{t("Close")}</Button>
      {review.status === "PENDING" && review.created_by !== user?.id && <><Button disabled={decision.isPending} onClick={() => decision.mutate({ item: review, approve: true })}>{t("Approve and send")}</Button><Button variant="destructive" disabled={decision.isPending} onClick={() => decision.mutate({ item: review, approve: false })}>{t("Reject")}</Button></>}
      {review.created_by === user?.id && <p>{t("Another staff member must review your message.")}</p>}</div>
    </DialogContent>}</Dialog>
  </section>;
}
