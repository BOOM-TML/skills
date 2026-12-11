---
name: design-journey
description: Use when the user wants to build, design, review, debug, or understand a Boom journey — the workflow graph behind an initiative that controls what is sent, how long to wait, when the AI converses, follow-up rounds, branching by customer attributes, calling an external endpoint, or scheduling. Triggers on "build a journey", "follow-up rounds", "workflow", "why didn't the second message send", "branch by plan/attribute", "call our API from the journey", "label or hide Instagram comments".
---

# Design a Journey

A journey is the versioned workflow graph that runs each participant through an initiative: nodes emit **signals**, edges route on them. You can author a journey end-to-end through the MCP — create a draft, add and connect nodes, set the trigger, validate, and publish — or review and debug an existing one. Journeys can also be edited in Boom's visual builder; the MCP and the builder operate on the same graph, so you can hand off in either direction.

Your job with this skill: *build or debug the graph precisely*, then either publish it or give the user an exact node-by-node spec they can finish in the builder.

## Tools used

| Tool | Purpose | Scope |
|---|---|---|
| `journeys_list` / `journeys_get` / `journeys_get_definition` | Read a journey's versions and its full node + edge definition | read |
| `journeys_authoring_catalog` | The machine-readable node-kind catalog (kinds, inputs, output signals) — read this before building | read |
| `journeys_condition_catalog` / `journeys_event_catalog` | Valid DECISION predicate terms and dispatchable/reserved event names | read |
| `journeys_message_channels` / `journeys_message_templates` | Sending channel ids and approved template ids for SEND_MESSAGE | read |
| `journeys_email_templates` | What a SEND_EMAIL node needs: the PUBLISHED email templates, the org's email readiness, and the From / Reply-To senders (email has no `channelId`) | read |
| `journeys_message_variables` | The exact variable paths a SEND_MESSAGE template binding can reference for a journey (`customer.*`, `person.<key>`, and run-produced values) — read this before binding placeholders | read |
| `journeys_create_draft` / `journeys_create_draft_from_published` | Start a new editable draft (blank or copied from the live version) | write |
| `journeys_add_node` / `journeys_update_node` / `journeys_delete_node` | Add, edit, or remove a node | write |
| `journeys_connect_nodes` / `journeys_disconnect_nodes` | Wire (or unwire) an edge on a specific signal handle | write |
| `journeys_set_trigger` | Set how people enter (manual / segment / cdp_event / inbound, including comments on Instagram posts); segment triggers can't be wired from here, see step 4 below | write |
| `journeys_update_draft` | Replace the whole draft definition at once | write |
| `journeys_validate` | Check a draft against the publish rules without going live | read |
| `journeys_publish` | Publish the draft — **this goes live to real customers**; confirm first | write |
| `drafts_list` / `drafts_get` / `drafts_count` / `drafts_decide` | Review sends held for approval (`delivery: "draft"`), size a bulk decide, and approve or reject them. **Approving sends real messages**; see "Hold sends for approval" | read / write |
| `initiatives_get` | The initiative the journey belongs to | read |

Tool names follow `domain_action`; if a call fails with `tool_not_found`, list available tools and match by that pattern.

## Node kinds and the signals they emit

