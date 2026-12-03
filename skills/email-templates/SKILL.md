---
name: email-templates
description: Use when the user wants to create, edit, publish, or send an email template on Boom, the designed email a journey's SEND_EMAIL step delivers. Covers block documents vs hand-written HTML, sanitizing, variables, publishing, editing a live template, and wiring it into a journey. Triggers on "email template", "send an email", "plantilla de correo", "mandar un email", "newsletter", "HTML email", "email builder".
---

# Email Templates

An email template is the designed email a journey sends from a **`SEND_EMAIL`** node. Email is **outbound only**: nobody replies into Boom through it, so it never opens an AI conversation. Unlike WhatsApp there is no Meta review, and a template is usable as soon as you publish it.

## Tools used

| Tool | Purpose | Scope |
|---|---|---|
| `email_templates_list` | Every template, drafts and published, with status, authoring mode and variables | read |
| `email_templates_get` | One template in full: its `document` or `html` source, the rendered HTML and plain text, variables, sender picks | read |
| `email_templates_create` | Create a template (always as DRAFT) | write |
| `email_templates_update` | Rename, change subject/senders, replace content, publish/unpublish | write |
| `journeys_email_templates` | What a SEND_EMAIL node can use: PUBLISHED templates only, the org's email readiness, and the senders | read |
| `email_assets_list` | The email image library (newest first, `query` filters by name). Each image's `url` goes in an `image` block's `src` | read |
| `email_assets_import` | Add an image from a public `https` link (Boom keeps its own copy) | write |
| `email_assets_upload_url` + `email_assets_upload_complete` | Add an image file up to 5 MB: get a private upload link, PUT the file with the returned `curl`, then complete | write |
| `email_assets_upload` | Add a small image (up to 256 KB) as base64 | write |
| `email_assets_remove` | Take an image out of the library (its URL keeps working in sent email) | write |

`templates_create` / `templates_list` are the **WhatsApp** tools. They don't list email templates.

## Creating a template: the contract

`email_templates_create` needs `name` (internal) and `subject` (may hold `{{path}}` variables). It also takes **exactly one** of:

- **`document`**: blocks, like the drag-and-drop builder. `{ "body"?: {...styles}, "blocks": [...] }`. Block types are `heading`, `text`, `button`, `image`, `divider`, `spacer`, `html` (a sanitized snippet), `social`, `footer`, `columns` (1–4, leaf blocks only) and `container` (a framed card that can hold one level of columns).
- **`html`**: hand-written markup. The template becomes an HTML template.

The server renders the deliverable HTML and plain text; you never send them. HTML is **sanitized on save**: scripts, event handlers and external stylesheets are stripped, and the response's **`removed`** lists what was dropped. Read it back to the user, since a stripped piece may have been load-bearing.

**Unknown fields are rejected**, not ignored. A typo or an invented property fails the whole call, so copy field names from the tool schema.

Rules that trip people up:

- **The footer is top level only.** A `footer` block inside `columns` or a `container` is refused. Put the company name and postal address there. `unsubscribeLabel` sets the one-click unsubscribe link text: omit it for the language default, or pass `""` for no link (transactional email only).
- **Blocks → HTML is one way.** Sending `html` to a block template converts it to an HTML template, and an HTML template can't take a `document` again. Say so before converting.
- **Variables** are `{{path}}` tokens in the subject, text, button `href`, preheader or HTML, e.g. `{{customer.name}}`. `journeys_message_variables` lists the bindable paths, including the link that opens this run's web chat. A token that resolves to nothing renders empty.
- Set `body.language` (`es` default, `en`, `pt`): it picks the default unsubscribe wording.

Minimal blocks example:

```json
{
  "name": "Recordatorio de pago",
  "subject": "Hola {{customer.name}}, tu pago vence pronto",
  "document": {
    "blocks": [
      { "type": "heading", "text": "Tu pago vence pronto" },
      { "type": "text", "text": "Hola {{customer.name}},\n\nTe recordamos que..." },
      { "type": "button", "text": "Pagar", "href": "https://..." },
      { "type": "footer", "text": "Empresa S.A., Calle 1, Ciudad" }
    ]
  }
}
```

