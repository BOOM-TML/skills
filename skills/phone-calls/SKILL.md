---
name: phone-calls
description: "Use when the user wants Boom's AI to phone customers (PSTN): set up the voice agent, have it call a list for sales, collections, renewals, support or interviews, or fall back to WhatsApp when nobody answers. Covers voice_status, the phone-call voice, calling hours and the PLACE_CALL step. Triggers on \"phone call\", \"llamada\", \"llamar a\", \"call our customers\", \"voice agent\", \"agente de voz\", \"AI calls\", \"PSTN\"."
---

# AI phone calls

Boom's voice agent can call a person's phone number and hold the conversation out loud, in Spanish (Mexico). It is **early access**: Boom turns it on per organization and provisions Mexican phone numbers for it. A call is a `PLACE_CALL` step with `transport: "PSTN"` inside an initiative's journey, so everything else (audience, objective, extraction, results) works as it does on WhatsApp.

Build the journey with `design-journey` and the initiative with `launch-initiative`. This skill covers what is specific to calls.

## Tools used

| Tool | Purpose | Scope |
|---|---|---|
| `voice_status` | Whether calls are on, terms accepted, the TEST/LIVE voice release, the phone numbers, and `missing`: what blocks a call, in order. **Call it first** | read |
| `org_context_guide` / `org_context_read` | Read the guide (its `guideVersion` is required by the write tools) and the current `voice/voice.yaml` | read |
| `org_context_voice_set` | Change the phone-call voice settings in the draft | write (draft) |
| `org_context_publish` | Send the draft for review; nothing goes live until a person approves it | write |
| `initiatives_create` / `initiatives_update` | Objective and context written for speech, and the calling hours (DRAFT only) | write |
| `journeys_authoring_catalog` | `PLACE_CALL`'s inputs and signals | read |
| `journeys_create_draft` / `journeys_add_node` / `journeys_connect_nodes` / `journeys_validate` / `journeys_publish` | Author and publish the call journey; **confirm before publishing** | write |
| `initiatives_launch` / `initiatives_participants_add` | Launch, then enroll (test number first) | **admin** |
| `initiatives_participant_steps_list` / `conversations_get` | A call's outcome and transcript | read |

Tool names follow `domain_action`; on `tool_not_found`, list tools and match the pattern. If `voice_status` is missing, the user's MCP client needs reconnecting (`/mcp`).

## Start with `voice_status`

It returns `aiPhoneCallsEnabled`, `termsAccepted`, the status of the TEST and LIVE voice releases, the phone numbers (each with an `id` usable as `voiceNumberId`, its `e164`, its status and whether it is on the LIVE agent), and `missing`: the blockers, in order, each `{ code, message }`. **Work through `missing` from the top and tell the user each one in plain words.** Don't build a journey nobody can call from. If `aiPhoneCallsEnabled` is false, calls are not set up for this organization: say so and tell them to ask Boom; there is no other way to turn them on.

## Steps only the user can do in the Boom app

You cannot do these over MCP. Tell the user exactly what to click, and never say they are done until `voice_status` shows them done:

- **Accept the terms.** An organization admin accepts the AI phone calls terms ("Activar llamadas con IA"), which opens in Agent Studio › Voz or Ajustes › Teléfono. Accepting places no call and charges nothing. Publishing a journey with a phone call is refused until it's done.
- **Test the voice.** In Agent Studio, **Probar** › Voz talks to the TEST voice in the browser, and **Llamarme** rings the user's own phone.
- **Promote the voice to LIVE.** In Agent Studio, the ▾ next to **Enviar a producción** › **Versiones de las llamadas**. Real calls use only the LIVE release.
- **Phone numbers.** Boom provisions the numbers and connects them to the agent. If `missing` names a number problem, the user asks Boom.

## Configure the voice

The phone voice lives in `voice/voice.yaml` in the agent's context, edited with `org_context_voice_set` (never `org_context_edit` on that file). Read the guide first (`org_context_guide`) and follow it; see `edit-your-agent` for drafts and review. Send a `patch` with only what changes; lists replace whole.

