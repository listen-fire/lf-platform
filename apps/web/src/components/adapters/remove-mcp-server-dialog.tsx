'use client';

// Remove an MCP server from the team's list. Offered only once no credential uses it.

import { useState } from 'react';
import { TRPCClientError } from '@trpc/client';

import { trpc } from '@/lib/trpc';
import { Modal } from '@/components/ontology/modal';
import { Button } from '@/components/ui';
import { FOOTER, FOOTER_BUTTON } from '@/components/modules/add-your-own-dialog';

function removeFailure(cause: unknown): string {
  const code = cause instanceof TRPCClientError ? cause.data?.code : undefined;
  if (code === 'FORBIDDEN') return 'Only team admins can remove an MCP server.';
  if (code === 'PRECONDITION_FAILED' || code === 'NOT_FOUND') return cause instanceof Error ? cause.message : 'This server cannot be removed now.';
  return "Couldn't remove this server. Please try again.";
}

export function RemoveMcpServerDialog({
  open,
  onClose,
  name,
  serverId,
  onRemoved,
}: {
  open: boolean;
  onClose: () => void;
  name: string;
  serverId: string;
  onRemoved: () => void;
}) {
  const { mutateAsync: remove } = trpc.views.adapters.removeMcpServer.useMutation();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await remove({ serverId });
      onRemoved();
      onClose();
    } catch (cause) {
      setError(removeFailure(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={open} onClose={onClose} title={`Remove ${name}?`}>
      <div className="space-y-3 p-5">
        <p className="text-[13px] text-gray-600">
          No credential uses this server now. Removing it takes it off this list; anyone can add it again with a new credential.
        </p>
        {error !== null && (
          <p role="alert" className="break-words text-[13px] text-red-600">
            {error}
          </p>
        )}
      </div>
      <div className={FOOTER}>
        <Button type="button" variant="ghost" className={FOOTER_BUTTON} onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" variant="primary" className={FOOTER_BUTTON} disabled={busy} onClick={() => void go()}>
          {busy ? 'Removing…' : 'Remove'}
        </Button>
      </div>
    </Modal>
  );
}
