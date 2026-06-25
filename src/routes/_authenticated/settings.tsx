import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { useSettings, DEFAULT_SETTINGS, type Settings } from "@/lib/settings";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Bell, BellOff, MoonStar, RotateCcw, TestTube, UserRound, Save } from "lucide-react";
import { toast } from "sonner";
import { useReminders } from "@/hooks/use-reminders";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getMyProfile, updateMyProfile } from "@/lib/profile.functions";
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