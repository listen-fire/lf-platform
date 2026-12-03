"use client";

// Refresh a team's module: ask its server again, show what it offers now and
// which saved automations that would break, then let the person go ahead or cancel.

import { useEffect, useRef, useState } from "react";

import { trpc } from "@/lib/trpc";
import { Modal } from "@/components/ontology/modal";
import { Button } from "@/components/ui";

import { FOOTER, FOOTER_BUTTON, failureText } from "./add-your-own-dialog";
import {
  canInstall,
  type ModulePreview,
  type ModuleDependents,
} from "./add-your-own-steps";
import { DependentsList } from "./dependents-list";
import { ModuleOfferView, ModuleProblems } from "./module-offer";

type Read = ModulePreview & { dependents?: ModuleDependents };

export function RefreshModuleDialog({
  open,
  onClose,
  slug,
  onRefreshed,
}: {
  open: boolean;
  onClose: () => void;
  slug: string;
  onRefreshed: () => void;
}) {
  const { mutateAsync: previewRefresh } =
    trpc.views.remoteAdapter.previewRefresh.useMutation();
  const { mutateAsync: refresh } =
    trpc.views.remoteAdapter.refresh.useMutation();
  const [read, setRead] = useState<Read | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  // Counts reads so one still in flight when the dialog closes is discarded.
  const session = useRef(0);

  useEffect(() => {
    if (!open) {
      started.current = false;
      session.current += 1;
      setRead(null);
      setError(null);
      return;
    }
    if (started.current) return;
    started.current = true;
    const mine = ++session.current;
    previewRefresh({ slug }).then(
      (result) => {
        if (mine === session.current) setRead(result);
      },
      (e) => {
        if (mine === session.current)
          setError(failureText(e, "read this server"));
      },
    );
  }, [open, slug, previewRefresh]);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await refresh({ slug });
      onRefreshed();
      onClose();
    } catch (e) {
      setError(failureText(e, "refresh this module"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={open} onClose={onClose} title="Refresh from its server" wide>
      <div className="max-h-[70vh] space-y-4 overflow-y-auto p-5">
        {read === null && error === null && (
          <p className="text-[13px] text-gray-500">Reading the server…</p>
        )}
        {read?.ok && <ModuleOfferView preview={read} />}
        {read !== null && <ModuleProblems preview={read} />}
        {read?.ok && read.dependents !== undefined && (
          <DependentsList dependents={read.dependents} change="refresh" />
        )}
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
          disabled={busy || read === null || !canInstall(read)}
          onClick={() => void go()}
        >
          {busy ? "Refreshing…" : "Refresh"}
        </Button>
      </div>
    </Modal>
  );
}
