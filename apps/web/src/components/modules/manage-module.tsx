"use client";

// Refresh and Remove for a team's own module, shown to admins only.
// After either, every page that lists modules reads again.

import { useState } from "react";
import { useRouter } from "next/navigation";

import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui";

import { RefreshModuleDialog } from "./refresh-module-dialog";
import { RemoveModuleDialog } from "./remove-module-dialog";

export function ManageModule({
  slug,
  backTo,
}: {
  slug: string;
  backTo: "/adapters" | "/plugins";
}) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const [dialog, setDialog] = useState<"refresh" | "remove" | null>(null);
  const close = () => setDialog(null);

  const readAgain = async () => {
    await Promise.all([
      utils.views.adapters.invalidate(),
      utils.views.plugins.invalidate(),
    ]);
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={() => setDialog("refresh")}>
          Refresh
        </Button>
        <Button type="button" size="sm" onClick={() => setDialog("remove")}>
          Remove
        </Button>
      </div>
      <RefreshModuleDialog
        open={dialog === "refresh"}
        onClose={close}
        slug={slug}
        onRefreshed={() => void readAgain()}
      />
      <RemoveModuleDialog
        open={dialog === "remove"}
        onClose={close}
        slug={slug}
        onRemoved={() => {
          void readAgain();
          router.push(backTo);
        }}
      />
    </>
  );
}
