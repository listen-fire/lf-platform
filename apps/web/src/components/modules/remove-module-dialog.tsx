"use client";

// Remove a team's module, after naming the saved automations that would stop working.

import { useEffect, useRef, useState } from "react";

import { trpc } from "@/lib/trpc";
import { Modal } from "@/components/ontology/modal";
import { Button } from "@/components/ui";

import { FOOTER, FOOTER_BUTTON, failureText } from "./add-your-own-dialog";
import type { ModuleDependents } from "./add-your-own-steps";
import { DependentsList } from "./dependents-list";

export function RemoveModuleDialog({
  open,
  onClose,
  slug,
  onRemoved,
}: {
  open: boolean;
  onClose: () => void;
  slug: string;
  onRemoved: () => void;
}) {
  const { mutateAsync: previewRemoval } =
    trpc.views.remoteAdapter.previewRemoval.useMutation();
  const { mutateAsync: remove } = trpc.views.remoteAdapter.remove.useMutation();
  const [dependents, setDependents] = useState<ModuleDependents | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  // Counts reads so one still in flight when the dialog closes is discarded.
  const session = useRef(0);

  useEffect(() => {
    if (!open) {
      started.current = false;
      session.current += 1;
      setDependents(null);
      setError(null);
      return;
    }
    if (started.current) return;
    started.current = true;
    const mine = ++session.current;
    previewRemoval({ slug }).then(
      (result) => {
        if (mine === session.current) setDependents(result);
      },
      (e) => {
        if (mine === session.current)
          setError(failureText(e, "check what this would affect"));
      },
    );
  }, [open, slug, previewRemoval]);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await remove({ slug });
      onRemoved();
      onClose();
    } catch (e) {
      setError(failureText(e, "remove this module"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={open} onClose={onClose} title="Remove this module">
      <div className="max-h-[70vh] space-y-3 overflow-y-auto p-5">
        {dependents === null && error === null && (
          <p className="text-[13px] text-gray-500">
            Checking your automations…
          </p>
        )}
        {dependents !== null && (
          <DependentsList dependents={dependents} change="removal" />
        )}
        <p className="text-[13px] text-gray-600">
          Its secret stays on the Credentials page; delete it there if you no
          longer need it.
        </p>
        {error !== null && (
          <p role="alert" className="break-words text-[13px] text-red-600">
            {error}
          </p>
        )}
      </div>
      <div className={FOOTER}>
        <Button
          type="button"
          variant="ghost"
          className={FOOTER_BUTTON}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="primary"
          className={FOOTER_BUTTON}
          disabled={busy || dependents === null}
          onClick={() => void go()}
        >
          {busy ? "Removing…" : "Remove"}
        </Button>
      </div>
    </Modal>
  );
}