## Images

An `image` block's `src` is a public URL, and it should be one from the org's **email image library**, so it stays up as long as the email does. Never hot-link a picture from another website, and never drive the browser to upload one.

1. **Look first**: `email_assets_list` (with `query` for a name). Reuse what is there.
2. **Add what is missing**, best way first:
   - The image is on a public website: `email_assets_import` with its `https` link.
   - It is a local file: `email_assets_upload_url` with the exact `bytes` (e.g. `wc -c < file`) and `contentType`, run the returned `curl` (replace `FILE`), then `email_assets_upload_complete` with the `uploadId`. Calling complete twice is safe.
   - No shell, and the file is small (≤ 256 KB): `email_assets_upload` with base64.
3. Put the returned `url` in the block: `{ "type": "image", "src": "<url>", "alt": "…" }`.

PNG, JPEG, GIF and WebP only (no SVG); the type is read from the file, not its name. Images are public as soon as they are added: don't add any that show personal data. Link imports refuse `http`, private and local addresses, follow at most 3 redirects and are limited to 60 an hour; a share link that opens a web page (Drive, Dropbox preview) is refused because it isn't an image, so use its direct-download link.

## White-label: brand colors and logos from a record

To send one template in each merchant's (or brand's) own look, store the branding on a custom object (e.g. `merchant_brand` with `logo_url`, `primary_color`, `name`), load it in the journey with a **Look up record** step saved as `brand` (see `design-journey`), and reference `brand.*` in the template, **always with a fallback**:

- **A color field** (a heading or text `color`, a button `bg`, a container `background`, `body` colors) can hold a variable instead of a hex: `{{ brand.primary_color | color | default: '#111827' }}`. The `color` filter passes only a real color (hex, numeric `rgb()`/`hsl()`, a CSS color name) and turns anything else, blank or hostile, into nil, so the fallback renders instead of a broken or injected style. Keep this exact shape: the builder recognizes it and shows the field as bound, with the fallback as its swatch.
- **A logo or image**: `{{ brand.logo_url | default: 'https://…/your-logo.png' }}`. Over MCP an `image` block's `src` must be a literal URL, so put a bound image in an `html` block: `<img src="{{ brand.logo_url | default: 'https://…' }}" alt="logo" width="200">`. Give it a fallback URL: a bound image with no fallback and no value renders broken.
- **Text**: `{{ brand.name | default: 'Boom' }}` in the subject or body.

Values from customer data are checked again at send time: one that would add a script, an event handler or a `javascript:` URL is removed before the email goes out. Preview with real data before publishing: `email_templates_preview` with `values` (e.g. `{ "brand.primary_color": "#0a7cff" }`), or the journey's email step, which runs the lookups on a real triggering event.

## Publishing and editing

- **New templates are DRAFT.** A SEND_EMAIL node can only use a PUBLISHED one, so publish with `email_templates_update` `{ templateId, status: "PUBLISHED" }` once the user has reviewed it. `email_templates_get` returns the rendered HTML and text to check first.
- **A PUBLISHED template is live.** Journeys that send it pick up any change from their next send. Every update to a published template needs **`confirm: true`**. Call without it first, show the user the refusal and what will change, and only then resend with `confirm: true`.
- Setting `status: "DRAFT"` withdraws a template, and **journeys that send it then fail to send**. Check which journeys use it before unpublishing.
- Omitted fields are unchanged, so send only what you're changing.

## Sending one: a journey with a SEND_EMAIL node

There is no "send this email now" tool. An email goes out when a journey reaches a `SEND_EMAIL` node (see `design-journey`):

