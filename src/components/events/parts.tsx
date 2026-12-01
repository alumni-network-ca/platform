import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { When } from "@/components/posts/PostTimeline";

// The pieces the events pages share (design 3.5, 3.9, 3.10; docs/design/reunions.md). Strings arrive translated;
// these parts decide nothing.

/** The teal "Event" or "Reunion · Class of 2014" tag. */
export function EventTag({ label, className }: { label: string; className?: string }) {
  return (
    <span
      className={cn(
        "rounded-md bg-event-soft px-2.5 py-0.5 text-xs font-bold text-event",
        className,
      )}
    >
      {label}
    </span>
  );
}

/** "JUN / 12", a small calendar leaf. Decorative: the full date is always written next to it. */
export function DateBlock({
  month,
  day,
  className,
}: {
  month: string;
  day: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-15 w-13.5 flex-none flex-col overflow-hidden rounded-[10px] border border-event/30 bg-card text-center",
        className,
      )}
    >
      <span className="bg-event py-0.5 text-[11px] font-bold tracking-[0.06em] text-white">
        {month}
      </span>
      <span className="flex flex-1 items-center justify-center text-2xl font-extrabold">{day}</span>
    </span>
  );
}

const ANSWER_CHIP = {
  going: "bg-success-soft text-success",
  maybe: "bg-warning-soft text-warning",
  declined: "bg-muted text-subtle-foreground",
} as const;

/** The viewer's own answer, as a chip. */
export function AnswerChip({ answer, label }: { answer: keyof typeof ANSWER_CHIP; label: string }) {
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-xs font-bold", ANSWER_CHIP[answer])}>
      {label}
    </span>
  );
}

/** An upcoming event in the "Coming up" strip of 3.5: the whole card links to the event. */
export function ComingUpCard({
  href,
  title,
  tag,
  month,
  day,
  when,
  place,
  going,
  mine,
}: {
  href: string;
  title: string;
  tag: string;
  month: string;
  day: string;
  when: string;
  place: string;
  going: string;
  mine: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex gap-3.5 rounded-lg border bg-card p-4 text-foreground outline-none hover:border-input focus-visible:ring-[3px] focus-visible:ring-ring/45"
    >
      <DateBlock month={month} day={day} />
      <span className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <EventTag label={tag} />
          {mine}
        </span>
        <span className="text-md leading-snug font-extrabold">{title}</span>
        <span className="text-sm text-subtle-foreground">
          {when} · {place}
        </span>
        <span className="text-sm text-muted-foreground">{going}</span>
      </span>
    </Link>
  );
}

/** An event on the 3.5 timeline, on the day it was published, with a teal dot. */
export function EventEntry({
  href,
  heading,
  tag,
  meta,
  excerpt,
  going,
  answerLabel,
  when,
  cancelled,
}: {
  href: string;
  heading: string;
  tag: string;
  meta: string;
  excerpt: string | null;
  going: string;
  answerLabel: string;
  when: When;
  cancelled: boolean;
}) {
  return (
    <li className="relative pl-5 max-[560px]:pl-3.5">
      <span
        aria-hidden="true"
        className="absolute top-6 -left-[7px] size-3 rounded-full border-2 border-background bg-event"
      />
      <article className="grid grid-cols-[44px_minmax(0,1fr)] items-start gap-x-4 rounded-lg px-3 py-4 hover:bg-card max-[560px]:grid-cols-[36px_minmax(0,1fr)] max-[560px]:gap-x-3 max-[560px]:px-2">
        <time dateTime={when.iso} className="flex flex-col items-center pt-0.5 leading-none">
          <span aria-hidden="true" className="text-2xl font-extrabold tabular-nums">
            {when.day}
          </span>
          <span aria-hidden="true" className="mt-1 text-xs text-muted-foreground">
            {when.weekday}
          </span>
          <span className="sr-only">{when.full}</span>
        </time>
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <EventTag label={tag} />
            <span className="text-sm text-muted-foreground">{meta}</span>
          </div>
          <h3 className={cn("text-lg leading-snug font-extrabold", cancelled && "line-through")}>
            <Link href={href} className="outline-none hover:underline focus-visible:underline">
              {heading}
            </Link>
          </h3>
          {excerpt && (
            <p className="line-clamp-2 text-base leading-normal text-subtle-foreground">
              {excerpt}
            </p>
          )}
          {!cancelled && (
            <p className="flex flex-wrap items-center gap-3 text-base">
              <span className="font-bold">{going}</span>
              <Link href={href} className="font-bold text-primary hover:underline">
                {answerLabel} →
              </Link>
            </p>
          )}
        </div>
      </article>
    </li>
  );
}

/** The class helper card (EVT-07): no reunion is planned for the viewer's class yet. */
export function ClassHelper({
  year,
  yearLabel,
  title,
  body,
  action,
  href,
}: {
  year: number;
  yearLabel: string;
  title: string;
  body: string;
  action: string;
  href: string;
}) {
  return (
    <section
      aria-label={title}
      className="flex flex-wrap items-center gap-4.5 rounded-lg border border-event/25 bg-event-soft px-5 py-4.5"
    >
      <span
        aria-hidden="true"
        className="flex size-13 flex-col items-center justify-center rounded-lg bg-event leading-none text-white"
      >
        <span className="text-[10px] font-bold tracking-[0.06em] uppercase">{yearLabel}</span>
        <span className="mt-0.5 text-md font-extrabold">{year}</span>
      </span>
      <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-1">
        <strong className="text-md font-extrabold text-event">{title}</strong>
        <span className="text-base text-event/85">{body}</span>
      </div>
      <Link
        href={href}
        className="inline-flex h-10 items-center rounded-md bg-event px-4 text-base font-bold text-white outline-none hover:bg-event/90 focus-visible:ring-[3px] focus-visible:ring-ring/45"
      >
        {action}
      </Link>
    </section>
  );
}
