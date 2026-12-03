"use client";

// "Add your own": a team's own system, by the address of its server. The
// server is read first and shown, with anything that stops it being added;
// nothing is stored until the person adds it. Choosing MCP leaves for the
// existing MCP credential form, so the dialog's steps are only about a module server.

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TRPCClientError } from "@trpc/client";

import { trpc } from "@/lib/trpc";
import { Modal } from "@/components/ontology/modal";
import { Button } from "@/components/ui";
import { useConnectionUseChoice } from "@/components/access/creation";
import { CredentialForm } from "@/components/credentials/credential-form";

import {
  DEFAULT_SHARED_SECRET_HEADER,
  addedHref,
  addChoices,
  authStrategyFromForm,
  canInstall,
  firstStep,
  type AddStep,
  type AuthKind,
  type ModulePreview,
} from "./add-your-own-steps";
import { ModuleOfferView, ModuleProblems } from "./module-offer";

const LABEL = "mb-1 block text-[12px] font-medium text-gray-600";
const INPUT =
  "w-full rounded-md border border-gray-200 px-3 py-2 text-[13px] focus:border-gray-400 focus:outline-none disabled:bg-gray-50 disabled:text-gray-500";
const HELP = "mt-1 text-[11px] text-gray-400";

export const FOOTER =
  "flex flex-col-reverse gap-2 border-t border-gray-100 px-5 py-3.5 min-[720px]:flex-row min-[720px]:justify-end";
export const FOOTER_BUTTON = "w-full justify-center min-[720px]:w-auto";

/** What a person sees when a call fails: the server's own words when it gave them, a plain line otherwise. */
export function failureText(error: unknown, doing: string): string {
  const code = error instanceof TRPCClientError ? error.data?.code : undefined;
  if (code === "FORBIDDEN")
    return "Only team admins can add, refresh or remove your own modules.";
  if (
    error instanceof Error &&
    (code === "BAD_REQUEST" || code === "NOT_FOUND")
  )
    return error.message;
  return `Couldn't ${doing}. Please try again.`;
}

function Choice({
  title,
  text,
  onClick,
  disabled,
}: {
  title: string;
  text: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full rounded-lg border border-gray-200 p-3.5 text-left hover:border-gray-400 disabled:opacity-40"
    >
      <div className="text-[14px] font-medium text-gray-900">{title}</div>
      <div className="mt-0.5 text-[12px] text-gray-500">{text}</div>
    </button>
  );
}

