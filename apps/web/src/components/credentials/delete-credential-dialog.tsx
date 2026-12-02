"use client";

import { useState } from "react";
import Link from "next/link";
import { trpc } from "@/lib/trpc";
import { Modal } from "@/components/ontology/modal";
import { Button } from "@/components/ui";

const MOVEMENT_VALIDITY_LABELS: Record<string, string> = {
  valid: "live",
  invalid: "has problems",
  unverified: "couldn't verify",
};

/**
 * Confirm-before-delete for one credential. Lists everything the
 * deletion would affect — fetched live from `credentialDependents`
 * (movements importing the account, automations receiving events
 * through it, webhook registrations, older configuration) — so the
 * confirmation is informed, never a blind "are you sure?". Deleting
 * with dependents is allowed; the dialog's job is honesty, not
 * prevention.
 */
export function DeleteCredentialDialog({
  credential,
  onClose,
  onDeleted,
}: {
  credential: { id: string; name: string } | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const utils = trpc.useUtils();
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: dependents } = trpc.views.connections.credentialDependents.useQuery(
    { id: credential?.id ?? "" },
    { enabled: credential !== null },
  );
  const { mutateAsync: deleteCredential } =
    trpc.views.credentials.deleteCredential.useMutation();

  if (credential === null) return null;

  const movements = dependents?.movements ?? [];
  const automations = dependents?.automations ?? [];
  const olderConfigCount = dependents ? dependents.remoteAdapterCount : 0;
  const hasDependents =
    dependents !== undefined &&
    (movements.length > 0 ||
      automations.length > 0 ||
      dependents.webhookSubscriptionCount > 0 ||
      olderConfigCount > 0);

  const handleDelete = async () => {
    setIsDeleting(true);
    setError(null);
    try {
      await deleteCredential({ id: credential.id });
      // The list refetches before the pane leaves, so it never offers the deleted row.
      // The pane still shows the deleted detail until it leaves; refetching it then would only find nothing.
      await utils.views.credentials.list.invalidate();
      void utils.views.credentials.detail.invalidate({ id: credential.id }, { refetchType: "none" });
      void utils.views.credentials.getCredentials.invalidate();
      onDeleted();
      onClose();
    } catch {
      setError("Couldn't delete this credential. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Delete credential">
      <div className="flex flex-col gap-3 p-5">
        <p className="text-[13px] text-gray-700">
          This permanently removes{" "}
          <span className="font-medium">{credential.name}</span> and the
          access it grants.
        </p>

        {!dependents ? (
          <p className="text-[12px] text-gray-400">
            Checking what uses this account…
          </p>
        ) : !hasDependents ? (
          <p className="text-[12px] text-gray-500">
            Nothing currently uses this account.
          </p>
        ) : (
          <div className="flex flex-col gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5">
            {movements.length > 0 && (
              <div>
                <p className="text-[12px] font-medium text-amber-800">
                  {movements.length === 1
                    ? "1 movement imports this account — it will stop checking and running:"
                    : `${movements.length} movements import this account — they will stop checking and running:`}
                </p>
                <ul className="mt-1 flex flex-col gap-0.5">
                  {movements.map((movement) => (
                    <li key={movement.id}>
                      <Link
                        href={`/movements/${movement.id}`}
                        className="text-[12px] text-amber-900 underline decoration-amber-300 hover:decoration-amber-600"
                      >
                        {movement.name}
                      </Link>{" "}
                      <span className="text-[11px] text-amber-700">
                        (
                        {movement.validityStatus
                          ? MOVEMENT_VALIDITY_LABELS[movement.validityStatus] ??
                            movement.validityStatus
                          : "not checked yet"}
                        )
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {automations.length > 0 && (
              <div>
                <p className="text-[12px] font-medium text-amber-800">
                  {automations.length === 1
                    ? "1 automation receives events through this account — it will stop running:"
                    : `${automations.length} automations receive events through this account — they will stop running:`}
                </p>
                <ul className="mt-1 flex flex-col gap-0.5">
                  {automations.map((automation) => (
                    <li key={automation.id}>
                      <Link
                        href={`/automations/${automation.id}`}
                        className="text-[12px] text-amber-900 underline decoration-amber-300 hover:decoration-amber-600"
                      >
                        {automation.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {dependents.webhookSubscriptionCount > 0 && (
              <p className="text-[12px] text-amber-800">
                {dependents.webhookSubscriptionCount === 1
                  ? "1 event subscription on the connected service will be removed."
                  : `${dependents.webhookSubscriptionCount} event subscriptions on the connected service will be removed.`}
              </p>
            )}
            {olderConfigCount > 0 && (
              <p className="text-[12px] text-amber-800">
                {olderConfigCount === 1
                  ? "1 item of older configuration references this account and will lose access."
                  : `${olderConfigCount} items of older configuration reference this account and will lose access.`}
              </p>
            )}
          </div>
        )}

        {error && <p className="text-[12px] text-red-600">{error}</p>}
      </div>

      <div className="flex justify-end gap-2 border-t border-gray-100 px-5 py-3.5">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="danger"
          onClick={handleDelete}
          disabled={!dependents || isDeleting}
        >
          {isDeleting ? "Deleting…" : "Delete credential"}
        </Button>
      </div>
    </Modal>
  );
}
