import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { useSettings, DEFAULT_SETTINGS, type Settings } from "@/lib/settings";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Bell, BellOff, MoonStar, RotateCcw, TestTube, UserRound, Save, Palette, Check, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { useReminders } from "@/hooks/use-reminders";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getMyProfile, updateMyProfile, setAssistantLook } from "@/lib/profile.functions";
import { listCustomLooks } from "@/lib/looks.functions";
import { ManageLooksDialog } from "@/components/manage-looks-dialog";
import { AssistantAvatar } from "@/components/assistant-avatar";
import {
  allLooks,
  registerCustomLooks,
  resolveLook,
  lookReadback,
  DEFAULT_LOOK,
  type CustomLook,
} from "@/lib/assistant-looks";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — plan.It" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const [s, set] = useSettings();
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission,
  );

  // Allow firing an immediate test alert from the settings page.
  useReminders(() => []);

  async function requestBrowser() {
    if (typeof Notification === "undefined") return;
    const p = await Notification.requestPermission();
    setPermission(p);
    if (p !== "granted") toast.error("Browser notifications were blocked.");
    else toast.success("Browser notifications enabled.");
  }

  function sendTest() {
    if (s.channels.inApp) toast("Reminder test", { description: "This is how in-app reminders look." });
    if (s.channels.browser && typeof Notification !== "undefined" && Notification.permission === "granted") {
      try { new Notification("Reminder test", { body: "This is how browser reminders look.", silent: !s.sound }); } catch {}
    }
    if (!s.channels.inApp && !s.channels.browser) toast.warning("Enable at least one channel to receive reminders.");
  }

  function reset() {
    set(() => DEFAULT_SETTINGS);
    toast.success("Settings restored to defaults.");
  }

  const patch = (u: Partial<Settings>) => set((p) => ({ ...p, ...u }));

  return (
    <PageShell title="Settings" subtitle="Tune how reminders find you.">
      <div className="space-y-6">
        <ProfileSection />
        <LooksSection />

        <Section title="Reminder channels" icon={<Bell className="h-4 w-4" />}>
          <Row
            label="In-app toasts"
            description="Show a banner inside the app when something is due."
          >
            <Switch
              checked={s.channels.inApp}
              onCheckedChange={(v) => patch({ channels: { ...s.channels, inApp: v } })}
              aria-label="Toggle in-app toasts"
            />
          </Row>
          <Row
            label="Browser notifications"
            description={
              permission === "unsupported" ? "Not supported on this device."
              : permission === "denied" ? "Blocked. Re-enable in your browser settings."
              : permission === "default" ? "Permission not yet granted."
              : "System notifications even when the app isn't focused."
            }
          >
            <div className="flex items-center gap-2">
              {permission !== "granted" && permission !== "unsupported" && (
                <Button size="sm" variant="outline" onClick={requestBrowser}>Allow</Button>
              )}
              <Switch
                checked={s.channels.browser && permission === "granted"}
                disabled={permission !== "granted"}
                onCheckedChange={(v) => patch({ channels: { ...s.channels, browser: v } })}
                aria-label="Toggle browser notifications"
              />
            </div>
          </Row>
          <Row label="Notification sound" description="Play the OS chime with browser notifications.">
            <Switch
              checked={s.sound}
              onCheckedChange={(v) => patch({ sound: v })}
              aria-label="Toggle sound"
            />
          </Row>
        </Section>

        <Section title="Due-date thresholds" icon={<TestTube className="h-4 w-4" />}>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Alert lead time</Label>
              <span className="text-sm tabular-nums text-muted-foreground">
                {s.leadDays === 0 ? "On the day" : `${s.leadDays} day${s.leadDays === 1 ? "" : "s"} before`}
              </span>
            </div>
            <Slider
              min={0} max={14} step={1}
              value={[s.leadDays]}
              onValueChange={([v]) => patch({ leadDays: v ?? 0 })}
              aria-label="Days before due"
            />
            <p className="text-xs text-muted-foreground">
              Items get a reminder once they fall within this window.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Check frequency</Label>
              <span className="text-sm tabular-nums text-muted-foreground">
                every {s.checkIntervalMin} min
              </span>
            </div>
            <Slider
              min={1} max={30} step={1}
              value={[s.checkIntervalMin]}
              onValueChange={([v]) => patch({ checkIntervalMin: v ?? 1 })}
              aria-label="Check frequency in minutes"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Re-alert window</Label>
              <span className="text-sm tabular-nums text-muted-foreground">
                {s.resnoozeHours}h between repeats
              </span>
            </div>
            <Slider
              min={1} max={72} step={1}
              value={[s.resnoozeHours]}
              onValueChange={([v]) => patch({ resnoozeHours: v ?? 24 })}
              aria-label="Hours between repeat alerts"
            />
          </div>
        </Section>

        <Section title="What to remind me about" icon={<Bell className="h-4 w-4" />}>
          {(Object.keys(s.sections) as Array<keyof typeof s.sections>).map((k) => (
            <Row key={k} label={cap(k)} description={`Reminders from ${k}.`}>
              <Switch
                checked={s.sections[k]}
                onCheckedChange={(v) => patch({ sections: { ...s.sections, [k]: v } })}
                aria-label={`Toggle ${k}`}
              />
            </Row>
          ))}
        </Section>

        <Section title="Quiet hours" icon={<MoonStar className="h-4 w-4" />}>
          <Row label="Mute during quiet hours" description="No alerts will fire inside this window.">
            <Switch
              checked={s.quietHours.enabled}
              onCheckedChange={(v) => patch({ quietHours: { ...s.quietHours, enabled: v } })}
              aria-label="Toggle quiet hours"
            />
          </Row>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="qh-start">From</Label>
              <Input
                id="qh-start" type="time"
                value={s.quietHours.start}
                onChange={(e) => patch({ quietHours: { ...s.quietHours, start: e.target.value } })}
                disabled={!s.quietHours.enabled}
                className="h-11"
              />
            </div>
            <div>
              <Label htmlFor="qh-end">Until</Label>
              <Input
                id="qh-end" type="time"
                value={s.quietHours.end}
                onChange={(e) => patch({ quietHours: { ...s.quietHours, end: e.target.value } })}
                disabled={!s.quietHours.enabled}
                className="h-11"
              />
            </div>
          </div>
        </Section>

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <Button onClick={sendTest} className="gap-2">
            <Bell className="h-4 w-4" />Send a test reminder
          </Button>
          <Button variant="outline" onClick={reset} className="gap-2">
            <RotateCcw className="h-4 w-4" />Restore defaults
          </Button>
          {!s.channels.inApp && !s.channels.browser && (
            <span className="inline-flex items-center gap-1 text-xs text-destructive">
              <BellOff className="h-3.5 w-3.5" />All reminder channels are off.
            </span>
          )}
        </div>
      </div>
    </PageShell>
  );
}

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border/60 bg-card/70 p-4 paper">
      <header className="mb-3 flex items-center gap-2 text-sm font-serif">
        <span className="text-muted-foreground">{icon}</span>{title}
      </header>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Row({ label, description, children }: { label: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0 flex-1">
        <div className="text-sm">{label}</div>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function cap(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }

type ProfileForm = {
  full_name: string;
  preferred_name: string;
  email: string;
  slack_email: string;
  phone: string;
  address: string;
  birthday: string;
  timezone: string;
  pronouns: string;
  notes: string;
};

const EMPTY_PROFILE: ProfileForm = {
  full_name: "", preferred_name: "", email: "", slack_email: "", phone: "",
  address: "", birthday: "", timezone: "", pronouns: "", notes: "",
};

function ProfileSection() {
  const qc = useQueryClient();
  const fetchProfile = useServerFn(getMyProfile);
  const saveProfile = useServerFn(updateMyProfile);
  const { data, isLoading } = useQuery({
    queryKey: ["my-profile"],
    queryFn: () => fetchProfile({}),
  });
  const [form, setForm] = useState<ProfileForm>(EMPTY_PROFILE);

  useEffect(() => {
    if (!data) return;
    setForm({
      full_name: data.full_name ?? "",
      preferred_name: data.preferred_name ?? "",
      email: data.email ?? "",
      slack_email: (data as any).slack_email ?? "",
      phone: data.phone ?? "",
      address: data.address ?? "",
      birthday: data.birthday ?? "",
      timezone: data.timezone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || ""),
      pronouns: data.pronouns ?? "",
      notes: data.notes ?? "",
    });
  }, [data]);

  const m = useMutation({
    mutationFn: () => saveProfile({ data: form }),
    onSuccess: () => {
      toast.success("Profile saved");
      qc.invalidateQueries({ queryKey: ["my-profile"] });
    },
    onError: (e: any) => toast.error("Couldn’t save profile", { description: e?.message ?? String(e) }),
  });

  const f = <K extends keyof ProfileForm>(k: K) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((p) => ({ ...p, [k]: e.target.value }));

  return (
    <Section title="Your profile" icon={<UserRound className="h-4 w-4" />}>
      <p className="text-xs text-muted-foreground -mt-2">
        Used across the app and shared with the voice assistant so it can address you correctly and reach you.
      </p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Field label="Full name"><Input value={form.full_name} onChange={f("full_name")} maxLength={120} className="h-11" /></Field>
        <Field label="Preferred name"><Input value={form.preferred_name} onChange={f("preferred_name")} maxLength={80} className="h-11" /></Field>
        <Field label="Email"><Input type="email" value={form.email} onChange={f("email")} maxLength={255} className="h-11" /></Field>
        <Field label="Slack email">
          <Input type="email" value={form.slack_email} onChange={f("slack_email")} maxLength={255} className="h-11" placeholder="you@work.com" />
          <p className="mt-1 text-[11px] text-muted-foreground">
            The address on your Slack profile, so Jessica knows commands in #plan-it are yours.
          </p>
        </Field>
        <Field label="Phone"><Input type="tel" value={form.phone} onChange={f("phone")} maxLength={40} className="h-11" /></Field>
        <Field label="Birthday"><Input type="date" value={form.birthday} onChange={f("birthday")} className="h-11" /></Field>
        <Field label="Pronouns"><Input value={form.pronouns} onChange={f("pronouns")} maxLength={40} placeholder="she/her, he/him, they/them" className="h-11" /></Field>
        <Field label="Timezone"><Input value={form.timezone} onChange={f("timezone")} maxLength={80} placeholder="America/Phoenix" className="h-11" /></Field>
        <Field label="Address" className="md:col-span-2">
          <Input value={form.address} onChange={f("address")} maxLength={500} className="h-11" />
        </Field>
        <Field label="Notes" className="md:col-span-2">
          <Textarea value={form.notes} onChange={f("notes")} maxLength={2000} rows={3} placeholder="Anything the assistant should know about you." />
        </Field>
      </div>
      <div className="flex items-center gap-2 pt-2">
        <Button onClick={() => m.mutate()} disabled={isLoading || m.isPending} className="gap-2">
          <Save className="h-4 w-4" />{m.isPending ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </Section>
  );
}

function Field({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <Label className="mb-1 block text-xs uppercase tracking-wide text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function LooksSection() {
  const qc = useQueryClient();
  const fetchLooks = useServerFn(listCustomLooks);
  const fetchProfile = useServerFn(getMyProfile);
  const saveLook = useServerFn(setAssistantLook);
  const [open, setOpen] = useState(false);

  const looks = useQuery({ queryKey: ["assistant-looks"], queryFn: () => fetchLooks({}) });
  const profile = useQuery({ queryKey: ["my-profile"], queryFn: () => fetchProfile({}) });

  const custom: CustomLook[] = ((looks.data as any[]) ?? [])
    .filter((r) => r.image_url)
    .map((r) => ({
      id: r.id as string,
      name: r.name as string,
      tagline: (r.tagline as string) ?? "Custom look",
      image: r.image_url as string,
      accent: (["primary", "accent", "secondary"].includes(r.accent) ? r.accent : "primary") as CustomLook["accent"],
      custom: true,
    }));
  registerCustomLooks(custom);

  const current = (profile.data as any)?.assistant_look ?? DEFAULT_LOOK;

  const select = async (id: string) => {
    try {
      await saveLook({ data: { look: id } });
      qc.invalidateQueries({ queryKey: ["my-profile"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success(lookReadback(resolveLook(id)));
    } catch (e: any) {
      toast.error("Couldn’t save that look", { description: e?.message ?? String(e) });
    }
  };

  return (
    <Section title="Assistant Looks" icon={<Palette className="h-4 w-4" />}>
      <p className="-mt-2 text-xs text-muted-foreground">
        Pick the avatar your voice assistant wears, or upload your own.
      </p>
      <ul className="grid grid-cols-4 gap-3 sm:grid-cols-6">
        {allLooks().map((l) => (
          <li key={l.id}>
            <button
              type="button"
              onClick={() => void select(l.id)}
              aria-pressed={current === l.id}
              title={l.tagline}
              className="group flex w-full flex-col items-center gap-1"
            >
              <span className="relative">
                <AssistantAvatar look={l.id} state="idle" size={52} />
                {current === l.id && (
                  <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-primary text-primary-foreground">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                )}
              </span>
              <span className="text-[10px] text-muted-foreground group-hover:text-foreground">{l.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <Button variant="outline" className="gap-2" onClick={() => setOpen(true)}>
        <Settings2 className="h-4 w-4" />Manage &amp; upload Looks
      </Button>
      <ManageLooksDialog
        open={open}
        onOpenChange={setOpen}
        customLooks={custom}
        currentLook={current}
        onSelect={(id) => void select(id)}
      />
    </Section>
  );
}