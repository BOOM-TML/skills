#!/usr/bin/env node
// Validates skills + manifests. No deps; Node 22+.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve, sep } from "node:path";

const root = resolve(dirname(new URL(import.meta.url).pathname), "..");
const errors = [];

// 1. Every skills/<dir> has a SKILL.md with valid frontmatter
const skillsDir = join(root, "skills");
const skillFolders = readdirSync(skillsDir).filter((f) =>
  statSync(join(skillsDir, f)).isDirectory(),
);
if (skillFolders.length === 0) errors.push("no skill folders found");

for (const folder of skillFolders) {
  const path = join(skillsDir, folder, "SKILL.md");
  if (!existsSync(path)) {
    errors.push(`${folder}: missing SKILL.md`);
    continue;
  }
  const text = readFileSync(path, "utf8");
  const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fm) {
    errors.push(`${folder}: missing YAML frontmatter`);
    continue;
  }
  // Strict YAML (the MCP SDK's parser) rejects a plain scalar containing ": "
  // or " #", and drops the whole skill when it does.
  for (const [, key, value] of fm[1].matchAll(/^([\w-]+):[ \t]*(.*)$/gm)) {
    if (!/^["'|>]/.test(value) && /: | #/.test(value))
      errors.push(`${folder}: frontmatter "${key}" contains ": " or " #" — wrap it in double quotes`);
  }
  const unquote = (v) => (/^".*"$/.test(v) ? JSON.parse(v) : v);
  const name = fm[1].match(/^name:\s*(.+)$/m)?.[1]?.trim();
  const rawDescription = fm[1].match(/^description:\s*(.+)$/m)?.[1]?.trim();
  const description = rawDescription && unquote(rawDescription);
  if (name !== folder) errors.push(`${folder}: frontmatter name "${name}" != folder name`);
  if (!description) errors.push(`${folder}: missing description`);
  else {
    if (!description.startsWith("Use when")) errors.push(`${folder}: description must start with "Use when"`);
    if (description.length > 500) errors.push(`${folder}: description > 500 chars`);
  }
  if (!/##\s*Tools used/i.test(text)) errors.push(`${folder}: missing "Tools used" section`);
  // A variable path such as `engagement.workflowState.<key>` is the literal
  // syntax a condition needs, so only the prose word is forbidden.
  if (/\bengagements?\b(?!\.\w)/i.test(text)) errors.push(`${folder}: uses forbidden word "engagement" (say participant)`);
}

// Relative links resolve and stay inside their skill's folder: a host serving
// skills over MCP reads only the files in the skill's own manifest.
for (const folder of skillFolders) {
  const skillRoot = join(skillsDir, folder);
  for (const file of readdirSync(skillRoot, { recursive: true }).filter((f) => f.endsWith(".md"))) {
    const text = readFileSync(join(skillRoot, file), "utf8");
    for (const [, target] of text.matchAll(/\]\(((?![a-z][\w+.-]*:|#)[^)#\s]+)\)/g)) {
      const abs = resolve(dirname(join(skillRoot, file)), target);
      if (!abs.startsWith(skillRoot + sep))
        errors.push(`${folder}/${file}: link ${target} leaves the skill folder — name the skill instead`);
      else if (!existsSync(abs)) errors.push(`${folder}/${file}: broken link ${target}`);
    }
  }
}

// 2. Manifests parse and agree
const marketplace = JSON.parse(readFileSync(join(root, ".claude-plugin/marketplace.json"), "utf8"));
const plugin = JSON.parse(readFileSync(join(root, "plugins/boom/.claude-plugin/plugin.json"), "utf8"));
JSON.parse(readFileSync(join(root, "plugins/boom/.mcp.json"), "utf8"));
if (marketplace.plugins?.[0]?.name !== plugin.name)
  errors.push("marketplace plugin name != plugin.json name");
// version is optional: omitting it makes Claude Code use the commit SHA
// (every push = a new version). If set, it must be semver.
if (plugin.version !== undefined && !/^\d+\.\d+\.\d+$/.test(plugin.version))
  errors.push("plugin.json version, if set, must be semver");

// 3. Plugin skills symlink resolves to root skills/
if (!existsSync(join(root, "plugins/boom/skills/"))) errors.push("plugins/boom/skills symlink broken");

// 4. The installer's skill list matches skills/. It uses that list to find
// pre-plugin copies left by the `skills` CLI; a stale list silently stops
// migrating whichever skill is missing from it.
const installerList = JSON.parse(
  readFileSync(join(root, "packages/skills-setup/boom-skills.json"), "utf8"),
);
const missing = skillFolders.filter((f) => !installerList.includes(f));
const extra = installerList.filter((n) => !skillFolders.includes(n));
if (missing.length || extra.length)
  errors.push(
    `packages/skills-setup/boom-skills.json out of sync with skills/${
      missing.length ? ` (missing: ${missing.join(", ")})` : ""
    }${extra.length ? ` (unknown: ${extra.join(", ")})` : ""}`,
  );

if (errors.length) {
  console.error("FAIL:\n" + errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}
console.log(`OK: ${skillFolders.length} skills, manifests valid`);
