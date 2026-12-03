import type { AdapterManifest } from 'movement-engine/public/adapter';

/** Whether a program must name a credential to connect the adapter. */
export function needsCredential(manifest: AdapterManifest): boolean {
  return manifest.requiredCredentialType !== undefined || (manifest.declaredCredentials ?? []).length > 0;
}
