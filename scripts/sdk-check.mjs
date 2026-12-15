// Loads every skill with the MCP SDK's strict loader, the one Boom's MCP server
// uses. A skill it rejects would be left out of the server's catalog, so CI fails.
// Run: npm install --no-save @modelcontextprotocol/server@2.4.0 && node scripts/sdk-check.mjs
import { loadSkills } from '@modelcontextprotocol/server/ext/skills/node';

const warnings = [];
try {
  const catalog = await loadSkills('skills', { strict: true, onWarning: (w) => warnings.push(w) });
  if (warnings.length) throw new Error(warnings.map((w) => `${w.path}: ${w.message}`).join('\n'));
  console.log(`OK: the MCP SDK loads all ${catalog.entries.length} skills in strict mode`);
} catch (error) {
  console.error(`FAIL: the MCP SDK rejects skills\n${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
