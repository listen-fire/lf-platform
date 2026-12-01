import { describeListen } from "platform-constants/listen_phrase";

import { ServiceIcon } from "@/components/service-icon";

/** One listener in words: its system's icon, what it hears, and its condition in full beneath. */
export function ListenerLine(props: {
  kind: string | null;
  address: string | null;
  configKey: string | null;
  compact?: boolean;
}) {
  const { system, phrase, condition } = describeListen(props);
  return (
    <div className="flex items-start gap-2">
      <span
        className={`mt-px flex shrink-0 items-center justify-center rounded-[5px] border border-line bg-panel text-dim ${
          props.compact ? "h-4 w-4" : "h-[18px] w-[18px]"
        }`}
      >
        <ServiceIcon type={(system ?? "").toUpperCase()} className="h-3 w-3" />
      </span>
      <div className="min-w-0 text-[13px] leading-snug text-ink">
        <span data-testid="listener-phrase">{phrase}</span>
        {condition !== null && (
          <div
            className="mt-px break-words font-mono text-[11.5px] text-dim [overflow-wrap:anywhere]"
            data-testid="listener-condition"
          >
            {condition}
          </div>
        )}
      </div>
    </div>
  );
}