| Kind | Group | Purpose | Key inputs | Emits |
|---|---|---|---|---|
| `ENTRY` | trigger | How people enroll | `triggerType: manual \| segment \| cdp_event \| inbound`; `segmentId` / `eventName`; for inbound `inboundAction` (e.g. `INSTAGRAM_COMMENT`), `inboundChannelIds`, optional `inboundKeyword` + `inboundMatchMode`; optional frequency cap `maxEnrollments` + `enrollmentWindow` | `SENT` |
| `SEND_MESSAGE` | action | Send a WhatsApp template | `templateId` **and** `channelId` (both required to publish), `templateBindings` (see "Bind your variables"), optional `delivery: immediate \| draft` (see "Hold sends for approval") | `SENT`; `SKIPPED` (optional: Smart Sending's cap refused the send); `REJECTED` (only with `delivery: "draft"`, optional) |
| `SEND_EMAIL` | action | Send a PUBLISHED email template (outbound only) | `templateId` (required to publish), optional `bindings`, `fromSenderIdOverride` / `replyToSenderIdOverride`, optional `delivery: immediate \| draft` | `SENT`; `SKIPPED` (optional: Smart Sending's cap); `REJECTED` (only with `delivery: "draft"`, optional) |
| `WAIT_FOR_REPLY` | action | Passive wait for the first reply (no AI) | `maxTimeout` | `REPLIED`, `TIMEOUT` |
| `MANAGE_CONVERSATION` | action | The AI-led conversation | `mode: AGENT \| ESCALATE`, optional `goal` (instructions for this step only; AGENT-mode only, see "Step goals"), optional `inactivityTimeout` (any value up to `24h`, under `30m` allowed but flagged; AGENT-mode only, and gated by the `journey-inactivity-timeout` flag — without it the node falls back to a single 7-day wait), optional `assigneeUserId` (ESCALATE: the teammate who gets the conversation) and `escalateToUserId` (AGENT: the teammate who gets it when the agent escalates); see "Who gets a handed-off conversation" | `CLOSED`, `STALE` — a configured `inactivityTimeout` *closes* the conversation, so it routes `CLOSED`; there is no separate inactivity handle |
| `CONVERSATION_BLOCK` | action | **Legacy** combined wait + AI conversation | `mode`, `maxTimeout`, `goal` | `CLOSED`, `TIMEOUT`, `STALE` |
| `DELAY` | logic | Wait | `mode: duration` (`2d`) \| `until_date` (ISO instant) \| `until_weekday` (weekdays + time window + IANA timezone) | `SENT` |
| `DECISION` | logic | Two-way branch | `logic: AND \| OR` + conditions: person attribute predicate, event occurred, custom-object match, or a runtime value | `YES`, `NO` |
| `CASE` | logic | Multi-way switch on one person attribute (≤10 branches) | `selectionPath` + `branches[]`; a wired **default** is mandatory | `case:<branchId>` + `case:default` |
| `HTTP_REQUEST` | action | Call an external endpoint (your API / a webhook) | `method`, `url` (supports `{{variable}}`), `headers`, `body`, `credentialId`, `timeoutMs` (≤30s), `maxAttempts` (≤5) | `SUCCESS`, `FAILED` |
| `DISPATCH_EVENT` | action | Record a CDP event for the person | `eventName`, static or bound `properties` | `SENT` |
| `LOAD_OBJECT` | action | **Look up record**: load one custom object (a merchant's brand, an order) and save it under a name later steps read | `objectType`, `saveAs` (e.g. `brand`), `lookup` (`{ by: "key", keyPath }` or `{ by: "relationship", path }`), `attributes` (1–30), optional `orderBy`. See "Look up a record" | `SENT` (one way out; found / not found is recorded on the step) |
| `ROUTE_TO_INITIATIVE` | terminal | End the run here and hand the live conversation to another initiative's agent | `initiativeId` (another initiative in the org, not archived, not this one, not a Transactional), optional `context`. Needs a signed-in user over MCP. See [`route-conversations`](../route-conversations/SKILL.md) | — |
| `SEND_INSTAGRAM` | action | Free-text Instagram message from a native account (`channelId` from `journeys_message_channels`, `sendNodeKind: SEND_INSTAGRAM`) | `body`, `channelId`, `bindings` for every `{{placeholder}}` | `SENT`, `WINDOW_CLOSED` (both required). In a run an `INSTAGRAM_COMMENT` trigger started, the first send goes out as a **private reply** to that comment (one per comment, within 7 days) |
| `CLASSIFY_COMMENT` | logic | **Classify comment**: AI picks the label the run's trigger comment fits. See "Instagram comments" | `labels[]` (`id`, `name`, `description`; 1 to 8), optional `minConfidence` (0.5 to 0.95, default 0.7) | `label:<id>` per label, plus `UNSURE`. All optional: unwired ends the run |
| `MODERATE_COMMENT` | action | **Hide or delete comment**: the run's own Instagram comment, nothing else | `action: HIDE \| DELETE` (an API key can only author `HIDE`) | `SUCCESS`, `FAILED`; `SKIPPED` (optional: already gone, or the 200/hour org cap) |
| `PLACE_CALL` | action | Call the person. With `transport: "PSTN"` the voice agent calls their phone from the org's AI phone numbers, within the initiative's calling hours (early access). See [`phone-calls`](../phone-calls/SKILL.md) | PSTN: no `channelId` or permission; optional `voiceNumberId`, `greeting` (≤300 chars, never the AI/recording notice), `maxWait` (default `2h`, ≤`24h`) | `ANSWERED`, `MISSED`, `FAILED`, `NOT_ALLOWED`, `TIMEOUT` (all five required). Outcome readable as `engagement.nodeOutputs.<id>.status` / `durationSeconds` / `transcriptSummary` / `extractedData` |
| `EXIT` | terminal | End the journey | optional `outcome` label | — |

For new journeys, prefer **`WAIT_FOR_REPLY` + `MANAGE_CONVERSATION`** over the legacy `CONVERSATION_BLOCK` — the split gives you separate handles for "never replied" (`TIMEOUT`) vs "replied then the AI closed the conversation" (`CLOSED`), which most follow-up logic needs.

**`SEND_EMAIL` has no reply of its own**, so its successor may not be `WAIT_FOR_REPLY`, `MANAGE_CONVERSATION` or `CONVERSATION_BLOCK` (`SEND_EMAIL_INVALID_SUCCESSOR`). Follow it with a `DELAY`, an `EXIT`, or another send/logic node. Publish refuses it unless its template is PUBLISHED and a From address resolves: `readiness.verified` and `readiness.hasSender` in `journeys_email_templates`, or a `fromSenderIdOverride` that is `usableAsFrom`. Templates are authored with `email_templates_create` / `email_templates_update`, not the WhatsApp `templates_*` tools; see [`email-templates`](../email-templates/SKILL.md).

Routing rule: an edge fires when its `sourceHandle` equals the signal the node emitted. **Every required signal must have exactly one outgoing edge**, which is the #1 publish error. Two handles are optional: `SKIPPED` and `REJECTED` on a send node. Left unwired, the run ends quietly there.

## Step goals

A `MANAGE_CONVERSATION` in `mode: AGENT` can carry a `goal`: instructions the agent follows **during this step only**, on top of the initiative's objective. The initiative objective says what the whole conversation is for; the step goal says what to do first at this point in the journey.

- **Write it as one concrete instruction.** Good: `"Confirma la dirección de entrega antes de responder cualquier otra cosa."` Bad: restating the objective, or a paragraph of tone rules (those belong on the initiative).
- **It narrows the objective, it never adds a second one.** If the step needs a different job, that is a second initiative (see "One objective per initiative").
- **Set it** with `journeys_add_node` (in the node's `inputs`) or `journeys_update_node` with `inputs: { "goal": "..." }`, which merges into the existing config. **Read it back** with `journeys_get_definition`. Clear it by sending an empty string.
- **ESCALATE ignores it**: a human handoff has no agent to instruct. The stored value is kept, so switching back to AGENT restores it.
- **It reaches new runs only.** Runs are pinned to the version they enrolled on, so editing a goal means `journeys_create_draft_from_published`, edit, publish, and only people who enroll after that get the new instructions.
- Different steps can carry different goals: a first `MANAGE_CONVERSATION` that collects an address and a later one, after a `DELAY`, that confirms delivery.

## Who gets a handed-off conversation

A conversation reaches a person two ways: the journey hands it over (`mode: ESCALATE`), or the agent decides to escalate during an AGENT step. Either way it lands **unassigned for the whole team** unless the step names a teammate:

- **`mode: ESCALATE` + `assigneeUserId`**: the conversation is assigned to that teammate as soon as the step runs. No agent answers.
- **`mode: AGENT` + `escalateToUserId`**: the agent keeps answering; if it escalates, the conversation is assigned to that teammate instead of the team. The agent's goodbye message still goes out.
- The named teammate gets a notification; the rest of the team is not paged. Leave the field out to keep the team-wide default.
- **Publish refuses** anyone who is not a current member of the organization (`ESCALATE_ASSIGNEE_NOT_MEMBER`) or whose role can't reply in the inbox (`ESCALATE_ASSIGNEE_NO_INBOX_ACCESS`). Someone who leaves later just means it falls back to unassigned.
- **Use user ids, not names or emails.** There is no tool that lists teammates yet: take an `owner.id` from `initiatives_list`, or ask the user. Don't guess.
- They are separate fields on purpose: a stale `assigneeUserId` left on a step switched back to AGENT is ignored, and does not route the agent's escalations.
- **Campaigns** set the same thing through `replies` on `initiatives_campaign_configure` (and `initiatives_create`'s `campaign`): `{ "owner": "agent", "escalateToUserId": "..." }` or `{ "owner": "person", "userId": "..." }`. Use that, not `journeys_update_node`, on a form-built campaign.

## Authoring workflow (MCP)

1. **Learn the graph.** Call `journeys_authoring_catalog` for the node kinds and their inputs; `journeys_message_channels` / `journeys_message_templates` for the ids a SEND_MESSAGE needs; `journeys_email_templates` for a SEND_EMAIL's; `journeys_message_variables` for the paths a template binding can reference; `journeys_condition_catalog` for DECISION predicate terms; `journeys_event_catalog` for valid event names.
2. **Open a draft.** `journeys_create_draft` for a blank one, or `journeys_create_draft_from_published` to iterate on the live version. Only a DRAFT is editable; a PUBLISHED version is frozen.
3. **Build the nodes.** `journeys_add_node` per node, `journeys_connect_nodes` per edge (name the `sourceHandle` — the signal the edge routes on). Positions are optional; the server auto-lays-out the graph.
4. **Set the trigger** with `journeys_set_trigger`. `manual` and `cdp_event` work fully from here. **`segment` does not**: it validates `segmentId` as the segment's internal id, and the public segment surface (`cdp-and-segments`) only exposes `slug`, so passing one fails `not_found`. Wire a segment trigger in the Boom app instead, everything else about the journey can still be built and published from here.
5. **Bind template variables** on every SEND_MESSAGE (see below), the most common thing to forget.
6. **Validate** with `journeys_validate` and fix every `error` (warnings are advisory).
7. **Publish** with `journeys_publish` once validation is clean. **Publishing starts real outreach, get explicit confirmation from the user first.** Publishing a new version supersedes the previous one; versions are immutable. This works on any journey, whatever its steps send, so you can take a whole flow live from here. One shortcut: `initiatives_launch` (see `launch-initiative`) publishes the current draft for you, on a WhatsApp or an email initiative, so you can skip this call in that case.

You can also assemble the whole definition and send it in one `journeys_update_draft` call instead of node-by-node — useful when you already have the full graph designed.

## Bind your variables (the most common miss)

A SEND_MESSAGE references an approved template that has placeholders (`{{1}}`, `{{2}}`, a name, a link). The node will not fill them in unless you set **`templateBindings`** — a map from each template placeholder to the value it should carry (a participant attribute, or a value produced earlier in the flow). **Adding the SEND_MESSAGE node is not enough: set `templateBindings` for every placeholder in the template**, or the message sends with empty or literal `{{1}}` values. Confirm the template's placeholders with `journeys_message_templates`, then bind each one.

**Use the right path.** A binding value is a dot-path, and it must be one the send-time resolver can reach. Call **`journeys_message_variables`** for the exact set this journey offers, then copy a returned `path` verbatim. The paths fall into three families:

| Family | What it is | Example |
|---|---|---|
| `customer.<field>` | Built-in contact fields | `customer.name`, `customer.phoneNumber` |
| `person.<key>` | **Custom person attributes** (from people upsert / your CDP) | `person.bank`, `person.plan` |
| `<saveAs>.<field>` | A record a **Look up record** step loaded earlier in the run | `brand.logo_url`, `order.total` |
| run-produced values | Answers extracted in the conversation, or event/segment data carried into the run | copy the exact `path` from `journeys_message_variables` |

So a binding is **not** always `person.*` — built-in fields are `customer.*`, and extracted/event/segment data has its own paths that `journeys_message_variables` returns.

> ⚠️ A custom person attribute is `person.<key>` (e.g. `person.bank`) — **not** `attributes.bank` and **not** `customer.attributes.bank`. `attributes.<key>` is the DECISION/CASE **condition** syntax (from `journeys_condition_catalog`); it does not resolve in a message binding and the message will arrive blank. `journeys_validate` now rejects such a binding before publish.

## Look up a record (custom objects in later steps)

`LOAD_OBJECT` reads **one** custom object when the run reaches it and saves it under `saveAs`, so later steps read it like any other variable: `{{brand.logo_url}}`, `{{order.total | currency:MXN}}`. Use it whenever a message depends on a record rather than the person: a white-label merchant's logo and colors, the order an event names, the plan a person is on. It replaces "one template per merchant" or "one CASE branch per brand": a single journey and a single template serve every record.

- **Find it by key** (`lookup: { by: "key", keyPath }`): `keyPath` is ONE variable whose value is the record's `externalId`, e.g. `event.merchant_id`, `person.merchant_id`, or a field of a record saved earlier (`order.brand_id`, which chains two lookups).
- **Or by relationship** (`lookup: { by: "relationship", path }`): follow the person's links, up to three hops (person → merchant → merchant brand). The path is a list of edges with type **ids**, not names; the journey builder lists the valid ones, so prefer building that step in the app or copy a path from an existing journey. Publish refuses a path the relationship registries don't allow.
- **`attributes`** are the only fields later steps get (1–30). `found`, `externalId` and `displayName` come with every record.
- **Several matches** (relationship mode): set `orderBy: { attribute, direction }` to pick one. Without it, several matches load **nothing**, never an arbitrary first record.
- **Not found never stops the run.** The step records `NOT_FOUND`, the fields are empty and the template's fallbacks render. To branch on it, put a `DECISION` on the step's **Found** output (its node-outputs path, listed by `journeys_message_variables`); `DECISION` and `CASE` can't read `brand.*` directly.
- **`saveAs`** is one lowercase word, unique per journey, and not a built-in root (`customer`, `person`, `event`, `env`, or the run's own root).
- **It's a snapshot.** The record is read once, when the run reaches the step. Place it right before the step that uses it, not before a long `DELAY`.
- Saved records resolve in every send (email, WhatsApp, SMS, Instagram, Messenger), `HTTP_REQUEST` and `DISPATCH_EVENT`.

## Instagram comments: label, reply, hide

A journey whose ENTRY is `triggerType: inbound` with `inboundAction: INSTAGRAM_COMMENT` starts one run per comment on the account's posts. The account must be a native Instagram channel whose connection granted comment permission; an older connection may need reconnecting in the app (the builder shows a reconnect notice), and until then its comments never start a run. Only one published journey per account can take every comment (no keyword); a second is refused at publish with `INBOUND_CHANNEL_TAKEN`.

**`CLASSIFY_COMMENT` labels the comment; each label is a branch.**
- Write each label as a name plus a concrete description of what those comments look like ("Asks about price, sizes, stock, shipping or how something works"): the AI decides from both. Up to 8 labels, names unique. Mint label ids yourself (a cuid; never `none`) and wire edges on `label:<id>`.
- `UNSURE` is always there: below `minConfidence`, when no label fits, or when the classifier can't answer (it times out after 5 s). **Never put a reply or a `MODERATE_COMMENT` behind `UNSURE`.** Wire it to an `EXIT` or leave it unwired.
- Only the comment text (first 500 characters) is sent, never the person's name or handle, the post, or images. Emoji-only comments land in `UNSURE`; mixed-language comments can go either way.
- Before publishing, suggest the user tries real comments with **Try it with a comment** in the step's settings.

**`MODERATE_COMMENT` hides or deletes the run's comment.** `HIDE` is the default to suggest: the author still sees it and doesn't notice, and it can be unhidden in Instagram. `DELETE` is permanent; put any private reply **before** a delete, because Instagram refuses a reply to a deleted comment (publish warns `MODERATE_COMMENT_DELETE_BEFORE_REPLY`). Instagram only. Up to 200 per organization per hour; past that the step takes `SKIPPED`.

**The trigger's keywords are the filter unless a Classify step is.** A keyword-less comment trigger plus `MODERATE_COMMENT` publishes only when a `CLASSIFY_COMMENT` sits before the moderation step on a label branch; otherwise publish refuses `MODERATE_COMMENT_CATCH_ALL`. With keywords and no Classify step, keep them to words the user would always remove; `CONTAINS` matching is warned about.

**Hand-offs.** A comment opens no conversation. The first `SEND_INSTAGRAM` (the private reply) does, and the initiative's agent answers if the person writes back. To route a comment to the team, send the private reply first, then `MANAGE_CONVERSATION` with `mode: ESCALATE`: with no conversation yet there is nothing to hand off. A second Instagram send before the person answers takes `WINDOW_CLOSED`.

**Playbook: label comments and act on each label.**
```
ENTRY(inbound INSTAGRAM_COMMENT, no keyword) ─SENT→ CLASSIFY_COMMENT
  ├─label:Question   → SEND_INSTAGRAM(private reply) ─SENT/WINDOW_CLOSED→ EXIT
  ├─label:Complaint  → SEND_INSTAGRAM(apology) ─SENT→ MANAGE_CONVERSATION(ESCALATE) ─CLOSED/STALE→ EXIT
  │                                            └─WINDOW_CLOSED→ EXIT
  ├─label:Aggressive → MODERATE_COMMENT(HIDE) ─SUCCESS/SKIPPED/FAILED→ EXIT
  ├─label:Positive   → EXIT
  └─UNSURE           → EXIT
```

**Playbook: reply in the comment's language.** Labels `English`, `Spanish`, `Portuguese` ("The comment is written in Spanish."), each to a `SEND_INSTAGRAM` written in that language, `UNSURE` to an `EXIT`. To run both playbooks on one account, add the language labels to the first journey instead of publishing a second keyword-less one.

Build either one with `journeys_create_draft` (the whole graph in one call works well), validate, and show the user the graph and every issue before asking to publish.

## Publish-time validation

`journeys_validate` checks dozens of rules; the ones that trip people up most:

- Exactly **one ENTRY**, at least **one end point** (`EXIT` or `ROUTE_TO_INITIATIVE`, which has no outgoing edges); unique node ids; every edge references existing nodes; every node named.
- One out-edge per `(node, signal)` — a handle may wire to **at most one** node (no fan-out), and no required signal may be left unwired (`SKIPPED` and `REJECTED` on a send node are the optional ones). `WAIT_FOR_REPLY` needs both `REPLIED` and `TIMEOUT`; `MANAGE_CONVERSATION` needs `CLOSED`; `DECISION` needs both `YES` and `NO`; `CASE` needs every branch **plus** `case:default`; `HTTP_REQUEST` needs both `SUCCESS` and `FAILED`; `PLACE_CALL` needs all five of its signals.
- `SEND_MESSAGE`: `templateId` and `channelId` both set — there is no silent fallback number.
- `LOAD_OBJECT` contract: every `<saveAs>.<field>` a later step reads, **including inside its email template**, must be loaded by a lookup saved under that name that runs before it. `LOAD_OBJECT_FIELD_NOT_LOADED` means add the field to `attributes`; `LOAD_OBJECT_VARIABLE_NOT_UPSTREAM` means the lookup isn't on the path before that step.
- Timeouts and durations use the `30m` / `24h` / `3d` format; DELAY `until_date` must be in the future; DELAY timezones must be valid IANA zones.
- Foot-gun warnings: a `DISPATCH_EVENT` emitting the same event the ENTRY listens to (self-trigger loop), or an event that both enrolls and cancels the run.

Drafts can be incomplete; only **publish** requires a clean validation.

## Hold sends for approval (drafts)

A `SEND_MESSAGE` or `SEND_EMAIL` node with `delivery: "draft"` renders the send exactly as it would go out, stores it as a draft, and parks the run until a person approves or rejects it. In the builder this is the node's **Delivery** section, **Draft for approval**.

**Suggest it** when the user wants to see real messages before they go out: a first launch to a new audience, a personalized email they want to proofread per person, or a regulated or high-stakes send. Don't suggest it for sends that must go out on time, or for large always-on flows where nobody will be reviewing.

**Set it** with `journeys_add_node` or `journeys_update_node` with `inputs: { "delivery": "draft" }`. Omit it (or send `"immediate"`) for a normal send. Runs are pinned to the version they enrolled on, so this reaches new runs only after you publish.

**What happens next:**
- **Approve** sends the stored content, exactly as drafted, and the run continues on `SENT`. If Smart Sending's cap refuses the approved send, it routes `SKIPPED`.
- **Reject** sends nothing and emits `REJECTED`. Wire it if the flow should do something else (a different message, an `EXIT` with an outcome label like `rejected`). Left unwired, the run ends quietly.
- Content is frozen when the draft is created. If the template changes afterwards, the draft still carries the old content (the Drafts tab warns "Template edited since drafted").
- Do Not Contact, the template's status, the sender and a stopped journey are checked again when the draft is approved. Stopping the journey cancels its waiting drafts.
- Drafts don't expire. A run waits until someone decides.

**Limits:**
- WhatsApp only in template mode. A `mode: "free_text"` send can't be drafted, and neither can SMS, Instagram or Messenger.
- Not on a Transactional initiative's journey (`transactional_draft_delivery`): a notification has to go out when its event fires.
- On a parallel-runs journey, a drafted WhatsApp send can't keep the legacy business-hours gate (`sendImmediately: false`); publish refuses any windowed send there (`PARALLEL_RUNS_WINDOWED_SEND`). Use a preceding `DELAY` for timing.
- While a draft waits, the person keeps their one active run in this journey, so enrolling them again returns `ACTIVE_RUN_EXISTS` (except on a parallel-runs journey).
- The run-ended webhook reports a rejected run as `reason: completed`. Read the step's `emittedSignal` to tell them apart.

**Review them** on the initiative's **Drafts** tab in the Boom app, or over MCP: `drafts_list` returns pending drafts (filter by `initiativeId`, `workflowId`, `nodeId`, `channel`, `status`, plus `templateId` / `templateUpdatedAt` / `odd`, below) with a `preview` of what each person will receive, plus `asOf` (the server time of the read). `drafts_get` returns one draft by id, including who decided it and why. `drafts_count` counts the pending drafts a filter matches; pass the list's `asOf` as `createdTo`. `drafts_decide` takes `ids`, or a `filter` plus `asOf` (the value `drafts_list` returned, never your own clock) plus `expectedCount` (the `drafts_count` result), and `decision: "approve" | "reject"` with an optional `reason`. If the matching set changed since you counted, a filter decide is refused with `draft_count_changed` and nothing is decided: count again and re-confirm with the user. Reviewing needs an org admin or member.

**Approve one template version, not the whole step.** A step's drafts can come from different versions of its template (it was edited while drafts waited). Each draft in `drafts_list` carries `templateId` and `templateUpdatedAt`; add both to the filter (with `workflowId` and `nodeId`) to decide only the drafts made from the version the user read.

**Leave out the odd ones.** A WhatsApp draft is *odd* when a variable came out empty or zero ("Hola ,", "$0.00"), usually a missing CDP value. Before any filter approve:
1. `drafts_count` with the same filter plus `odd: "only"`. If it is above 0, list them (`drafts_list` with `odd: "only"`) and show the user what they would say.
2. Approve with `odd: "exclude"` in the filter (and `expectedCount` from `drafts_count` with `odd: "exclude"`), unless the user explicitly wants the odd ones sent too.
Email drafts are never odd (their variables aren't stored). Past 20,000 odd drafts the filter is refused with `drafts_too_many_odd`: a template variable is probably empty for the whole send; tell the user rather than approving without the filter. An unknown filter key is refused (400), never ignored.

> ⚠️ **Approving sends real messages to real customers.** Before `drafts_decide` with `approve`, show the user the drafts' content (from `drafts_list`) and how many will go out (`drafts_count`), and get an explicit yes. Never approve on your own judgement, and never approve by filter without telling them the count, including how many odd drafts you are leaving out.

**If `delivery` or the drafts tools are missing** from your tool list, your MCP client has stale tool schemas from before the feature shipped. Reconnect with `/mcp`. The server accepts `delivery` even when your schema doesn't show it, so if you send it anyway, read the node back with `journeys_get_definition` to confirm it stuck.

## Proven topologies (from production)

**1. Single outbound + conversation** (the simplest shape):
```
ENTRY ─SENT→ SEND_MESSAGE ─SENT→ WAIT_FOR_REPLY ─REPLIED→ MANAGE_CONVERSATION ─CLOSED→ EXIT(done)
                                        └─TIMEOUT→ EXIT(no_response)              └─STALE→ EXIT(stalled)
```

**2. Open the send window before the first message** (use this on almost every outbound flow):
```
ENTRY ─SENT→ DELAY(until_weekday: Mon–Fri, 10:00–11:00) ─SENT→ SEND_MESSAGE(round 1) ─SENT→ …
```
Enrollment and outreach become two separate decisions. You can load the whole audience whenever it suits you (the night before, in pieces, while templates are still in review) and everyone parks at the gate until the window opens, instead of getting messaged the moment they land. A run that reaches this node while the window is already open continues immediately, so it costs nothing when you enroll during business hours.

`DELAY` in `until_weekday` mode takes `weekdays` (ISO, 1=Mon), `windowStartMinutes`/`windowEndMinutes` (minutes past local midnight, so 600–660 is 10:00–11:00), and an optional IANA `timezone` that **defaults to the organization's timezone** — set it explicitly when the audience isn't in the org's home timezone. If a run becomes eligible after the window closed, it waits for the next allowed weekday rather than sending late.

Prefer a **generous window** over a tight one. A one-hour window means any queue drift pushes the send a full day; a 9:00–18:00 window sends the same morning and only slips to the next day if it genuinely has to.

**3. Multi-round follow-up** (re-contact non-responders). **How you space the rounds depends on whether the campaign runs once or forever, and getting this wrong silently double-messages people.**

The rule behind it: a `DELAY` is a **pure wait — it does not race an incoming reply**. Someone who answers while parked on a `DELAY` still gets answered by the AI (that pipeline is independent of the journey), but the graph never learns about it, so the next round fires anyway. Only `WAIT_FOR_REPLY` and `MANAGE_CONVERSATION` listen.

*One-time campaigns* (research, win-back, a single cohort) — put the **whole gap inside `WAIT_FOR_REPLY`** so every hour between rounds is connected to an agent block:
```
… SEND_MESSAGE(r1) ─SENT→ WAIT_FOR_REPLY(6h) ─TIMEOUT→ SEND_MESSAGE(r2) ─SENT→ WAIT_FOR_REPLY(20h) ─TIMEOUT→ SEND_MESSAGE(r3) → …
                                  └─REPLIED→ MANAGE_CONVERSATION ─CLOSED→ EXIT
```
Size each timeout to the real clock gap you want: a 10:00 opener, a 16:00 nudge and a next-day-noon last touch is `6h` then `20h`. No `DELAY` between rounds at all.

*Recurring campaigns* — you can't do that, because you need a `DELAY` to place the next send in an acceptable window (an audience that hits round 2 on a Friday evening should not be messaged on Saturday). So give `WAIT_FOR_REPLY` **enough time to actually catch a reply, six to eight hours minimum**, and only then hand off to the `DELAY` that carries the run into the next window:
```
… SEND_MESSAGE(r1) ─SENT→ WAIT_FOR_REPLY(8h) ─TIMEOUT→ DELAY(until_weekday, next window) ─SENT→ SEND_MESSAGE(r2) → …
                                  └─REPLIED→ MANAGE_CONVERSATION ─CLOSED→ EXIT
```
The residual risk is real but bounded: someone replying during that `DELAY` gets a follow-up they didn't need. Shrinking the `DELAY` doesn't fix it, lengthening the `WAIT_FOR_REPLY` does.

Each round needs its own approved follow-up template.

**4. Attribute-personalized opener** (branch before sending):
```
ENTRY ─SENT→ CASE(attributes.plan) ─case:pro→ SEND_MESSAGE(template_pro) ─┐
                       ├─case:basic→ SEND_MESSAGE(template_basic) ────────┼→ WAIT_FOR_REPLY → …
                       └─case:default→ SEND_MESSAGE(template_generic) ────┘
```
Use CASE for a **small** fork on a single attribute (plan, language, party size). For anything bigger, don't cram multiple goals into one journey — see "One objective per initiative".

**5. Always-on, segment-triggered**:
```
ENTRY(segment: "churned last month", maxEnrollments 1 per 90d) ─SENT→ …
```
People entering the segment enroll automatically; the frequency cap prevents re-contacting the same person too often. Pair with `isRecurring` + `reportCadence` on the initiative.

An `ENTRY` can also be `cdp_event`-triggered, which lets your own system decide the moment someone starts. **Know the tradeoff before you reach for it on a list you already have:** an event-triggered enrollment carries only the event's own `properties`, and it never fills in the per-participant context that enrolling from a list does, so any field you were counting on won't be there unless you put it in the event payload yourself. When the audience arrives as a spreadsheet, uploading it through the CSV flow (or `initiatives_participants_add`) is the better choice, because that path carries the columns through. Reach for the event trigger when the *timing* genuinely belongs to your system, not as a way to stage a list. Pattern 2 already gives you staging without giving up per-participant data.

**6. Call an external system, then hand off** (chaining):
```
… MANAGE_CONVERSATION ─CLOSED→ HTTP_REQUEST(POST the collected data to your API) ─SUCCESS→ ROUTE_TO_INITIATIVE(next initiative)
                                                                                  └─FAILED→ EXIT(needs_review)
```
`HTTP_REQUEST` posts to your endpoint (authenticated with a stored credential) and its response is available to later nodes; `ROUTE_TO_INITIATIVE` hands the live conversation to a follow-on initiative's agent (see [`route-conversations`](../route-conversations/SKILL.md)). To start a follow-on initiative without moving the conversation, put a `DISPATCH_EVENT` before the `EXIT` and make that event the other journey's trigger. Either way each initiative stays focused on one job and passes the baton.

**7. Load the record, then send it** (white-label branding, an order total):
```
ENTRY(cdp_event: order_paid) ─SENT→ LOAD_OBJECT(merchant_brand by event.merchant_id, saveAs: brand) ─SENT→ SEND_EMAIL(one template, colors + logo bound to brand.*) ─SENT→ EXIT
```
One journey and one template serve every merchant: each run loads its own brand, and a merchant with no record gets the template's fallback branding. Swap the record for an `order` (`saveAs: order`, then `{{order.total | currency:MXN}}`) to send data the event doesn't carry.

## One objective per initiative

An initiative's conversation is run by the AI toward the **single objective** you set on the initiative. Journeys are great at *routing* (branch, wait, call an API, hand off), but a journey should not try to make one conversation accomplish two different goals — the agent handles a focused objective far better than a split one. When a flow really has two jobs (e.g. "collect the documents" and then, later, "resolve what was wrong with them"), model them as **two initiatives chained by an event or a `ROUTE_TO_INITIATIVE` step** ([`route-conversations`](../route-conversations/SKILL.md)), not one journey with a mode switch.

A step `goal` on `MANAGE_CONVERSATION` is not a way around this. It focuses one step *within* the objective ("ask for the address first"); it does not give the conversation a second job.

To keep a person out of two conflicting initiatives at once, two mechanisms help: a `DECISION` guard right before an action (re-check the person's current status; exit if they've moved on), and journey-level `cancelOnEvents` (cancel an in-flight run when a status event arrives). Pick whichever fits — the guard is explicit and easy to reason about.

## Design review checklist

Before publishing (or handing over a spec), verify:
1. Every `WAIT_FOR_REPLY` / `MANAGE_CONVERSATION` / `DECISION` / `CASE` / `HTTP_REQUEST` has **all** its signals wired (the TIMEOUT / FAILED paths are the ones people forget).
2. Every `SEND_MESSAGE` names an **APPROVED** template and a channel id, and **binds every template placeholder** (`templateBindings`). Check the approval status yourself before you save — a clean `journeys_validate` is not a promise that every template is ready to send.
3. Follow-up templates exist for every round (round 2..N need their own approved template).
4. DELAY windows respect the audience's waking hours, and the `timezone` is right — it falls back to the **organization's** timezone, which is not always the audience's. Set it explicitly when they differ.
5. Segment-triggered ENTRY has a frequency cap unless the user explicitly wants unlimited re-enrollment.
6. Each `MANAGE_CONVERSATION` `goal`, if set, is one step-specific instruction that fits inside the initiative objective, not a second objective.
7. A send with `delivery: "draft"` is one the user asked to review, it isn't on a Transactional journey, and its `REJECTED` path goes where the user expects (unwired ends the run).
8. On a comment journey: no reply or `MODERATE_COMMENT` behind `UNSURE`, any private reply before a `DELETE`, and an escalation comes after a private reply.
9. EXIT `outcome` labels are meaningful (`recovered`, `no_response`) — they show up in analysis.

## Debugging a live journey

`journeys_get_definition` returns the full graph; `initiatives_get` shows the published version pointer. Typical diagnoses:
- **"Second message never sent"** → the `TIMEOUT` edge is missing on the wait node, or the follow-up template is not APPROVED.
- **"Message arrived with blank / `{{1}}` values"** → `templateBindings` is missing on the SEND_MESSAGE node, **or** a binding uses a path the resolver can't reach (e.g. `attributes.bank` / `customer.attributes.bank` instead of `person.bank`). Check each binding against `journeys_message_variables`; `journeys_validate` flags an unresolvable path.
- **"Some people got nothing"** → a CASE value with no matching branch falling to an unwired default, or Do Not Contact suppression (expected, server-side).
- **"The run is stuck at a send step"** → the node may be `delivery: "draft"` with a draft waiting. Check `drafts_list` for a PENDING draft on that `nodeId`.
- **"Person enrolled twice"** → segment-triggered ENTRY without `maxEnrollments` / `enrollmentWindow`.

See [`CONTEXT.md`](../../CONTEXT.md) for the domain model. Template authoring: [`whatsapp-templates`](../whatsapp-templates/SKILL.md), [`email-templates`](../email-templates/SKILL.md). Segments: [`cdp-and-segments`](../cdp-and-segments/SKILL.md).
