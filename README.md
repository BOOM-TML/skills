# Boom Skills

Agent Skills that teach Claude how to operate [Boom](https://useboom.ai), the infrastructure for AI conversations with your customers.

One central agent per organization does the talking, briefed from your knowledge base. You configure what each conversation is for, so the same pieces cover winning back customers who dropped off, support, product research, onboarding, qualifying leads, collecting documents, NPS follow-up and drip sequences. These skills teach Claude to build and run all of it through Boom's MCP tools: sync your data, build the audience, design the flow, get the opener approved, launch, and read back what customers said as structured data.

WhatsApp is the main conversational channel, and Instagram DMs are conversational too (see `instagram-setup`). AI phone calls are in early access: the voice agent calls a person's phone and talks (see `phone-calls`). Email is outbound only for now.

## Install

### Option 1 — one command (Claude Code, skills + MCP + auto-update)

```bash
npx @useboom/skills-setup
```

It asks who the skills are for, then writes the marketplace and plugin into your
Claude Code settings with **auto-update on**, so new skills and fixes reach you
without reinstalling. Start Claude Code, confirm the install prompt, and sign in
to Boom when it opens. There's no API key to create: the MCP server uses your
Boom login.

Auto-update is why the command exists. Marketplaces other than Anthropic's own
arrive with auto-update off, and no `claude plugin` flag turns it on, so the
value has to be written into settings:

```json
{
  "extraKnownMarketplaces": {
    "boom": {
      "source": { "source": "github", "repo": "BOOM-TML/skills" },
      "autoUpdate": true
    }
  },
  "enabledPlugins": { "boom@boom": true }
}
```

Paste that yourself if you'd rather not run the installer. `~/.claude/settings.json`
covers every project on your machine; a committed `.claude/settings.json` covers a
repo and its team.

### Option 2 — the `/plugin` menu (no files to edit)

```
/plugin marketplace add BOOM-TML/skills
/plugin install boom
```

Then open **Marketplaces → boom → Enable auto-update**, or new skills won't
reach you.

### Option 3 — skills CLI, skills only (any agent)

```bash
npx skills@latest add BOOM-TML/skills
```

Pick the skills you want and the agent(s) to install them for. This copies the
skill files without Boom's MCP server and without auto-update, so connect the
MCP separately (see below) and re-run the command to update.

### The MCP server

Options 1 and 2 configure it for you. Everywhere else, point your tool at:

```
https://www.useboom.ai/mcp
```

Use that exact URL. Claude Code matches plugin-provided servers to manually
configured ones **by endpoint**, so an identical URL means one connection
instead of two copies of the same tools. Access follows your Boom login, and
[docs.useboom.ai/use-mcp](https://docs.useboom.ai/use-mcp) covers Cursor, VS
Code, and the Claude app.

## How skills are named

Installed via the **plugin**, skills are automatically namespaced under the plugin, so they appear and can be invoked as `boom:<skill>` — e.g. `boom:launch-initiative`. You don't prefix the skill names yourself; the `boom:` comes from the plugin. Installed via the **`skills` CLI** (Option 1), they keep their bare names (`launch-initiative`).

Either way, Claude selects the right skill from its `description` — typing the name is optional. That's why the skill folders stay unprefixed: adding `boom-` manually would collide with the plugin's automatic `boom:` and produce `boom:boom-…`.

## Skills

| Skill | Use it to |
|---|---|
| [`boom-overview`](skills/boom-overview/SKILL.md) | Get oriented: Boom's object model, lifecycle, and which skill to use when |
| [`onboarding`](skills/onboarding/SKILL.md) | Brand new to Boom? A guided, hands-on first run — build your first journey, send a Hello World, and learn the mental model |
| [`build-knowledge-base`](skills/build-knowledge-base/SKILL.md) | Prepare the context your agent works from: durable brand identity, plus a brief per job. Guided interview + research on your own site. |
| [`edit-your-agent`](skills/edit-your-agent/SKILL.md) | Change what your live agent knows and how it behaves (persona, tone, rules, procedures, knowledge) through `org_context_*`, one confirmed change at a time, then send it for review. Not enabled for every organization yet; ask Boom. |
| [`connect-your-data`](skills/connect-your-data/SKILL.md) | Sync your Postgres/MySQL/Shopify data into Boom's CDP (read-only user, SSH tunnel, mapping SQL) |
| [`cdp-and-segments`](skills/cdp-and-segments/SKILL.md) | Query Boom's CDP and build segments to target |
| [`launch-initiative`](skills/launch-initiative/SKILL.md) | Create and launch any initiative end-to-end, with the context-authoring formula from Boom's best performers |
| [`whatsapp-templates`](skills/whatsapp-templates/SKILL.md) | Write WhatsApp openers that pass Meta review and earn replies |
| [`email-templates`](skills/email-templates/SKILL.md) | Build, publish and send email templates (blocks or HTML) from a journey's SEND_EMAIL step |
| [`lead-capture`](skills/lead-capture/SKILL.md) | Set up, edit and launch the on-site pop-up that collects email and WhatsApp with consent (games, quiz, promo codes), read its leads, and wire the welcome journey on `lead_captured` |
| [`embedded-forms`](skills/embedded-forms/SKILL.md) | Build, publish and embed forms inside a page or on a hosted link (typed questions, scoring, results), read responses, and build journeys on the form's event |
| [`design-journey`](skills/design-journey/SKILL.md) | Design or debug the workflow graph behind an initiative (follow-up rounds, branching, timing) |
| [`instagram-setup`](skills/instagram-setup/SKILL.md) | Set up Instagram with safe defaults in one go: an agent answering DMs, a CSAT survey after support, and post comments labeled with aggressive ones hidden |
| [`route-conversations`](skills/route-conversations/SKILL.md) | Hand a live WhatsApp conversation from one initiative to another so a different agent takes over (inbound routers, support then CSAT) |
| [`phone-calls`](skills/phone-calls/SKILL.md) | Have the voice agent phone your customers (early access): check readiness with `voice_status`, set up the voice, calling hours and a `PLACE_CALL` journey with a WhatsApp fallback |
| [`manage-participants`](skills/manage-participants/SKILL.md) | Add, monitor, and stop participants in an initiative |
| [`analyze-results`](skills/analyze-results/SKILL.md) | Turn a running initiative's extracted data and transcripts into insight |

## Domain model

Read [`skills/boom-overview/references/domain-model.md`](skills/boom-overview/references/domain-model.md) for Boom's object model and vocabulary (initiatives, participants, journeys, segments).

## Contributing

PRs welcome. CI validates skill frontmatter and links. Skills are agent instructions — every change is reviewed before merge.

**A merge to `main` is the release.** The plugin has no version: Claude Code takes `skills/` from the latest commit on `main` (`plugins/boom/skills` links there). Users with auto-update get it on their next update, others with `/plugin update boom@boom`. No tag or version bump ships a skill; a `v*` tag only publishes the `@useboom/skills-setup` installer to npm.

## License

[MIT](LICENSE)
