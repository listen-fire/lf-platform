/**
 * Dev-loop proof that a run calls a team's own plugin on its server.
 *
 *   pnpm dev:plugin-verify
 *
 * Prerequisites: the dev loop must be free (this runs the movement through
 * the same dispatch path the API uses, in this process) and the dev-loop team
 * must be seeded (`pnpm dev:seed`).
 *
 * What it proves, end to end:
 *   1. the fake words server (`@acme/words`) and a fake CRM, each behind the
 *      wire protocol on port 0;
 *   2. the words module installed for the dev-loop team by its address, as the
 *      install dialog does, and the CRM as a remote adapter;
 *   3. a movement that, on a manual invocation, writes a Company whose name is
 *      `words.initials("Vireo Robotics")`;
 *   4. `runMovementNow` firing it: the plugin is called on the words server
 *      and its answer, `VR`, lands in the fake CRM over real HTTP.
 *
 * Exits non-zero unless the CRM received `VR`.
 */

import './_profile_loader';
// Register the same service adapters the API server boots so the movement
// engine's dispatch path (and remote-adapter resolution) runs for real.
import '../../services';

import { ensureDevLoopRemoteAdapter, ensureDevLoopTeam } from './_lib';
import { deleteMovement, saveMovement } from '../../services/translation_graph/movement/provision';
import { runMovementNow } from '../../services/translation_graph/movement/run_now';
import { teamKeySchema } from '../../services/translation_graph/movement/tenant';
import { registerCoreWork } from '../../services/work/register';
import { installRemoteAdapterFromManifest } from '../../services/translation_graph/adapters/remote/install';
import { installModuleByAddress, removeModule } from '../../services/translation_graph/adapters/remote/by_address';
import { getRemoteAdapter } from '../../services/translation_graph/adapters/remote/store';
import { userIdSchema } from '../../lib/user_id';
import { FAKE_CRM_ADAPTER_TYPE, FAKE_CRM_SECRET, fakeCrmManifest, startFakeCrmServer } from './fake_crm_adapter';
import { FAKE_PLUGIN_TOKEN, startFakePluginServer } from './fake_plugin_server';

const WORDS_SLUG = 'words';

const PLUGIN_MOVEMENT = `
import { \`@acme/words\` as words } from plugins
crm = connect #acme_crm
function push_initials(go: <manual-[:Invocations]->>) {
  write crm-[:Company]-> { Name: words.initials("Vireo Robotics") }
}
listen to manual-[:Invocations]-> fire push_initials
`;

async function main(): Promise<void> {
  const words = await startFakePluginServer();
  const crm = await startFakeCrmServer({ secret: FAKE_CRM_SECRET });
  console.log(`[plugin-verify] words server at ${words.baseUrl}, fake CRM at ${crm.baseUrl}`);

  let seeded: { teamId: string; userId: string } | null = null;
  let movementId: string | undefined;
  try {
    const seed = await ensureDevLoopTeam();
    const teamId = teamKeySchema.parse(seed.teamId);
    const userId = userIdSchema.parse(seed.userId);
    seeded = { teamId: seed.teamId, userId: seed.userId };

    // A words module left by an earlier run names a server that died with it.
    if ((await getRemoteAdapter({ teamId, adapterType: WORDS_SLUG })) !== null) await removeModule({ teamId, slug: WORDS_SLUG });
    await installModuleByAddress({
      teamId,
      userId,
      server: { baseUrl: words.baseUrl, authStrategy: { kind: 'bearer' }, secret: FAKE_PLUGIN_TOKEN },
      use: [{ kind: 'team' }],
    });
    await installRemoteAdapterFromManifest({
      teamId,
      userId,
      manifest: fakeCrmManifest(crm.baseUrl),
      secret: FAKE_CRM_SECRET,
      use: [{ kind: 'team' }],
    });
    console.log(`[plugin-verify] installed module '${WORDS_SLUG}' by its address, and '${FAKE_CRM_ADAPTER_TYPE}'`);

    const saved = await saveMovement({ audience: { for: 'run' }, teamId, source: PLUGIN_MOVEMENT });
    movementId = saved.movementId;
    if (!saved.movementId || !saved.ok) {
      console.error('[plugin-verify] FAIL — movement did not save live:');
      console.error(JSON.stringify(saved, null, 2));
      process.exitCode = 1;
      return;
    }

    registerCoreWork();
    const run = await runMovementNow({
      teamId,
      movementId: saved.movementId,
      actor: { email: 'dev-loop@example.com', name: 'Dev Loop' },
    });

    const wrote = crm.writes.find((write) => write.fields.Name === 'VR');
    console.log(JSON.stringify({ run, pluginCalls: words.calls, fakeCrmWrites: crm.writes }, null, 2));
    if (run.ok && wrote !== undefined) {
      console.log('[plugin-verify] PASS — the run called `@acme/words/initials` on its server and wrote VR');
    } else {
      console.error('[plugin-verify] FAIL — VR did not reach the fake CRM');
      process.exitCode = 1;
    }
  } finally {
    await words.close();
    await crm.close();
    if (seeded) {
      // Leave nothing of the proof on the team: its module names a server that
      // dies with this process, and its automation imports that module.
      if (movementId !== undefined) await deleteMovement({ teamId: seeded.teamId, id: movementId });
      await removeModule({ teamId: teamKeySchema.parse(seeded.teamId), slug: WORDS_SLUG });
      // Hand `acme_crm` back to the durable fixture, as `dev:remote-verify` does.
      const { baseUrl } = await ensureDevLoopRemoteAdapter(seeded);
      console.log(`[plugin-verify] removed the proof's automation and '${WORDS_SLUG}'; restored the durable '${FAKE_CRM_ADAPTER_TYPE}' install → ${baseUrl}`);
    }
  }
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
