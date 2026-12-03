'use client';

// The one form every credential is created and changed through. New: a picker
// of the services this deployment connects, then that service's form. Changing
// (Reconnect, Replace key, Edit): the form of the way this credential was
// connected, its name locked. Every field, label and line of help comes from
// the server's description of the service; the form adds none of its own.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, Loader2, LogIn } from 'lucide-react';

import { trpc, type RouterInputs, type RouterOutputs } from '@/lib/trpc';
import { Modal } from '@/components/ontology/modal';
import { Button } from '@/components/ui';
import { useConnectionUseChoice } from '@/components/access/creation';
import { telegramStepAfter } from '@/components/access/connection-refusal';
import { shouldProbeMcpSave, stepAfterMcpProbe, type McpProbeAnswer } from '@/components/modules/add-your-own-steps';

import { HowIcon, IconTile } from './credential-row';
import { openSignInPopup, runSignIn, type SignInPopup } from './sign-in-popup';

export type ServiceDescription = RouterOutputs['views']['credentials']['services'][number];
export type ServiceRef = ServiceDescription['ref'];
type DescribedField = ServiceDescription['fields'][number];

export interface CredentialFormProps {
  open: boolean;
  onClose: () => void;
  /** Start on this service's form rather than the picker. */
  initial?: ServiceRef;
  /** Reconnect, replace the key of, or edit this credential. */
  changing?: { id: string; name: string; service: ServiceDescription };
  /** A credential was created or changed, by this id. */
  onSaved?: (id: string) => void;
  /** The form is the dialog's only choice, so its back arrow closes the dialog rather than opening the services picker. */
  backCloses?: boolean;
  /** Field values the form opens with, by field name: an MCP server's own page fills its address. */
  prefill?: Record<string, string>;
}

const LABEL = 'mb-1 block text-[12px] font-medium text-gray-600';
const INPUT =
  'w-full rounded-md border border-gray-200 px-3 py-2 text-[13px] focus:border-gray-400 focus:outline-none disabled:bg-gray-50 disabled:text-gray-500';
const HELP = 'mt-1 text-[11px] text-gray-400';

function refKey(ref: ServiceRef): string {
  switch (ref.kind) {
    case 'type':
      return `type:${ref.type}`;
    case 'module':
      return `module:${ref.adapterType}:${ref.declaredCredential}`;
    default: {
      const unreachable: never = ref;
      return unreachable;
    }
  }
}

function howWord(how: ServiceDescription['how']): string {
  switch (how) {
    case 'sign-in':
      return 'Sign in';
    case 'key':
      return 'Key';
    case 'made-by-listen-fire':
      return 'Made for you';
    case 'shared-bot':
      return 'Shared bot';
    case 'built-in':
      return 'Built in';
    default: {
      const unreachable: never = how;
      return unreachable;
    }
  }
}

