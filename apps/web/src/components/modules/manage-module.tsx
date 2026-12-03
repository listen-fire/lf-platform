"use client";

// Refresh and Remove for a team's own module, in the ⋯ menu; shown to admins only.
// After either, every page that lists modules reads again.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Trash2 } from "lucide-react";

import { trpc } from "@/lib/trpc";
import { MoreMenu } from "@/components/list-detail/more-menu";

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
      <MoreMenu
        items={[
          {
            label: "Refresh",
            icon: <RefreshCw className="h-3.5 w-3.5" />,
            onSelect: () => setDialog("refresh"),
          },
          {
            label: "Remove",
            icon: <Trash2 className="h-3.5 w-3.5" />,
            danger: true,
            onSelect: () => setDialog("remove"),
          },
        ]}
      />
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