| Field | What it sets |
|---|---|
| `voice` (`voiceId`, `model`, `speed`) | Which voice and how fast |
| `register` | `tu` or `usted` |
| `turnTaking` | `patient`, `normal` or `quick` |
| `firstMessages.outbound` / `.inbound` | The opener on calls it places / answers. At most 200 characters, no digits, links or `{variables}`, and never the AI notice |
| `pronunciation` | `{ term, alias }` pairs: brand names, acronyms |
| `forbidden` | Phrases it must never say |
| `purpose` | `conversation` (selling, collections, renewals, support) or `research` (interviews). Unset means `research` |

Boom always adds the disclosure (an AI is calling, the call is recorded) and asks for consent right after the opener; don't write it into the opener. Then `org_context_publish`: nothing changes until a person reviews and approves it. After that the user tests it and promotes it to LIVE from Agent Studio.

## The initiative: write for the ear

The initiative's `objective` and `context` brief the call. They are heard, not read:

- No "this conversation opened with…", no links, no emojis, no Markdown tables, no long numbers to recite. Say what the call is for, who the person is to the brand, and what a good outcome is.
- One question at a time, short turns. Put the data the agent may say (a due date, an amount) in participant context and say how to use it.
- **Calling hours**: `callingHoursStart` / `callingHoursEnd` (`"HH:mm"`) and `callingTimezone` (IANA) on `initiatives_create` / `initiatives_update`, while the initiative is DRAFT. Unset means 09:00–20:00 `America/Mexico_City`. A call outside the window is not placed (`NOT_ALLOWED`).
- Set the extraction schema before launch (`extraction_schema_set`) so `extractedData` comes back typed.

## The journey: `PLACE_CALL` by phone

`PLACE_CALL` with `transport: "PSTN"` calls the participant's `phoneNumber` from the organization's numbers. No `channelId`, no call permission. For now it reaches Mexican numbers only.

- `voiceNumberId` (optional): pin one number from `voice_status`. Otherwise Boom picks one, keeping the number the person already heard from. Pin only a number whose row is `ACTIVE` with `hasAgent: true`: `missing` checks that *some* number can call, while publish checks the one you pinned.
- `greeting` (optional): this step's opener, at most 300 characters, replacing the outbound opener. It must not mention the assistant or the recording; Boom appends that notice.
- `maxWait` (optional): how long to wait for the outcome before `TIMEOUT`, default `2h`, at most `24h`.
- Emits `ANSWERED`, `MISSED` (no answer or declined), `FAILED`, `NOT_ALLOWED` (nothing rang: outside calling hours, opted out, country not allowed, calls off, daily limits reached…; the step's result names why) and `TIMEOUT`. **All five must be wired.**
- Later steps read the outcome as `engagement.nodeOutputs.<nodeId>.status`, `.durationSeconds`, `.transcriptSummary` and `.extractedData`, in a `DECISION` or `CASE`.

**Typical shape: call first, WhatsApp if nobody picks up.**
```
ENTRY ─SENT→ PLACE_CALL(PSTN)
  ├─ANSWERED→ DECISION(engagement.nodeOutputs.call.extractedData.<field>) ─YES/NO→ … EXIT
  ├─MISSED──────→ SEND_MESSAGE(approved template) ─SENT→ WAIT_FOR_REPLY → MANAGE_CONVERSATION → EXIT
  ├─NOT_ALLOWED─→ (same template send)
  ├─FAILED──────→ EXIT(call_failed)
  └─TIMEOUT─────→ EXIT(no_outcome)
```
The WhatsApp fallback needs its own approved template (`whatsapp-templates`). To retry a missed call later instead, put a `DELAY` before a second `PLACE_CALL`.

Validate with `journeys_validate`, show the user the graph, and publish only on their explicit yes. Publish refuses a phone call when calls are off, the terms aren't accepted, no active number has a voice agent, or no LIVE voice release exists: `voice_status` names the same blockers.

## Written follow-ups after a call

On a `conversation` call the native voice agent can offer to send something in writing ("¿te lo mando por WhatsApp?"): it records the event `call_follow_up_requested`, tells the caller they will get a message (never that it was already sent), and the organization's **one** follow-up journey sends it. It offers one only when all of these hold: the kill switch is on (Boom's, on by default), the voice is on native mode, it is not a test call, exactly one published journey is triggered on `call_follow_up_requested`, that journey has a WhatsApp template send, and the organization has a WhatsApp primary number that can send. Follow-ups are WhatsApp only: a caller without WhatsApp gets none in writing. Research calls never offer one. It offers only what the agent's call brief lists as sendable after a call, so add that to the brief (`org_context_edit_batch`, then publish for review) before promising anything.

