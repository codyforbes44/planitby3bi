import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { MarketingLayout, MarketingPage } from "@/components/marketing/marketing-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitContactMessage } from "@/lib/billing.functions";
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_TEL, SUPPORT_PHONE_SMS } from "@/lib/plans";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/contact")({
  head: () =>
    pageMeta({
      title: "Contact — plan.It",
      description: "Contact the plan.It team by email, phone, text, or message form for product and billing help.",
      path: "/contact",
    }),
  component: Contact,
});

function Contact() {
  const send = useServerFn(submitContactMessage);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    try {
      await send({
        data: {
          name: String(fd.get("name") ?? ""),
          email: String(fd.get("email") ?? ""),
          subject: String(fd.get("subject") ?? "") || undefined,
          body: String(fd.get("body") ?? ""),
        },
      });
      setDone(true);
      toast.success("Message sent. We'll be in touch.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <MarketingLayout>
      <MarketingPage title="Talk to us." subtitle={`We answer fast. Email ${SUPPORT_EMAIL}, or call or text ${SUPPORT_PHONE}.`}>
        <div className="mb-6 flex flex-wrap gap-3 text-sm">
          <a href={`mailto:${SUPPORT_EMAIL}`} className="rounded-full border border-border px-4 py-2 hover:bg-muted">Email {SUPPORT_EMAIL}</a>
          <a href={SUPPORT_PHONE_TEL} className="rounded-full border border-border px-4 py-2 hover:bg-muted">Call {SUPPORT_PHONE}</a>
          <a href={SUPPORT_PHONE_SMS} className="rounded-full border border-border px-4 py-2 hover:bg-muted">Text {SUPPORT_PHONE}</a>
        </div>
        {done ? (
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-8 text-center">
            <h2 className="font-serif text-2xl">Got it — thank you.</h2>
            <p className="mt-2 text-sm text-muted-foreground">We'll get back to you within one business day.</p>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="grid gap-4 rounded-2xl border border-border bg-card p-6 sm:p-8">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="name">Name</Label>
                <Input id="name" name="name" required maxLength={120} />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" required maxLength={200} />
              </div>
            </div>
            <div>
              <Label htmlFor="subject">Subject (optional)</Label>
              <Input id="subject" name="subject" maxLength={200} />
            </div>
            <div>
              <Label htmlFor="body">Message</Label>
              <Textarea id="body" name="body" required minLength={1} maxLength={5000} rows={6} />
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Send message"}</Button>
            </div>
          </form>
        )}
      </MarketingPage>
    </MarketingLayout>
  );
}