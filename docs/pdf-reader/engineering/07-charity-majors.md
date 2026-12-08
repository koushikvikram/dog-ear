# Charity Majors: knowing what's happening in production

| | |
|---|---|
| **Perspective** | Charity Majors's writing on testing in production and observability |
| **Focus** | Wide events, "how will I know if this breaks?", service-level targets, gradual rollout |
| **Written** | 2026-12-08 |
| **Requirements** | [00-requirements.md](../00-requirements.md) |

Written in the style of her published views; the words are mine. Citations point to [M1] and [M2]. **(my reasoning)** marks my inference.

## Summary

- You can't collect every PDF or phone in advance. Ship to a few readers and watch what happens.
- Five wide events, each with many fields, saved to a Supabase table that readers can write to but not read. Never record PDF content or titles.
- Write the questions and their queries alongside the feature. Set service-level targets. Roll out from you, to two readers, to everyone.

---

## Step 1: Production is where the truth is

**Principle:**
- **You're testing systems, not code:** every deploy is a unique mix of build, environment, infrastructure and time [M1].
- **Pre-production testing only catches known failures:** production has conditions you can't reproduce, so you need to be able to explore the running system [M1].

**In Dog-Ear:** you can't collect every PDF readers will add, or every phone they'll use. Ship to a few readers behind a flag, and watch.

## Step 2: One wide event per unit of work

**Principle:** her 2024 post argues for wide, structured events, each with many fields (even hundreds), as the single source of truth. Metrics and service-level targets are worked out from the same events [M2].

| Event | Fields |
|---|---|
| `pdf.add` | size, pages, pages with text, scanned or not, offset source (labels, vote or manual), extraction time, browser, device memory, app version |
| `pdf.open` | found on the device or not, download time, parse time, time to first page, connection type, error type |
| `pdf.capture` | action (word, note or character), time from tap to card, whether the Tamil repair ran |
| `pdf.offset_changed` | old and new values, days since the PDF was added |
| `pdf.sync` | direction, size, attempts, result |

- **Never record (my reasoning):** PDF content, selected words, titles or file names. They're copyrighted and personal. Only sizes, timings and categories.
- **The most useful signal:** `pdf.offset_changed`. It means notes had been landing on the wrong pages, a correctness bug that no error log would show.

## Step 3: Where events go, with no new infrastructure (my reasoning)

```sql
create table app_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid not null default auth.uid(),
  name text not null,
  fields jsonb not null
);
alter table app_events enable row level security;
create policy "insert own" on app_events for insert to authenticated
  with check (user_id = (select auth.uid()));
-- No select policy: readers can't read events. The owner queries them in the SQL editor.
```

- **A migration that only adds a table,** applied by the owner.
- **An `emit(name, fields)` helper** that batches events and sends them when the page is hidden.
- **Record 1 in 10 page-turn timings,** to keep the volume down [M2].
- **Delete events older than 30 days,** once a month.

## Step 4: Ask "How will I know if this breaks?" before merging

**Principle:** engineers are on call for their own code, and ask how they'd know it broke before they merge [M1].

| Question | Query on `app_events` |
|---|---|
| Are opens failing? | Opens with an error, by browser and app version |
| Is it slow for some readers? | Time to first page, typical and worst-case, by device memory |
| Are notes landing on the wrong page? | Offset corrections per PDF added |
| Is OCR worth building? | Share of PDFs with no text |
| Is the device copy working? | Device hits per open |

## Step 5: Service-level targets and gradual rollout

**Principle:** roll out gradually while watching the instrumentation and what users experience, in small steps that limit the damage [M1]. After turning on a flag, wide events show precisely what changed [M2].

- **Targets:**
  - 99% of opens succeed.
  - Most cached opens take under 1 s.
  - Fewer than 10% of PDFs need their offset corrected.
- **Rollout:**
  1. You.
  2. Two trusted readers.
  3. Everyone.

  Before each step, compare that version's events with the previous version's.

## Step 6: Instrument as you build

**Principle:** observability-driven development: instrument the code, deploy it, then check its behaviour through that instrumentation. Deploying is the start of confidence, not the end [M2].

**In Dog-Ear (my reasoning):** add the `emit` calls in the same commit as each feature step. Spend five minutes a week on the saved queries.

## Takeaways

- **Five wide events,** and nothing personal in them.
- **Questions first,** then the queries that answer them.
- **Offset corrections as the correctness signal.**
- **Targets,** and a rollout from you to two readers to everyone.

## Sources

- **[M1]** Charity Majors, ["I test in prod"](https://increment.com/testing/i-test-in-production/), Increment, issue 10 (Testing), August 2019.
- **[M2]** Charity Majors, ["Is It Time To Version Observability? (Signs Point To Yes)"](https://charity.wtf/2024/08/07/is-it-time-to-version-observability-signs-point-to-yes/), charity.wtf, 7 August 2024.
