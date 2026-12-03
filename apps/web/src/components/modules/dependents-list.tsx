"use client";

import type { ModuleDependents } from "./add-your-own-steps";

function Names({ names, hidden }: { names: string[]; hidden: number }) {
  return (
    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px] text-gray-800">
      {names.map((name, i) => (
        <li key={`${name}-${i}`} className="break-words">
          {name}
        </li>
      ))}
      {hidden > 0 && (
        <li className="text-gray-500">{hidden} more you can&apos;t open</li>
      )}
    </ul>
  );
}

/** The saved automations a change would affect: those it breaks, and those that could not be checked. */
export function DependentsList({
  dependents,
  change,
}: {
  dependents: ModuleDependents;
  change: "refresh" | "removal";
}) {
  const breaking = dependents.breaking.length + dependents.hiddenBreaking > 0;
  const unchecked =
    dependents.unverified.length + dependents.hiddenUnverified > 0;
  if (!breaking && !unchecked) {
    // The check sees what a program's checker sees: a dropped trigger or write method can still break a run.
    return (
      <p className="text-[13px] text-gray-600">
        No saved automation we could check would stop working.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      {breaking && (
        <div>
          <p className="text-[13px] font-medium text-amber-700">
            These automations would stop working:
          </p>
          <Names
            names={dependents.breaking.map((a) => a.name)}
            hidden={dependents.hiddenBreaking}
          />
        </div>
      )}
      {unchecked && (
        <div>
          <p className="text-[13px] font-medium text-gray-700">
            These automations could not be checked
            {change === "refresh" ? " against the new version" : ""}:
          </p>
          <Names
            names={dependents.unverified.map((a) => a.name)}
            hidden={dependents.hiddenUnverified}
          />
        </div>
      )}
    </div>
  );
}