export function ServicePicker({
  services,
  onPick,
}: {
  services: ServiceDescription[];
  onPick: (service: ServiceDescription) => void;
}) {
  return (
    <div className="grid max-h-[70vh] grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2 overflow-y-auto p-5">
      {services.map((service) => (
        <button
          key={refKey(service.ref)}
          type="button"
          onClick={() => onPick(service)}
          className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-[9px] border border-gray-100 px-2.5 py-2 text-left transition-colors hover:border-gray-300"
        >
          <IconTile icon={service.icon} />
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-medium text-gray-900">{service.system}</span>
            <span className="mt-px flex items-center gap-1 text-[11px] text-gray-400">
              <HowIcon how={service.how} />
              {howWord(service.how)}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

function Guide({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;
  if (lines.length === 1) return <p className="text-[12px] leading-relaxed text-gray-500">{lines[0]}</p>;
  return (
    <ol className="list-decimal space-y-1 pl-4 text-[12px] leading-relaxed text-gray-500">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ol>
  );
}

function inputType(field: DescribedField): 'password' | 'url' | 'text' {
  if (field.secret) return 'password';
  switch (field.kind) {
    case 'url':
      return 'url';
    case 'text':
      return 'text';
    default: {
      const unreachable: never = field.kind;
      return unreachable;
    }
  }
}

function FieldInput({
  field,
  value,
  onChange,
  changing,
  locked,
}: {
  field: DescribedField;
  value: string;
  onChange: (value: string) => void;
  changing: boolean;
  locked: boolean;
}) {
  const id = `credential-field-${field.name}`;
  // A secret is never sent back to the page, so a change leaves it as stored unless one is typed.
  const placeholder = field.secret && changing ? 'Unchanged' : field.placeholder;
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {field.label}
        {field.optional && <span className="font-normal text-gray-400"> (optional)</span>}
      </label>
      <input
        id={id}
        type={inputType(field)}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={locked}
        placeholder={placeholder}
        autoComplete={field.secret ? 'new-password' : 'off'}
        className={`${INPUT} ${field.secret ? 'font-mono' : ''}`}
      />
      {field.help !== undefined && <p className={HELP}>{field.help}</p>}
    </div>
  );
}

/** The name the form starts with: a changed credential's own, which never
 *  changes, else the service's default, one a program can import. */
export function startingName(input: { service: ServiceDescription; changing: CredentialFormProps['changing'] }): string {
  return input.changing?.name ?? input.service.defaultName;
}

/**
 * The field values a save sends. A new credential sends what was filled in.
 * A change sends only what was typed (R15): a secret left blank keeps its
 * stored value, so it is not sent; a field that is not secret, emptied, is
 * sent empty, which clears it.
 */
export function fieldsToSend(input: {
  fields: readonly DescribedField[];
  edits: Readonly<Record<string, string>>;
  changing: boolean;
}): Record<string, string> {
  return Object.fromEntries(
    input.fields.flatMap((field) => {
      const edit = input.edits[field.name]?.trim();
      if (edit === undefined) return [];
      if (edit === '' && (!input.changing || field.secret)) return [];
      return [[field.name, edit]];
    }),
  );
}

export interface ServiceFormViewProps {
  service: ServiceDescription;
  changing: boolean;
  name: string;
  onName: (name: string) => void;
  fieldValue: (fieldName: string) => string;
  onValue: (fieldName: string, value: string) => void;
  /** The service's pasted alternative is chosen over signing in. */
  pasting: boolean;
  onPasting: (pasting: boolean) => void;
  /** Who may use it: asked only of a new credential. */
  useField: ReactNode;
  busy: boolean;
  error: string | null;
  /** Whether the form's one action (Save, or the sign-in) can go ahead. */
  canSave: boolean;
  onSave: () => void;
  onSignIn: () => void;
  onCancel: () => void;
  onBack?: () => void;
  /** An MCP address that opens the server by itself, held back until the person confirms it. */
  addressWarning?: { onGoAhead: () => void; onCancel: () => void };
}

/** What one service's form shows, from its description alone. */
export function ServiceFormView(props: ServiceFormViewProps) {
  const { service, changing, pasting, busy } = props;
  const signingIn = service.how === 'sign-in' && !pasting;
  const fields = pasting ? (service.alternative?.fields ?? []) : service.fields;
  const guide = pasting ? (service.alternative?.guide ?? []) : service.guide;
  // The team's shared bot is named by the server, one per team.
  const named = service.how !== 'shared-bot';
  // An address is asked about once and then saved as asked: while that answer is awaited or
  // waiting for a yes, the fields cannot change under it.
  const fieldsLocked = busy || props.addressWarning !== undefined;

  return (
    <>
      <div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto p-5">
        <div className="flex items-center gap-3">
          {props.onBack !== undefined && (
            <Button type="button" size="sm" onClick={props.onBack} aria-label="Services">
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
          )}
          <IconTile icon={service.icon} />
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-semibold text-gray-900">{service.system}</span>
            <span className="flex items-center gap-1 text-[11px] text-gray-400">
              <HowIcon how={service.how} />
              {howWord(service.how)}
            </span>
          </span>
        </div>

        {service.alternative !== undefined && (
          <div className="flex gap-1.5" role="group">
            <Button type="button" size="sm" variant={pasting ? 'secondary' : 'primary'} aria-pressed={!pasting} onClick={() => props.onPasting(false)}>
              Sign in
            </Button>
            <Button type="button" size="sm" variant={pasting ? 'primary' : 'secondary'} aria-pressed={pasting} onClick={() => props.onPasting(true)}>
              {service.alternative.fields.map((field) => field.label).join(', ')}
            </Button>
          </div>
        )}

        <Guide lines={guide} />

        {named && (
          <div>
            <label htmlFor="credential-name" className={LABEL}>
              Name
            </label>
            <input
              id="credential-name"
              type="text"
              value={props.name}
              onChange={(event) => props.onName(event.target.value)}
              disabled={changing}
              autoComplete="off"
              className={`${INPUT} font-mono`}
            />
          </div>
        )}

        {fields.map((field) => (
          <FieldInput
            key={field.name}
            field={field}
            value={props.fieldValue(field.name)}
            onChange={(value) => props.onValue(field.name, value)}
            changing={changing}
            locked={fieldsLocked}
          />
        ))}

        {!changing && <div className="border-t border-gray-100 pt-3">{props.useField}</div>}

        {signingIn && (
          <Button type="button" variant="primary" className="justify-center" disabled={!props.canSave || busy} onClick={props.onSignIn}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogIn className="h-3.5 w-3.5" />}
            Sign in with {service.system}
          </Button>
        )}

        {props.error !== null && <p className="text-[12px] text-red-600">{props.error}</p>}
      </div>

      {props.addressWarning !== undefined ? (
        // In the footer, outside the scrolling body, so the question stands beside its answers however long the form is.
        <div className="flex flex-col gap-3 border-t border-gray-100 px-5 py-3.5">
          <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[12px] leading-relaxed text-amber-900">
            This address opens the server without any key, so a key may be inside it. Everyone on the team will see this address. Save it anyway?
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" onClick={props.addressWarning.onCancel}>
              Cancel
            </Button>
            <Button type="button" size="sm" variant="primary" disabled={busy} onClick={props.addressWarning.onGoAhead}>
              Save anyway
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex justify-end gap-2 border-t border-gray-100 px-5 py-3.5">
          <Button type="button" size="sm" onClick={props.onCancel}>
            Cancel
          </Button>
          {!signingIn && (
            <Button type="button" size="sm" variant="primary" disabled={!props.canSave || busy} onClick={props.onSave}>
              Save
            </Button>
          )}
        </div>
      )}
    </>
  );
}

type Entry = RouterInputs['views']['credentials']['create']['entry'];

/** One service's form, wired to the server. */
function ServiceForm({
  service,
  changing,
  onBack,
  onClose,
  onSaved,
  prefill,
}: {
  service: ServiceDescription;
  changing: CredentialFormProps['changing'];
  onBack: (() => void) | undefined;
  onClose: () => void;
  onSaved: ((id: string) => void) | undefined;
  prefill: CredentialFormProps['prefill'];
}) {
  const utils = trpc.useUtils();
  const create = trpc.views.credentials.create.useMutation();
  const change = trpc.views.credentials.change.useMutation();
  const startSignIn = trpc.views.credentials.startSignIn.useMutation();
  const connectTelegramTeam = trpc.views.connections.connectTelegramTeam.useMutation();
  const probeMcpAddress = trpc.views.adapters.probeMcpAddress.useMutation();
  // A change shows what is stored in the fields that are not secret.
  const stored = trpc.views.credentials.detail.useQuery({ id: changing?.id ?? '' }, { enabled: changing !== undefined });
  const { use, field: useField } = useConnectionUseChoice({ enabled: changing === undefined });

  const [name, setName] = useState(startingName({ service, changing }));
  const [edits, setEdits] = useState<Record<string, string>>(prefill ?? {});
  const [pasting, setPasting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set while an MCP address that opens the server by itself waits for the person's yes.
  const [heldEntry, setHeldEntry] = useState<Entry | null>(null);
  // Closing the form gives up on a sign-in still in its window.
  const live = useRef(true);
  const pending = useRef<SignInPopup | null>(null);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      pending.current?.cancel();
    };
  }, []);

  const storedValues = new Map(
    (stored.data?.fields ?? []).flatMap((field) => (field.secret || field.value === null ? [] : [[field.name, field.value]])),
  );
  const fieldValue = (fieldName: string) => edits[fieldName] ?? (changing === undefined ? '' : (storedValues.get(fieldName) ?? ''));
  const fields = pasting ? (service.alternative?.fields ?? []) : service.fields;

  const sent = fieldsToSend({ fields, edits, changing: changing !== undefined });
  const missing = fields.some((field) => !field.optional && sent[field.name] === undefined);

  const ready = (() => {
    // A reconnect may sign in again with nothing typed; anything else changes only what was typed.
    if (changing !== undefined) return service.how === 'sign-in' && !pasting ? true : Object.keys(sent).length > 0;
    if (use === null) return false;
    if (service.how !== 'shared-bot' && name.trim() === '') return false;
    return !missing;
  })();

  const finish = async (id: string | null) => {
    await Promise.all([
      utils.views.credentials.list.invalidate(),
      utils.views.credentials.getCredentials.invalidate(),
      utils.views.adapters.list.invalidate(),
      changing === undefined ? undefined : utils.views.credentials.detail.invalidate({ id: changing.id }),
    ]);
    if (!live.current) return;
    if (id !== null) onSaved?.(id);
    onClose();
  };

  const running = (work: () => Promise<void>) => async () => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn't save this credential. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const saveEntry = async (entry: Entry) => {
    if (changing !== undefined) {
      await change.mutateAsync({ id: changing.id, entry });
      return finish(changing.id);
    }
    if (use === null) return;
    const { id } = await create.mutateAsync({ service: service.ref, name: name.trim(), use, entry });
    return finish(id);
  };

  const connectTeamBot = async () => {
    if (use === null) return;
    const first = await connectTelegramTeam.mutateAsync({ use });
    let answer = first;
    if (!first.ok) {
      const next = telegramStepAfter(first.reason);
      switch (next.step) {
        case 'connect_without_use':
          answer = await connectTelegramTeam.mutateAsync(undefined);
          break;
        case 'say':
          setError(next.sentence);
          return;
        // Asked already: the form asks who may use it before anything is sent.
        case 'ask_use':
          return;
        default: {
          const unreachable: never = next;
          return unreachable;
        }
      }
    }
    if (!answer.ok) {
      setError("Couldn't connect the team bot. Please try again.");
      return;
    }
    return finish(answer.id);
  };

  const signIn = async () => {
    // Opened in the click itself, before anything is awaited, or a browser may block it.
    const popup = openSignInPopup();
    pending.current = popup;
    const { ref } = service;
    const typed = Object.keys(sent).length > 0 ? { fields: sent } : {};
    // A module's sign-in stores the credential when it completes, so it is
    // named, and who may use it said, before it starts.
    const result = await runSignIn(popup, async () => {
      if (changing !== undefined) return startSignIn.mutateAsync({ replaces: changing.id, ...typed });
      if (ref.kind === 'type') return startSignIn.mutateAsync({ service: ref });
      if (use === null) return null;
      return startSignIn.mutateAsync({ service: ref, name: name.trim(), use, ...typed });
    });
    pending.current = null;
    // Closed meanwhile: whatever the sign-in obtained is left unclaimed.
    if (result === null || !live.current) return;
    switch (result.kind) {
      case 'unavailable':
        setError(`Signing in to ${service.system} is not set up on this server.`);
        return;
      case 'claim':
        return saveEntry({ kind: 'claim', claimToken: result.claimToken });
      // A module's sign-in stored the credential itself.
      case 'connected':
        return finish(changing?.id ?? null);
      case 'refused':
        setError(result.message);
        return;
      default: {
        const unreachable: never = result;
        return unreachable;
      }
    }
  };

  const askAddress = async (url: string): Promise<McpProbeAnswer> => {
    try {
      const { opensWithoutSignIn } = await probeMcpAddress.mutateAsync({ url });
      return { ok: true, opensWithoutSignIn };
    } catch (cause) {
      return { ok: false, message: cause instanceof Error ? cause.message : "Couldn't check this address. Please try again." };
    }
  };

  // A new or changed MCP address is asked once, with no key, before it is stored.
  const saveMcp = async (entry: Entry) => {
    const step = stepAfterMcpProbe(await askAddress(sent.url ?? ''));
    switch (step.next) {
      case 'save':
        return saveEntry(entry);
      case 'warn':
        setHeldEntry(entry);
        return;
      case 'refuse':
        setError(step.message);
        return;
      default: {
        const unreachable: never = step;
        return unreachable;
      }
    }
  };

  const isMcp = service.ref.kind === 'type' && String(service.ref.type) === 'MCP';

  const save = async () => {
    switch (service.how) {
      case 'key':
        return isMcp && shouldProbeMcpSave({ isNew: changing === undefined, typedAddress: sent.url, storedAddress: storedValues.get('url') })
          ? saveMcp({ kind: 'fields', values: sent })
          : saveEntry({ kind: 'fields', values: sent });
      case 'sign-in':
        return pasting ? saveEntry({ kind: 'fields', values: sent }) : signIn();
      case 'made-by-listen-fire':
        return saveEntry({ kind: 'fields', values: sent });
      case 'shared-bot':
        return connectTeamBot();
      // Never offered: a built-in channel has no credential to make.
      case 'built-in':
        return;
      default: {
        const unreachable: never = service.how;
        return unreachable;
      }
    }
  };

  return (
    <ServiceFormView
      service={service}
      changing={changing !== undefined}
      name={name}
      onName={setName}
      fieldValue={fieldValue}
      onValue={(fieldName, value) => {
        setHeldEntry(null);
        setEdits((was) => ({ ...was, [fieldName]: value }));
      }}
      pasting={pasting}
      onPasting={setPasting}
      useField={useField}
      busy={busy}
      error={error}
      canSave={ready}
      onSave={running(save)}
      onSignIn={running(signIn)}
      onCancel={onClose}
      {...(heldEntry !== null
        ? {
            addressWarning: {
              onGoAhead: running(async () => {
                setHeldEntry(null);
                await saveEntry(heldEntry);
              }),
              onCancel: () => setHeldEntry(null),
            },
          }
        : {})}
      {...(onBack !== undefined ? { onBack } : {})}
    />
  );
}

// Mounted only while the modal is open, so every opening starts afresh, on
// the service it was asked for or on the picker.
function FormBody({ onClose, initial, changing, onSaved, backCloses, prefill }: Omit<CredentialFormProps, 'open'>) {
  const services = trpc.views.credentials.services.useQuery(undefined, { enabled: changing === undefined });
  const [picked, setPicked] = useState<string | null>(initial === undefined ? null : refKey(initial));
  const service = changing?.service ?? services.data?.find((offered) => refKey(offered.ref) === picked);

  if (service !== undefined) {
    return (
      <ServiceForm
        key={refKey(service.ref)}
        service={service}
        changing={changing}
        onBack={changing !== undefined ? undefined : backCloses === true ? onClose : () => setPicked(null)}
        onClose={onClose}
        onSaved={onSaved}
        prefill={initial !== undefined && refKey(service.ref) === refKey(initial) ? prefill : undefined}
      />
    );
  }
  if (services.data === undefined) {
    return (
      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2 p-5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[60px] animate-pulse rounded-[9px] bg-gray-50" />
        ))}
      </div>
    );
  }
  return <ServicePicker services={services.data} onPick={(offered) => setPicked(refKey(offered.ref))} />;
}

export function CredentialForm(props: CredentialFormProps) {
  return (
    <Modal isOpen={props.open} onClose={props.onClose} title={props.changing?.name ?? 'New credential'} wide>
      <FormBody {...props} />
    </Modal>
  );
}
