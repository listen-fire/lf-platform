"use client";

import { Loader2 } from "lucide-react";
import { AutomationDiagram, Banner, Problems, ValidityNotice } from "diagram-view";

import { trpc } from "@/lib/trpc";

/**
 * The editor's Diagram tab: the saved automation drawn as BPMN, with the
 * selected step's fields beside it. The drawing is `diagram-view`'s, which
 * the story link and the chat app mount too: one picture, every mount.
 *
 * It always shows the program's standing, and a program with an error
 * produces no picture at all: a plausible diagram of a program nobody checked
 * is worse than none.
 */
export function MovementDiagram({ movementId, unsavedEdits }: { movementId: string; unsavedEdits?: boolean }) {
  const { data, isLoading, error } = trpc.views.movement.diagram.useQuery(
    { id: movementId },
    { refetchOnWindowFocus: false, refetchOnMount: "always" },
  );

  if (isLoading) {
    return (
      <Centered>
        <Loader2 size={15} className="mr-2 animate-spin" />
        Reading your script…
      </Centered>
    );
  }

  if (error || !data) {
    return <Centered>This automation couldn’t be loaded.</Centered>;
  }

  if (!data.ok) {
    return (
      <div className="lf-diagram h-full overflow-y-auto px-6 py-5">
        {unsavedEdits && <UnsavedNotice />}
        {data.reason === "pinned" ? (
          <Banner tone="warn" title="Upgrade this automation to see its diagram">
            It’s written in an earlier version of the language. Ask your own
            agent to upgrade it, through the MCP connector.
          </Banner>
        ) : (
          <>
            <Banner tone="stop" title="We can’t show this one yet">
              There’s a problem in the script itself, so there’s nothing safe to
              show — switch to the code to fix it.
            </Banner>
            <Problems problems={data.problems} />
          </>
        )}
      </div>
    );
  }

  const { view } = data;
  return (
    // The pane does not scroll: the notices hold their place and the diagram
    // takes the rest of the height, panning inside itself.
    <div className="flex h-full min-h-0 flex-col px-6 py-5 max-sm:px-3">
      <div className="lf-diagram shrink-0">
        {unsavedEdits && <UnsavedNotice />}
        <ValidityNotice validity={view.movement.validity} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <AutomationDiagram view={view} layout="fill" />
      </div>
    </div>
  );
}

/** The diagram is of the SAVED script; your unsaved draft is the one case it
 *  cannot see, so it says so. */
function UnsavedNotice() {
  return (
    <Banner tone="warn" title="You have changes that aren’t saved">
      This is the last saved version — save to see your edits here.
    </Banner>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex h-full items-center justify-center text-[13px] text-gray-400">{children}</div>;
}
