---
name: instagram-setup
description: Use when a brand wants Boom set up on its Instagram account with safe defaults in one go, an AI agent answering DMs, a CSAT survey after each support conversation, and post comments labeled with aggressive ones hidden. Checks the account first, shows the plan, and builds three draft initiatives after one explicit yes. Triggers on "set up Instagram", "Instagram support", "answer my DMs", "moderate Instagram comments", "CSAT on Instagram", "configura Instagram".
---

# Set up Instagram

Scaffold a safe default Instagram setup for a brand: three initiatives that work together on one connected Instagram account.

| # | Initiative | Starts when | What it does |
|---|---|---|---|
| 1 | **Instagram CSAT** | Only when support hands a conversation to it (manual trigger) | One very friendly free-text DM asking for a 1 to 5 score and why, then a short AI conversation |
| 2 | **Instagram DM support** | Someone sends the account a DM | The agent answers; when the conversation closes, it hands the person to CSAT. Story replies and story mentions are ignored (no reply) |
| 3 | **Instagram comments** | Someone comments on a post | AI labels the comment (Question, Complaint, Positive, Aggressive), records an event per label, and hides aggressive comments |

For a custom comment journey (keywords, private replies, other labels), use `design-journey` instead; its Instagram comment section is in review in [BOOM-TML/skills#35](https://github.com/BOOM-TML/skills/pull/35).

You show the plan, get **one explicit yes**, and build all three as drafts. Nothing goes live until the user says yes to launching, separately. Build the journeys with [`design-journey`](../design-journey/SKILL.md) conventions; the handoff is the [`route-conversations`](../route-conversations/SKILL.md) pattern "support then CSAT".

## Tools used

| Tool | Purpose | Scope |
|---|---|---|
| `channels_instagram_status` | Prerequisites: the account is connected natively, the token works, DMs and comments are available, comment steps are enabled | read |
| `initiatives_list` | Names must be unique; spot a live journey already answering every DM on the account | read |
| `initiatives_create` | Create each initiative with `channel: "INSTAGRAM"` | write |
| `extraction_schema_set` | The typed fields pulled out of CSAT and support conversations | **admin** |
| `journeys_create_draft` | Create each journey from a full graph in one call | write |
| `journeys_set_trigger` | Inbound DM and comment triggers, including the story options | write |
| `journeys_validate` | Check each draft against the publish rules | read |
| `journeys_get_definition` | Read back a graph, or check another initiative's trigger | read |
| `journeys_classify_comment_test` | Optional: try the comment labels on real comments before launch | read |
| `initiatives_launch` | Go live. **Only after the user's explicit yes** | **admin** |

## The rules that matter

- **One yes to build, another to launch.** Building creates drafts that do nothing. Launching makes the agent answer real people and hide real comments. Never launch, publish or approve anything without an explicit yes for that step.
- **Launch with `initiatives_launch`, not `journeys_publish`.** Launch publishes the journey and moves the initiative from DRAFT to ACTIVE. `journeys_publish` alone publishes the graph but leaves the initiative stuck in DRAFT.
- **Launch CSAT first.** Support routes into it, and a route to an initiative with no live journey is refused (the person just doesn't get the survey).
- **You need a signed-in user.** The support journey ends with `ROUTE_TO_INITIATIVE`, which the MCP accepts only from a person's Boom login. With an API key, `journeys_create_draft` is refused with `signed_in_user_required` and nothing is saved. Don't retry: tell the user to run this through their own MCP login, or build the support journey without the route step and add "Route to initiative → Instagram CSAT" in the journey builder.
- **CSAT is reached only by routing.** `initiatives_participants_add` enrolls by `phoneNumber` or `email`, and an Instagram person has neither, so nobody can be added to the CSAT by hand. That's why it has a manual trigger and support hands people to it.
- **Comments get no extraction.** An extraction schema reads a conversation transcript, and a comment run has none: the comment is classified, never conversed with. So the comments initiative has no extraction schema. Its data is the `instagram_comment_labeled` events, which you can count with `cdp_events_aggregate`. Say this plainly when you show the plan; don't promise per-comment fields.
- **Instagram only allows messaging within 24 hours** of the person's last message. There are no templates on Instagram. CSAT works because it is sent right after the person was talking to support.

## Workflow

### 1. Check prerequisites

Call `channels_instagram_status`. Pick the `INSTAGRAM` row the user means (several can exist; confirm by `username`). It's ready when **all** of these hold:

| Check | Field | If not |
|---|---|---|
| Connected natively, token working | `dms.available: true` | `reason` is `NOT_NATIVE` (still on the legacy connection) or `TOKEN_EXPIRED`. Give the user the row's `hint`: reconnect in **Settings › Channels** accepting every permission |
| Comments can trigger a journey | `commentTriggers.available: true` | `NO_COMMENT_PERMISSION`: give the `hint` (reconnect and accept the comments permission, or ask Boom to enable comment features first) |
| Comment steps can be published | `commentStepsEnabled: true` | Ask Boom to enable comment features for the organization |

`data: []` means no Instagram or Messenger account is connected at all: the user connects Instagram in **Settings › Channels** first. A `PAUSED` channel still receives messages.

If DMs are ready but comments aren't, offer to build initiatives 1 and 2 now and comments later. Otherwise **stop here** with the guidance; don't build anything that can't go live.

### 2. Check for collisions

`initiatives_list`: the three names must not exist yet (a duplicate name fails). Also look at ACTIVE initiatives with `channel: "INSTAGRAM"` and read each one's `ENTRY` with `journeys_get_definition`, passing the initiative id as `journeyId` (it returns the initiative's open draft if it has one, else the live version). If one is already an `inbound` `INSTAGRAM_MESSAGE` trigger on this account **with no keyword**, it already answers every DM, and launching a second catch-all is refused. The same applies to a keyword-less `INSTAGRAM_COMMENT` trigger. Ask the user which one should own the account before going on.

### 3. Show the plan and get one yes

Show, in the user's language: the account (`@username`), the three initiatives and what each does, the CSAT message text, the four comment labels and that only Aggressive comments are hidden (hidden, never deleted), that story replies and story mentions get no reply, that comments produce events but no extracted fields, and that everything is created as a draft. Ask the brand's language and tone if you don't know them (`language` defaults to `es`). Proceed only on an explicit yes.

### 4. Build CSAT (initiative 1)

`initiatives_create`:

```json
{ "name": "Instagram CSAT", "channel": "INSTAGRAM", "isRecurring": true, "language": "es",
  "objective": "Find out how satisfied the person was with the Instagram support: a 1 to 5 score and why.",
  "context": "The person just finished a support conversation over Instagram DM. Ask briefly and warmly, thank them for any answer, and on a low score ask with empathy what we could do better. Don't reopen the support case; if they need more help, say we'll gladly help and close.",
  "guidingQuestions": [
    { "questionText": "From 1 to 5, how satisfied were you with the help?", "answerType": "SCALE", "scaleMin": 1, "scaleMax": 5 },
    { "questionText": "What did you like most, or what could we improve?", "answerType": "OPEN" },
    { "questionText": "Would you recommend us to a friend?", "answerType": "BOOLEAN" } ] }
```

`isRecurring: true` makes it an ongoing initiative (omitting it creates a campaign). An Instagram initiative can't be a `campaign` or a `transactional`.

`extraction_schema_set` with `id` and `schema.fields`:

| Field | Type | Description the model reads |
|---|---|---|
| `csat_score` | `int`, `min: 1`, `max: 5` | The 1 to 5 score the person gave. Empty if they gave no number. |
| `liked` | `string` | What they said they liked, summarized. Empty if not said. |
| `to_improve` | `string` | What they said we could improve. Empty if not said. |
| `would_recommend` | `bool` | True if they'd recommend us, false if not. Empty if it didn't come up. |

Each field also needs a `label`. Then `journeys_create_draft` with `initiativeId` and the whole `definition`:

```
ENTRY (manual) ─SENT→ SEND_INSTAGRAM (the ask) ─SENT→ WAIT_FOR_REPLY (23h) ─REPLIED→ MANAGE_CONVERSATION ─CLOSED→ EXIT
                          └─WINDOW_CLOSED→ EXIT          └─TIMEOUT→ EXIT                 └─STALE──→ EXIT
```

- `ENTRY`: `inputs: { "triggerType": "manual" }`. Its only output handle is **`SENT`**, not `SUCCESS`.
- `SEND_INSTAGRAM`: `inputs: { "channelId": "<the channel id from step 1>", "body": "..." }`, at most 1000 characters. Make it super friendly and short, for example: *"¡Gracias por escribirnos! 💛 ¿Nos ayudas con algo rapidísimo? Del 1 al 5, ¿qué tan contento quedaste con la atención de hoy? Y si te animas, cuéntanos por qué 🙌"*. Wire both `SENT` and `WINDOW_CLOSED`; with no template on Instagram, a closed window can only end the run.
- `MANAGE_CONVERSATION`: `inputs: { "mode": "AGENT", "goal": "Get the 1 to 5 score and the reason; thank them and close in a few messages." }`. Wire `CLOSED` and `STALE`.
- Every node needs a `name`. Several edges may point at the same `EXIT`.

`journeys_validate` returns one **expected** warning, `SEND_INSTAGRAM_WINDOW_UNREACHABLE`: nothing in this journey waits for the person to write first. It's advisory, and here it doesn't apply, because the only way in is the support handoff, seconds after the person wrote. Tell the user so instead of "fixing" it. The journey must open with a send like this one: after a handoff, waiting first would sit idle until the timeout (see `route-conversations`).

### 5. Build DM support (initiative 2)

`initiatives_create` with `"name": "Instagram DM support"`, `channel: "INSTAGRAM"`, `isRecurring: true`, an `objective` (resolve the question or problem, or hand to a person when it can't be resolved) and a `context` (brief, warm, in the brand's voice; only knowledge-base facts; escalate refunds, payment data and serious complaints instead of inventing). The agent's knowledge comes from the brand's knowledge base, see `build-knowledge-base`.

`extraction_schema_set`:

| Field | Type |
|---|---|
| `reason` | `enum`, `values: ["order_status", "returns", "product_question", "sizing", "shipping", "complaint", "other"]` |
| `resolved` | `bool` |
| `product` | `string` |
| `needs_follow_up` | `bool` |

`journeys_create_draft`:

```
ENTRY ─SENT→ MANAGE_CONVERSATION (AGENT) ─CLOSED→ ROUTE_TO_INITIATIVE (Instagram CSAT)
                                          └─STALE──→ EXIT
```

`ROUTE_TO_INITIATIVE` takes `inputs: { "initiativeId": "<the CSAT id>" }` and has **no outgoing edges**. It counts as the end point. Then set the trigger with `journeys_set_trigger`:

```json
{ "journeyId": "<support journey id>", "triggerType": "inbound", "inboundAction": "INSTAGRAM_MESSAGE",
  "inboundChannelIds": ["<channel id>"], "inboundStoryReplies": "ignore", "inboundStoryMentions": "ignore" }
```

- No `inboundKeyword` makes it the catch-all: every DM to the account enrolls here. That's the point of a support inbox, and why step 2 checks for another catch-all.
- `inboundStoryReplies: "ignore"`: replies to the brand's own stories get no AI reply, even mid-conversation. Default is `handle`. Story replies are often high-intent, so mention that the user can switch this to `handle` later.
- `inboundStoryMentions: "ignore"`: stories that tag the brand get no reply.
- An inbound journey must not open with a send; `MANAGE_CONVERSATION` first is right.

`journeys_validate` should return no issues.

### 6. Build comments (initiative 3)

`initiatives_create` with `"name": "Instagram comments"`, `channel: "INSTAGRAM"`, `isRecurring: true`, an `objective` (label each post comment and hide aggressive ones) and a one-line `context`. No extraction schema (see the rules above).

`journeys_create_draft`:

```
ENTRY ─SENT→ CLASSIFY_COMMENT
               ├─label:<question>───→ DISPATCH_EVENT(label=question) ─SENT→ EXIT
               ├─label:<complaint>──→ DISPATCH_EVENT(label=complaint) ─SENT→ EXIT
               ├─label:<positive>───→ DISPATCH_EVENT(label=positive) ─SENT→ EXIT
               ├─label:<aggressive>─→ MODERATE_COMMENT (HIDE)
               │                        ├─SUCCESS──────────→ DISPATCH_EVENT(label=aggressive, hidden=true) ─SENT→ EXIT
               │                        ├─FAILED / SKIPPED─→ DISPATCH_EVENT(label=aggressive, hidden=false) ─SENT→ EXIT
               └─UNSURE─────────────→ DISPATCH_EVENT(label=unsure) ─SENT→ EXIT
```

- `CLASSIFY_COMMENT` `inputs`: `minConfidence: 0.7` and `labels`, each `{ id, name, description }`. Generate a fresh cuid for every label `id`. Its output handles are **`label:<id>`** for each label plus **`UNSURE`** (below the confidence, no label fits, the AI is unavailable, or the org's hourly cap is reached). Unwired, they end the run quietly. Descriptions the AI reads:
  - **Question**: asks something (price, stock, sizes, shipping, how to buy, where to find a product).
  - **Complaint**: reports a problem with an order, product, delivery or service, without insults.
  - **Positive**: praise, thanks, love for the product or brand, approving emojis, tagging friends.
  - **Aggressive**: insults, harassment, slurs, threats or hateful language toward the brand or anyone.
- `MODERATE_COMMENT` `inputs: { "action": "HIDE" }`. HIDE is reversible: everyone but the commenter stops seeing it. Never default to `DELETE`, which is permanent (and needs a signed-in user). It emits `SUCCESS` (also when already hidden), `SKIPPED` and `FAILED`. Wire it **directly** from the Aggressive label handle: with a keyword-less trigger, publish refuses a moderation step reachable from `UNSURE` or around the classifier (`MODERATE_COMMENT_CATCH_ALL`), because it would hide every comment.
- `DISPATCH_EVENT` `inputs: { "eventName": "instagram_comment_labeled", "properties": { "label": "question" } }`. One event name with a `label` property is easy to count per label. It emits `SENT`, which must be wired. This is the analytics for comments until Boom extracts data from them. Never put the comment text in a property.

Set the trigger: `journeys_set_trigger` with `triggerType: "inbound"`, `inboundAction: "INSTAGRAM_COMMENT"`, `inboundChannelIds: ["<channel id>"]` and no keyword. A comment trigger enrolls the commenter without opening a conversation, and nothing in this journey replies to them.

`journeys_validate` should return no issues. Optionally show the user how the labels behave with `journeys_classify_comment_test` on a few real comments (at most 50 a call).

### 7. Report, then launch on a second yes

Tell the user what was created (three names, all DRAFT), the validation result of each journey, and the CSAT warning explained. Ask whether to launch. On an explicit yes, call `initiatives_launch` with each `id`, in this order:

1. **Instagram CSAT** (the route target must be live first)
2. **Instagram DM support**
3. **Instagram comments**

Each comes back `status: "ACTIVE"`. Nothing is sent at launch: support waits for DMs, comments wait for comments, CSAT waits for handoffs.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `signed_in_user_required` on the support journey | The caller is an API key | Use the user's own MCP login, or add the route step in the journey builder |
| `initiatives_launch` on support or comments fails with a bare `Internal error` | Most often another live journey already has a keyword-less trigger of the same kind on this account (the server rejects it as a channel conflict, but launch doesn't pass the message through yet) | Find it as in step 2. Stop that initiative, or give one of the two a keyword |
| `journeys_set_trigger` names other channel ids | The channel you passed isn't eligible (legacy connection, deleted, or no comment permission for a comment trigger) | Re-run step 1 and use a ready channel |
| CSAT never arrives after support | The person wrote more than 24 hours before the conversation closed (`WINDOW_CLOSED`), or the route was refused (a teammate owns the conversation, the person already has a CSAT run) | Read `initiatives_participant_steps_list` for the person in support; see `route-conversations` |
| No comment is ever hidden | `MODERATE_COMMENT` took `SKIPPED` or `FAILED` (feature off, hourly cap, missing permission) | The `hidden: "false"` events count them; re-check step 1 |
| Initiative stays DRAFT after `journeys_publish` | Publishing doesn't launch | Use `initiatives_launch` |

See [`design-journey`](../design-journey/SKILL.md) for node kinds and validation, [`route-conversations`](../route-conversations/SKILL.md) for the handoff, [`launch-initiative`](../launch-initiative/SKILL.md) for objective and context writing, and [`analyze-results`](../analyze-results/SKILL.md) to read the CSAT and support data once it runs.
