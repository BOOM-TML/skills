---
name: analyze-results
description: Use when the user wants to learn from a Boom initiative that is already running — "what did we learn?", "why are customers churning?", "summarize the conversations", "how did the email do?" — by reading the data summary, sampling transcripts, and reading email results (opens, clicks, delivery). Read-only, so any member can use it. To add, stop, or check individual participants, use manage-participants.
---

# Analyze Initiative Results

## Tools used

| Tool | Purpose | Scope |
|---|---|---|
| `initiatives_list` / `initiatives_get` | Find the initiative and its status | read |
| `initiatives_summary` | Aggregated results for an initiative (`/data/summary`) | read |
| `initiatives_participants_list` | Enumerate participants + per-person status | read |
| `initiatives_participant_messages_list` | Full transcript for one participant (flat, chronological, with direction + author) | read |
| `email_stats_campaign` | One campaign, customer journey, journey email step or transactional email: sent, delivered, opens, clicks, bounces, spam, unsubscribes, plus the people funnel (sent → delivered → opened → clicked → replied → succeeded) | read |
| `email_stats_templates` | Results per email template (7/30/90 days); with `templateId`, which campaigns sent it, opens per day and the most-clicked links | read |
| `email_stats_sends` | Every campaign and journey email step side by side, each against the organization's average (Settings › Email › Stats › Por envío) | read |
| `email_stats_deliverability` | The organization's email health: delivered, bounced, blocked and spam rates against the lines that pause sending, any active pause | read |

## When to use

- "What did we learn from X?", "why are customers churning?", "summarize the conversations", "how many said yes?".
- "How did the email do?", "how many opened or clicked?", "which template works best?", "are we bouncing a lot?": see **Email results** below.
- Everything here is read-only, so it works for any member of the organization.

## Workflow

1. **Locate the initiative** (`initiatives_list`, paginate with `next_cursor`). Confirm with the user if more than one matches.
2. **Start with the aggregate** (`initiatives_summary`): completion counts, extracted themes, flagged conversations. Present this before diving into transcripts.
3. **Sample transcripts deliberately** — don't read all of them. Pull via `initiatives_participant_messages_list`:
   - all *flagged* conversations (the initiative's `flagCondition` matched — each flag result carries the AI's reasoning, worth quoting),
   - 5–10 completed conversations across different outcomes,
   - a couple of drop-offs (where the participant went silent).
4. **Synthesize.** Lead with the answer to the initiative's `objective`. Structure: top 3–5 themes with participant counts, verbatim quotes (attributed as "a participant", never by name/phone), contradictions worth a follow-up study, and recommended actions.

## Email results

Email numbers come from the `email_stats_*` tools, not from transcripts or `message_logs_list` (that one is one message's delivery status, not a report). They return the same numbers as the app's screens.

1. **Pick the view.** One campaign or journey: `email_stats_campaign` with the initiative `id` (a step: add `nodeId` and `workflowId`). Comparing sends: `email_stats_sends`. Templates: `email_stats_templates`. Health or bounces: `email_stats_deliverability`.
2. **Read `notes` before quoting any number.** They say which of these rules applied:
   - **Under 1,000 emails, rates are `null`**: report counts ("27 people opened out of 511 delivered"), never a computed percentage presented as Boom's.
   - **Opens or clicks `null` means not measured** (the email went out without tracking, e.g. before the tracking subdomain was verified). Say "not tracked", never "nobody opened" or 0%.
   - **Opens are people, estimated**: automatic opens by mail apps (Apple Mail privacy) and security scanners are left out.
   - **Nothing before 2026-11-18 is counted**; the answer says how many earlier emails were left out.
3. **Mind the window.** `email_stats_campaign` defaults to all time for a campaign and to the last 7 days for a journey or transactional email, like the app. Pass `range` to match what the user is looking at. `email_stats_sends` counts emails by when their result arrived, so a row can differ slightly from `email_stats_campaign`.
4. **Combine with conversations** when the email led to a conversation: the funnel's replied and succeeded steps link email results to what the transcripts say.

## Boom best practices

- Quote participants verbatim: what the customer actually said carries the finding. But strip PII: no names, no `phoneNumber` values in reports.
- Distinguish *extracted* themes (Boom's pipeline) from *your* synthesis; label which is which.
- Small-n honesty: with <30 completed conversations, report counts, not percentages.
- Success metrics and attribution (which conversations count as a win, and what it's worth) are defined and read in the Boom app dashboard, not on the API or MCP. The email part of the funnel (sent → delivered → opened → clicked → replied → succeeded) is on MCP through `email_stats_campaign`. If the user wants a rate or KPI tracked over time, point them there; what you can pull here (the summary, transcripts, participant values) is the raw material those numbers are built from, enough to compute your own if they'd rather.
- Transcripts carry message content only. Delivery and read status aren't on the public message schema, so don't report per-message delivery/read state from what you read here.

## Failure modes

| Symptom | Cause | Fix |
|---|---|---|
| `initiatives_summary` empty | Initiative not launched or no completions yet | Check `initiatives_get` status; report timeline instead |
| Transcript has only outbound messages | Participant never replied | Count as non-responder, not as negative feedback |
| `email_stats_*` refused with `email_stats_unavailable` | Email stats aren't switched on for this organization | Tell the user to ask their Boom team; don't report zeros |
| Opens and clicks are `null` for a campaign | Those emails went out without open/click tracking | Report delivery only and say opens weren't tracked |
| Rates are `null` but counts are there | Fewer than 1,000 emails | Report the counts; percentages from small sends mislead |

See [`CONTEXT.md`](../../CONTEXT.md) for the domain model.
