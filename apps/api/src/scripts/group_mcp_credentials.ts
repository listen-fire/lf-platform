/**
 * Put every MCP credential stored before MCP servers were records under the
 * server its address names (services/translation_graph/adapters/mcp/servers.ts).
 * A credential's address sits inside its encrypted contents, which SQL cannot
 * read, so this is code and not a migration; it needs the deployment's
 * ENCRYPTION_MASTER_KEY and ENCRYPTION_SALT_BASE64, as the api does. A placed
 * credential is never read again, so a second run changes nothing.
 *
 * It runs in the `migrate` one-shot after the access statements are stated
 * (deploy/docker-compose.yml; Render's preDeployCommand), once per deployment.
 * It fails the deployment when the database fails it, when the key pair is not
 * configured, and when the key opens neither the credentials it finds nor any
 * other stored credential (a wrong key). A credential it cannot decrypt while
 * the key opens others is reported and left where it is, on this run and every
 * later one: it stays off the Adapters page until it is entered again, and
 * blocks nothing else.
 *
 *   --team <id>   only this team's credentials
 *   --check       READ-ONLY: count what would be grouped, per team, and write nothing
 *
 * Usage:
 *   node build/scripts/group_mcp_credentials.js [--team <id>] [--check]
 *   pnpm mcp:group-credentials [--team <id>] [--check]     # against the dev loop
 *
 * See src/db/backfills/README.md for the operator procedure.
 */

import { assertEncryptionConfigured } from '../lib/credentials';
import type { TeamId } from '../generated/kysely/core/Team';
import { assertKeyOpenedCredentials, groupMcpCredentials, teamsWithUngroupedMcpCredentials } from '../services/translation_graph/adapters/mcp/servers';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isTeamId(id: string): id is TeamId {
  return UUID.test(id);
}

function parseArgs(argv: string[]): { team: TeamId | undefined; check: boolean } {
  const check = argv.includes('--check');
  const teamAt = argv.indexOf('--team');
  if (teamAt === -1) return { team: undefined, check };
  const team = argv[teamAt + 1];
  if (team === undefined || !isTeamId(team)) throw new Error('--team needs a team id');
  return { team, check };
}

async function groupMcpCredentialsMain(argv: string[]): Promise<void> {
  const { team, check } = parseArgs(argv);
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL must be set');
  // Before looking for credentials: with none to group, a missing key would otherwise pass unseen.
  assertEncryptionConfigured();

  const teams = team !== undefined ? [team] : await teamsWithUngroupedMcpCredentials();
  const verb = check ? 'to group' : 'grouped';
  let grouped = 0;
  let unreadable = 0;
  let undecryptable = 0;
  let decrypted = 0;
  for (const teamId of teams) {
    const counted = await groupMcpCredentials({ teamId, check });
    console.log(`[group-mcp-credentials] team ${teamId}: ${counted.grouped} credential(s) ${verb}, ${counted.unreadable} unreadable`);
    grouped += counted.grouped;
    unreadable += counted.unreadable;
    undecryptable += counted.undecryptable;
    decrypted += counted.decrypted;
  }
  console.log(`[group-mcp-credentials] ${grouped} credential(s) ${verb}, ${unreadable} unreadable, across ${teams.length} team(s)`);
  await assertKeyOpenedCredentials({ counts: { undecryptable, decrypted }, teamId: team });
  if (undecryptable > 0) {
    console.warn(`[group-mcp-credentials] ${undecryptable} credential(s) could not be decrypted though the key opens others; they stay off the Adapters page until entered again`);
  }
}

if (require.main === module) {
  groupMcpCredentialsMain(process.argv.slice(2))
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[group-mcp-credentials] failed:', err instanceof Error ? err.stack ?? err.message : String(err));
      process.exit(1);
    });
}

export { groupMcpCredentialsMain };
