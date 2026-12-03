import type { RouterOutputs } from '@/lib/trpc';
import { pluginHref } from '@/components/plugins/plugin-items';

export type ModulePreview = RouterOutputs['views']['remoteAdapter']['preview'];
export type ModuleDependents = RouterOutputs['views']['remoteAdapter']['previewRemoval'];

/** Choosing MCP leaves this dialog for the credential form, so it has no step of its own. */
export type AddStep = { step: 'choose' } | { step: 'address' } | { step: 'reading' } | { step: 'offer'; preview: ModulePreview } | { step: 'installing' };

/** The Plugins page can only add a module server; the Adapters page asks which kind while MCP is on. */
export function firstStep(input: { from: 'adapters' | 'plugins'; mcpAvailable: boolean }): AddStep {
  return input.from === 'adapters' && input.mcpAvailable ? { step: 'choose' } : { step: 'address' };
}

/** The server was read and nothing stops it being installed. */
export function canInstall(preview: ModulePreview): boolean {
  return preview.ok && preview.problems.length === 0;
}

/** Where the person lands after adding: the adapter when it offers connections, else its plugin package. */
export function addedHref(input: { slug: string; offer: Extract<ModulePreview, { ok: true }>['offer'] }): string {
  const { offer } = input;
  if (offer.connections !== null || offer.plugins === null) return `/adapters/${encodeURIComponent(input.slug)}`;
  return pluginHref(offer.plugins.package, input.slug);
}