export function AddYourOwnDialog({
  open,
  onClose,
  from,
  mcpAvailable,
  mayManage,
}: {
  open: boolean;
  onClose: () => void;
  from: "adapters" | "plugins";
  mcpAvailable: boolean;
  mayManage: boolean;
}) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const [step, setStep] = useState<AddStep>(() =>
    firstStep({ from, mcpAvailable }),
  );
  const [baseUrl, setBaseUrl] = useState("");
  const [secret, setSecret] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [authKind, setAuthKind] = useState<AuthKind>("bearer");
  const [header, setHeader] = useState("");
  const [error, setError] = useState<string | null>(null);
  const choices = addChoices({ mcpAvailable: from === "adapters" && mcpAvailable, mayManage });
  // With nothing else to choose between, a member goes straight to the MCP form.
  const onlyMcp = choices.length === 1 && choices[0] === "mcp";
  const [mcpForm, setMcpForm] = useState(onlyMcp);
  const [offered, setOffered] = useState<ModulePreview | null>(null);

  const services = trpc.views.credentials.services.useQuery(undefined, {
    enabled: open && mcpAvailable,
  });
  const mcpRef = services.data?.find(
    (service) =>
      service.ref.kind === "type" && String(service.ref.type) === "MCP",
  )?.ref;
  const {
    use,
    field: useField,
    reset: resetUse,
  } = useConnectionUseChoice({ enabled: open && step.step === "offer" });
  const { mutateAsync: preview } =
    trpc.views.remoteAdapter.preview.useMutation();
  const { mutateAsync: install } =
    trpc.views.remoteAdapter.install.useMutation();

  const trimmedUrl = baseUrl.trim();
  const auth = authStrategyFromForm({ kind: authKind, header });
  const server = {
    baseUrl: trimmedUrl,
    secret,
    authStrategy: auth.ok ? auth.strategy : ({ kind: "bearer" } as const),
  };
  // The preview is asked with the name too, so a name another connection holds is shown before Add.
  const named =
    displayName.trim() !== "" ? { displayName: displayName.trim() } : {};

  // Bumped on close so a read or install still in flight cannot land in a closed or reset dialog.
  const session = useRef(0);

  const close = () => {
    session.current += 1;
    setStep(firstStep({ from, mcpAvailable }));
    setBaseUrl("");
    setSecret("");
    setDisplayName("");
    setAuthKind("bearer");
    setHeader("");
    setError(null);
    setMcpForm(onlyMcp);
    setOffered(null);
    resetUse();
    onClose();
  };

  const readServer = async () => {
    if (!auth.ok) return;
    setError(null);
    setStep({ step: "reading" });
    const mine = session.current;
    try {
      const result = await preview({ ...server, ...named });
      if (mine !== session.current) return;
      setOffered(result);
      setStep({ step: "offer", preview: result });
    } catch (e) {
      if (mine !== session.current) return;
      setError(failureText(e, "read this server"));
      setStep({ step: "address" });
    }
  };

  const add = async (toAdd: ModulePreview) => {
    if (!toAdd.ok || use === null) return;
    setError(null);
    setStep({ step: "installing" });
    const mine = session.current;
    try {
      const { slug } = await install({ ...server, ...named, use });
      if (mine !== session.current) return;
      await Promise.all([
        utils.views.adapters.list.invalidate(),
        utils.views.plugins.list.invalidate(),
        utils.views.credentials.list.invalidate(),
      ]);
      const href = addedHref({ slug, offer: toAdd.offer });
      close();
      router.push(href);
    } catch (e) {
      if (mine !== session.current) return;
      setError(failureText(e, "add this server"));
      setStep({ step: "offer", preview: toAdd });
    }
  };

  // The secret is never shown again, so going back asks for it afresh.
  const backToAddress = () => {
    setSecret("");
    setError(null);
    resetUse();
    setStep({ step: "address" });
  };

  if (mcpForm) {
    if (mcpRef === undefined) {
      // The form needs the services list; until it answers, or when it cannot, the dialog says so.
      return (
        <Modal isOpen={open} onClose={close} title="Add your own" wide>
          <div className="p-5 text-[13px]">
            {services.isError || services.data !== undefined ? (
              <p role="alert" className="text-red-600">
                {services.isError
                  ? "Couldn't load the services. Please try again."
                  : "MCP servers can't be added here."}
              </p>
            ) : (
              <p className="text-gray-500">Loading…</p>
            )}
          </div>
          <div className={FOOTER}>
            <Button
              type="button"
              variant="ghost"
              className={FOOTER_BUTTON}
              onClick={close}
            >
              Close
            </Button>
          </div>
        </Modal>
      );
    }
    return (
      <CredentialForm
        open={open}
        onClose={close}
        initial={mcpRef}
        backCloses={onlyMcp}
        onSaved={(id) => {
          close();
          router.push(`/credentials/${id}`);
        }}
      />
    );
  }

  return (
    <Modal isOpen={open} onClose={close} title="Add your own" wide>
      {step.step === "choose" && (
        <div className="space-y-2.5 p-5">
          {choices.includes("mcp") && (
            <Choice
              title="An MCP server"
              text="Most systems offer one. Listen-Fire calls its tools."
              disabled={mcpRef === undefined}
              onClick={() => setMcpForm(true)}
            />
          )}
          {choices.includes("server") && (
            <Choice
              title="A Listen-Fire module server"
              text="A server you run that speaks the Listen-Fire protocol, for listens, triggers, typed records or plugins."
              onClick={() => setStep({ step: "address" })}
            />
          )}
        </div>
      )}

      {(step.step === "address" || step.step === "reading") && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void readServer();
          }}
        >
          <div className="max-h-[70vh] space-y-3 overflow-y-auto p-5">
            <div>
              <label className={LABEL} htmlFor="module-address">
                Server address
              </label>
              <input
                id="module-address"
                className={INPUT}
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <div>
              <label className={LABEL} htmlFor="module-secret">
                Secret
              </label>
              <input
                id="module-secret"
                type="password"
                className={INPUT}
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                autoComplete="off"
              />
              <p className={HELP}>
                Kept as a connection on the Credentials page. It is never shown
                again.
              </p>
            </div>
            <div>
              <label className={LABEL} htmlFor="module-name">
                Name (optional)
              </label>
              <input
                id="module-name"
                className={INPUT}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                autoComplete="off"
              />
            </div>
            <details>
              <summary className="cursor-pointer text-[12px] font-medium text-gray-600">
                Advanced
              </summary>
              <div className="mt-2 space-y-3">
                <div>
                  <label className={LABEL} htmlFor="module-auth">
                    How the server checks the secret
                  </label>
                  <select
                    id="module-auth"
                    className={INPUT}
                    value={authKind}
                    onChange={(e) =>
                      setAuthKind(
                        e.target.value === "shared_secret"
                          ? "shared_secret"
                          : "bearer",
                      )
                    }
                  >
                    <option value="bearer">Bearer token</option>
                    <option value="shared_secret">Shared secret header</option>
                  </select>
                </div>
                {authKind === "shared_secret" && (
                  <div>
                    <label className={LABEL} htmlFor="module-header">
                      Header name
                    </label>
                    <input
                      id="module-header"
                      className={INPUT}
                      value={header}
                      placeholder={DEFAULT_SHARED_SECRET_HEADER}
                      onChange={(e) => setHeader(e.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                    />
                    {!auth.ok && (
                      <p
                        role="alert"
                        className="mt-1 break-words text-[12px] text-red-600"
                      >
                        {auth.message}
                      </p>
                    )}
                    <p className="mt-1 text-[12px] text-gray-500">
                      Leave empty to use {DEFAULT_SHARED_SECRET_HEADER}.
                    </p>
                  </div>
                )}
              </div>
            </details>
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
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              className={FOOTER_BUTTON}
              disabled={
                step.step === "reading" ||
                trimmedUrl === "" ||
                secret === "" ||
                !auth.ok
              }
            >
              {step.step === "reading" ? "Reading…" : "Read server"}
            </Button>
          </div>
        </form>
      )}

      {(step.step === "offer" || step.step === "installing") &&
        offered !== null && (
          <>
            <div className="max-h-[70vh] space-y-4 overflow-y-auto p-5">
              {offered.ok && <ModuleOfferView preview={offered} />}
              <ModuleProblems preview={offered} />
              {canInstall(offered) && (
                <div>
                  <div className={LABEL}>
                    Who may see this server&apos;s secret
                  </div>
                  {useField}
                </div>
              )}
              {error !== null && (
                <p
                  role="alert"
                  className="break-words text-[13px] text-red-600"
                >
                  {error}
                </p>
              )}
            </div>
            <div className={FOOTER}>
              <Button
                type="button"
                variant="ghost"
                className={FOOTER_BUTTON}
                onClick={close}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className={FOOTER_BUTTON}
                disabled={step.step === "installing"}
                onClick={backToAddress}
              >
                Back
              </Button>
              <Button
                type="button"
                variant="primary"
                className={FOOTER_BUTTON}
                disabled={
                  step.step === "installing" ||
                  !canInstall(offered) ||
                  use === null
                }
                onClick={() => void add(offered)}
              >
                {step.step === "installing" ? "Adding…" : "Add"}
              </Button>
            </div>
          </>
        )}
    </Modal>
  );
}