Set it up from the starter: it lives on its own initiative (e.g. "Seguimiento después de la llamada"), so create that initiative first (`initiatives_create`), then draft the journey on it (`journeys_create_draft` with its `initiativeId`). `journeys_authoring_catalog` returns the `call-follow-up` example (in Spanish: for an English-speaking org, translate the agent objective before creating the draft). Fill the WhatsApp `channelId` and template id (`journeys_message_channels`, `journeys_message_templates`), `journeys_validate`, and publish only on the user's yes. Shape: ENTRY on the event, the WhatsApp template send (SKIPPED goes to the hand-off), then a DECISION on `para`: `persona` escalates to a person, otherwise the chat agent delivers what was promised.

- **One journey per organization.** A second published journey on that event is refused with `CALL_FOLLOW_UP_DUPLICATE`; edit the existing one and branch on `initiativeId` for per-campaign differences. To find it, list the journeys and use `journeys_get_definition` to find the one whose trigger is `call_follow_up_requested` (`journeys_list` filters only by initiative and status).
- **Hand-offs.** A person hand-off with nothing written lands on the call's thread in the shared inbox with an internal note; if a message went out, it lands on that conversation.
- **Don't promise** a follow-up to the user until the journey is published and the brief lists what may be sent. A sweep alerts Boom about promised follow-ups that never started or whose send failed to deliver.

## Test, then launch

1. Launch the initiative (`initiatives_launch`), then enroll **only the user's own phone** with `initiatives_participants_add`. Each person enrolled is called for real.
2. Check the result with `initiatives_participant_steps_list` (the `PLACE_CALL` outcome and reason) and the transcript with `conversations_get`. Fix the voice or the briefing and test again.
3. Enroll the rest only after the user has heard a call and said yes.

## Consent and compliance

- Call only people who gave consent or have a relationship with the brand.
- Respect calling hours; the platform refuses calls outside them, so set them to what the audience expects.
- In Mexico, checking numbers against REPEP (the do-not-call registry) is the brand's responsibility, not Boom's. Say so before a first launch.
- Do Not Contact and opted-out people are refused server-side; never work around it.

## Failure modes

| Symptom | Cause | Fix |
|---|---|---|
| `voice_unavailable` from `org_context_voice_set` | AI phone calls aren't on for the organization | Tell the user to ask Boom; don't try another tool |
| `voice_yaml_invalid` | An opener with digits, a link or the AI notice, or a field out of range | Read the message, fix the field, send again |
| Publish refused (terms, number, voice release) | A blocker `voice_status` lists in `missing` | Do the UI step it names, check `voice_status` again |
| Step took `NOT_ALLOWED` | Outside calling hours, opted out, country not allowed, limits reached | Read the step's reason in `initiatives_participant_steps_list` |
| Call answered, agent sounds wrong | `context` written for chat, or the voice settings | Rewrite for speech; adjust with `org_context_voice_set` |
| Agent never offers to send something after a call | Not a `conversation` call, no single published `call_follow_up_requested` journey, no WhatsApp template send in it, no WhatsApp primary number, or the brief doesn't list what can be sent | Walk the requirements in *Written follow-ups after a call* |

For the domain model, see the `boom-overview` skill.