1. `journeys_email_templates` gives you the PUBLISHED template ids, their `variables[].key`, the org's `readiness`, and the senders (`usableAsFrom`).
2. Add a `SEND_EMAIL` node with `templateId` (and `templateName`). `bindings` is optional: an unbound variable resolves its own authored `path`. `fromSenderIdOverride` / `replyToSenderIdOverride` override the template's senders for this node only.
3. It emits **`SENT`**, plus the optional **`SKIPPED`** (Smart Sending's cap refused the send; unwired, the run ends there). Its successor may **not** be `WAIT_FOR_REPLY`, `MANAGE_CONVERSATION` or `CONVERSATION_BLOCK` (`SEND_EMAIL_INVALID_SUCCESSOR`): email has no reply. Follow it with a `DELAY`, an `EXIT`, or another send/logic node.
4. Publish is refused unless the template is PUBLISHED **and** a From address resolves, meaning `readiness.verified` and `readiness.hasSender` are true, or the node sets a `fromSenderIdOverride` that is `usableAsFrom`. A domain that isn't verified is set up in the Boom app, not over MCP.

**Review each email before it goes out.** Set `delivery: "draft"` on the `SEND_EMAIL` node and every send is rendered for that person (variables filled, final subject and body) and held on the initiative's **Drafts** tab instead of sent. Read them there or with `drafts_list`, then approve or reject with `drafts_decide`. Approving sends exactly what was drafted, so a template edited afterwards doesn't change a waiting draft. A drafted node gains an optional `REJECTED` handle, and the successor rule above applies to it too. Approving sends real email: show the user what will go out and get an explicit yes first. Not available on a Transactional initiative's journey. Details in `design-journey`, "Hold sends for approval".

Handles are easy to guess wrong. `DELAY`'s output is **`SENT`**, not `DONE`. Read `journeys_authoring_catalog` for every node's `outputHandles` rather than assuming.

**Enrolling people.** `initiatives_launch` publishes an email initiative's journey, same as on WhatsApp. Then enroll with `initiatives_participants_add`, sending `email` for each person in place of `phoneNumber` (see `manage-participants`). Do Not Contact is enforced on email addresses too. To start runs on customer behavior instead of a list, give the journey a `cdp_event` trigger and fire it with `cdp_events_record` (the single-event call; the batch one doesn't enroll). **Test on one address you own before enrolling a list.**

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Template missing from `journeys_email_templates` | It's still DRAFT | Publish it via `email_templates_update` |
| `SEND_EMAIL_INVALID_SUCCESSOR` on validate | A reply-driven node follows the email | Put a `DELAY` / `EXIT` / send node there |
| Publish refused for the From address | Domain not verified, or no default sender | Verify the domain in the Boom app, or set a `usableAsFrom` override |
| Update refused on a live template | Missing `confirm: true` | Confirm with the user, then resend with it |
| A section vanished after save | The sanitizer stripped it (see `removed`) | Rewrite it without scripts, handlers or external CSS |
| Publish refused: `LOAD_OBJECT_FIELD_NOT_LOADED` | The template reads `brand.<field>` but the journey's Look up record step doesn't load it | Add the field to that step's `attributes` |
| A bound color shows the fallback for every merchant | The value isn't a color (e.g. `blue-ish`, `inherit`), or the field isn't loaded | Store a hex or CSS color name; check the lookup's `attributes` |
| `email_assets_import` refused with `image_type_not_allowed` | The link opens a page (a share or preview link) or an SVG | Use the direct image link, or export a PNG |
| `email_assets_upload_complete` says `upload_not_found` | The `curl` PUT didn't run or failed (a 403 means the size or a header differs from what was declared) | Re-run the `curl` exactly as returned, or ask for a new upload URL |
| A logo shows as a broken image | Bound with no fallback and the record has no `logo_url` | Add `\| default: '<url>'` to the image token |
| A variable renders blank | The path resolved to nothing for that person | Check the path against `journeys_message_variables` and the person's CDP data |

See [`CONTEXT.md`](../../CONTEXT.md) for the domain model and [`design-journey`](../design-journey/SKILL.md) for building the journey around the send.
