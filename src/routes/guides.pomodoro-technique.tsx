import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Clock3, Coffee, Target } from "lucide-react";
import { MarketingLayout } from "@/components/marketing/marketing-layout";
import { Button } from "@/components/ui/button";
import { pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import focusImage from "@/assets/pomodoro-focus.jpg";

const title = "Pomodoro Technique: a calm guide to focused work — plan.It";
const description = "Learn the Pomodoro Technique: 25-minute focus sessions, short breaks, and a practical way to plan your next task without turning your day into a race.";
const source = "https://www.pomodorotechnique.com/what-is-the-pomodoro-technique/";

export const Route = createFileRoute("/guides/pomodoro-technique")({
  head: () => ({
    ...pageMeta({ title, description, path: "/guides/pomodoro-technique", ogType: "article", image: null }),
    scripts: [{
      type: "application/ld+json",
      children: JSON.stringify({
        "@context": "https://schema.org", "@type": "Article",
        headline: "The Pomodoro Technique", description,
        mainEntityOfPage: `${SITE_URL}/guides/pomodoro-technique`,
        author: { "@type": "Organization", name: "3BI", url: "https://3bi.io" },
        publisher: { "@type": "Organization", name: "plan.It by 3BI", url: SITE_URL },
        citation: source,
      }),
    }],
  }),
  component: PomodoroGuide,
});

function PomodoroGuide() {
  return (
    <MarketingLayout>
      <article>
        <header className="mx-auto max-w-4xl px-4 pb-8 pt-12 sm:px-6 sm:pt-16">
          <nav aria-label="Breadcrumb" className="mb-8 text-sm text-muted-foreground">
            <Link to="/" className="hover:text-foreground">plan.It</Link><span className="mx-3">/</span>Focus guide
          </nav>
          <p className="eyebrow text-primary">One task. A little space.</p>
          <h1 className="mt-4 text-4xl font-semibold sm:text-5xl">The Pomodoro Technique</h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">A calm way to begin, stay with one thing, and take a real break. Not another productivity score to chase.</p>
          <p className="mt-5 flex items-center gap-2 text-sm text-muted-foreground"><Clock3 className="size-4" aria-hidden="true" />5-minute read · By the plan.It team</p>
        </header>
        <figure className="mx-auto max-w-4xl px-4 sm:px-6">
          <img src={focusImage} alt="A teal timer, notebook, pencil, and water on a quiet desk." width={1440} height={816} loading="eager" className="aspect-video w-full rounded-lg object-cover" />
          <figcaption className="mt-3 text-sm text-muted-foreground">A timer and one clear task are enough to start.</figcaption>
        </figure>
        <div className="mx-auto max-w-4xl space-y-12 px-4 py-12 sm:px-6 sm:py-16">
          <section aria-labelledby="what-is-pomodoro">
            <h2 id="what-is-pomodoro" className="text-2xl font-semibold">What is the Pomodoro Technique?</h2>
            <p className="mt-4 leading-relaxed text-muted-foreground">The Pomodoro Technique is a time-management method developed by Francesco Cirillo. Its familiar starting rhythm is 25 minutes on one task, followed by a short break. After four focus sessions, take a longer break. A focus session is called a “Pomodoro,” Italian for tomato, after the kitchen timer associated with the method.</p>
            <p className="mt-4 leading-relaxed text-muted-foreground">The point is to make work easier to approach and interruptions easier to notice. Finishing a timer is not the same as finishing a task, and neither is a measure of your worth.</p>
          </section>
          <section aria-labelledby="rhythm">
            <h2 id="rhythm" className="text-2xl font-semibold">The basic rhythm</h2>
            <div className="mt-6 grid gap-6 border-y border-border py-6 sm:grid-cols-3">
              <Rhythm icon={Target} value="25 minutes" label="One task, focused attention" />
              <Rhythm icon={Coffee} value="Short break" label="Often about 5 minutes" />
              <Rhythm icon={Clock3} value="After 4 sessions" label="A longer break, often 15–30 minutes" />
            </div>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">Use these as a starting point, not a universal prescription. The full method also includes planning, observing interruptions, and reviewing how the work went.</p>
          </section>
          <section aria-labelledby="start">
            <h2 id="start" className="text-2xl font-semibold">How to start your first session</h2>
            <ol className="mt-5 list-decimal space-y-5 pl-6 leading-relaxed text-muted-foreground">
              <li><strong className="text-foreground">Pick one small, clear action.</strong> “Draft the opening paragraph” is easier to begin than “finish the website.”</li>
              <li><strong className="text-foreground">Set a timer for 25 minutes.</strong> A kitchen timer or your phone works. Put unrelated tabs and notifications aside where practical.</li>
              <li><strong className="text-foreground">Stay with the chosen task.</strong> If another thought appears, note it for later rather than switching immediately.</li>
              <li><strong className="text-foreground">Stop for a short break.</strong> Stand up, get water, or look away from the screen. Try not to turn the break into another inbox session.</li>
              <li><strong className="text-foreground">Review and repeat.</strong> Note what moved forward. After four sessions, take a longer break before deciding what comes next.</li>
            </ol>
          </section>
          <section aria-labelledby="interruptions">
            <h2 id="interruptions" className="text-2xl font-semibold">What if you get interrupted?</h2>
            <p className="mt-4 leading-relaxed text-muted-foreground">Separate things that can wait from things that cannot. Write down an internal distraction, like remembering a bill, and return to your task. For an external interruption, ask whether you can respond after the session. If it is urgent, handle it and start a fresh session when you can.</p>
            <p className="mt-4 leading-relaxed text-muted-foreground">If your work involves frequent calls, care responsibilities, or rapid responses, the standard rhythm may not fit. Try it during a quieter part of the day or use a shorter focus block as an adaptation. It is fine to choose another approach.</p>
          </section>
          <section aria-labelledby="planit">
            <h2 id="planit" className="text-2xl font-semibold">Use plan.It to decide what gets your attention</h2>
            <p className="mt-4 leading-relaxed text-muted-foreground">Keep the timer separate and use plan.It for the work around it: capture tasks in your to-do list, choose a priority, and check your calendar before committing to a focus block. Break a large job into specific next actions so each session has a clear starting point.</p>
            <p className="mt-4 leading-relaxed text-muted-foreground">For example, add “Gather receipts for this month's expenses” rather than “Do admin.” After the session, record what is done and leave the next action ready. Your day stays in one place without becoming a race against the clock.</p>
            <Link to="/features" className="mt-5 inline-flex items-center gap-2 text-sm text-primary hover:underline">Explore plan.It features <ArrowRight className="size-4" aria-hidden="true" /></Link>
          </section>
          <section aria-labelledby="questions">
            <h2 id="questions" className="text-2xl font-semibold">Common questions</h2>
            <div className="mt-5 divide-y divide-border">
              <Question title="Do I need a special app?">No. A basic timer is enough. Use a notebook or your existing task list to keep track of your next action.</Question>
              <Question title="What if I finish the task early?">Use the remaining time to review the work or check for omissions before taking your break. Keep the session intentional rather than opening an unrelated task.</Question>
              <Question title="Does the Pomodoro Technique work for everyone?">No method suits every person or kind of work. Try a few sessions and notice whether the structure helps you begin and return to the task. Adjust or stop if it adds pressure.</Question>
              <Question title="Does plan.It include a Pomodoro timer?">This guide describes using an external timer alongside plan.It's tasks, priorities, and calendar; it does not introduce a built-in timer.</Question>
            </div>
          </section>
          <section className="border-t border-border pt-8" aria-labelledby="sources">
            <h2 id="sources" className="text-lg font-semibold">Read more about the method</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">For the original method and its broader approach to planning and interruptions, see <a href={source} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">Francesco Cirillo's official Pomodoro Technique overview</a>. This guide is an independent introduction, not an official course or a promise of productivity results.</p>
          </section>
          <section className="border-t border-border pt-8">
            <h2 className="text-2xl font-semibold">Make room for one next step.</h2>
            <p className="mt-3 text-muted-foreground">Put your tasks, priorities, and calendar together in plan.It.</p>
            <Button asChild className="mt-5"><Link to="/auth">Try plan.It <ArrowRight className="size-4" aria-hidden="true" /></Link></Button>
          </section>
        </div>
      </article>
    </MarketingLayout>
  );
}

function Rhythm({ icon: Icon, value, label }: { icon: typeof Clock3; value: string; label: string }) {
  return <div><Icon className="mb-3 size-5 text-primary" aria-hidden="true" /><p className="text-xl font-semibold">{value}</p><p className="mt-2 text-sm text-muted-foreground">{label}</p></div>;
}

function Question({ title, children }: { title: string; children: React.ReactNode }) {
  return <details className="group py-5"><summary className="cursor-pointer text-base font-medium">{title}</summary><p className="mt-3 leading-relaxed text-muted-foreground">{children}</p></details>;
}