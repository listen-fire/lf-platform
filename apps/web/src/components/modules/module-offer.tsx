"use client";

import { Fragment } from "react";

import { CodeSnippet } from "@/components/code-snippet";

import type { ModulePreview } from "./add-your-own-steps";

const LABEL = "text-[12px] font-medium text-gray-500";

function Names({ names }: { names: string[] }) {
  return names.length === 0 ? (
    <span className="text-gray-400">None</span>
  ) : (
    <div className="flex min-w-0 flex-wrap gap-x-3 gap-y-1">
      {names.map((name) => (
        <span
          key={name}
          className="break-all font-mono text-[12px] text-gray-700"
        >
          {name}
        </span>
      ))}
    </div>
  );
}

/** Why a server cannot be added yet: its read failed, or what it offers is refused. Each as its own line. */
export function ModuleProblems({ preview }: { preview: ModulePreview }) {
  const lines = preview.ok
    ? preview.problems.map((p) => ({ key: p.kind, message: p.message }))
    : [{ key: preview.failure.kind, message: preview.failure.message }];
  if (lines.length === 0) return null;
  return (
    <div
      role="alert"
      className="rounded-lg border border-amber-200 bg-amber-50 p-3"
    >
      <p className="text-[13px] font-medium text-amber-800">
        Can&apos;t add this yet
      </p>
      <ul className="mt-1 space-y-1">
        {lines.map((line, i) => (
          <li
            key={`${line.key}-${i}`}
            className="break-words text-[13px] text-amber-800"
          >
            {line.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What a server offers, as it was read. */
export function ModuleOfferView({
  preview,
}: {
  preview: Extract<ModulePreview, { ok: true }>;
}) {
  const { offer } = preview;
  return (
    <div className="space-y-3">
      <div>
        <div className="break-all font-mono text-[14px] font-semibold text-gray-900">
          {offer.slug}
        </div>
        {offer.description !== null && (
          <p className="mt-0.5 text-[13px] text-gray-600">
            {offer.description}
          </p>
        )}
        <p className="mt-0.5 text-[12px] text-gray-400">
          Protocol {offer.protocol}
        </p>
      </div>

      {offer.connections !== null && (
        <div className="space-y-1.5">
          <div className={LABEL}>Connections it offers</div>
          <div className="space-y-1 text-[13px]">
            <div>
              <span className="text-gray-500">Triggers: </span>
              <Names names={offer.connections.triggers} />
            </div>
            <div>
              <span className="text-gray-500">Methods: </span>
              <Names names={offer.connections.methods} />
            </div>
          </div>
        </div>
      )}

      {offer.plugins !== null && (
        <div className="space-y-2">
          <div className={LABEL}>Plugins it offers</div>
          {offer.plugins.plugins.map((plugin) => (
            <div
              key={plugin.call}
              className="rounded-lg border border-gray-100 p-2.5 text-[13px]"
            >
              <div className="break-all font-mono text-[12px] text-gray-900">
                {plugin.call}
              </div>
              {plugin.description !== null && (
                <div className="text-gray-600">{plugin.description}</div>
              )}
              <div className="mt-1 text-gray-500">
                Arguments:{" "}
                {plugin.args.length === 0 ? (
                  <span className="text-gray-400">None</span>
                ) : (
                  plugin.args.map((arg, i) => (
                    <Fragment key={arg.name}>
                      {i > 0 && ", "}
                      <span className="break-all font-mono text-[12px] text-gray-700">
                        {arg.name}: {arg.type}
                        {arg.required ? "" : " (optional)"}
                      </span>
                    </Fragment>
                  ))
                )}
              </div>
              <div className="text-gray-500">
                Gives back:{" "}
                {plugin.output === null ? (
                  <span className="text-gray-400">Nothing</span>
                ) : (
                  <span className="break-all font-mono text-[12px] text-gray-700">
                    {plugin.output}
                  </span>
                )}
              </div>
            </div>
          ))}
          <div>
            <div className={LABEL}>In a program</div>
            <CodeSnippet code={offer.plugins.importLine} />
          </div>
        </div>
      )}
    </div>
  );
}
