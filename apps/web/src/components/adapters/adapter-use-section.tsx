'use client';

// "Use it": the line an automation writes to use the adapter. The credential
// the line names is a menu rather than text, since picking another changes
// both the line and what the rest of the page describes.

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { Check, ChevronDown, Plug, Plus } from 'lucide-react';

import { CopyButton } from '@/components/credentials/detail-sections';

import type { ConnectLine } from './adapter-items';
import { Section } from './adapter-section';

type Credential = { id: string; name: string };

const LINE = 'min-w-0 max-w-full whitespace-pre-wrap rounded-lg bg-gray-50 px-3 py-2 font-mono text-[13px] leading-relaxed [overflow-wrap:anywhere] @[460px]:text-[14px]';
const ITEM = 'flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-[14px] hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:outline-none';

/** The menu's items in order, so the arrow keys can move between them. */
function menuItems(menu: HTMLElement | null): HTMLElement[] {
  if (menu === null) return [];
  return Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitemradio"], [role="menuitem"]'));
}

function moveFocus(menu: HTMLElement | null, key: string): boolean {
  const items = menuItems(menu);
  if (items.length === 0) return false;
  const at = items.findIndex((item) => item === document.activeElement);
  const next = (() => {
    switch (key) {
      case 'ArrowDown':
        return at < 0 ? 0 : (at + 1) % items.length;
      case 'ArrowUp':
        return at < 0 ? items.length - 1 : (at - 1 + items.length) % items.length;
      case 'Home':
        return 0;
      case 'End':
        return items.length - 1;
      default:
        return null;
    }
  })();
  if (next === null) return false;
  items[next]?.focus();
  return true;
}

/** The list the credential button opens: the credentials the reader may use, then "Add credential" when they may add one. */
export function CredentialMenuList({
  credentials,
  pickedId,
  onPick,
  onAdd,
}: {
  credentials: Credential[];
  pickedId: string;
  onPick: (id: string) => void;
  onAdd?: () => void;
}) {
  return (
    <>
      {credentials.map((credential) => {
        const picked = credential.id === pickedId;
        return (
          <button
            key={credential.id}
            type="button"
            role="menuitemradio"
            aria-checked={picked}
            title={credential.name}
            onClick={() => onPick(credential.id)}
            className={`${ITEM} justify-between text-gray-900 ${picked ? 'bg-gray-50' : ''}`}
          >
            <span className="min-w-0 truncate font-mono text-[13px]">{credential.name}</span>
            {picked && <Check className="h-3.5 w-3.5 shrink-0 text-primary-700" strokeWidth={2.5} aria-hidden />}
          </button>
        );
      })}
      {onAdd !== undefined && (
        <>
          <span role="separator" className="mx-0.5 my-1 block h-px bg-gray-100" />
          <button type="button" role="menuitem" onClick={onAdd} className={`${ITEM} font-medium text-primary-700`}>
            <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden />
            Add credential
          </button>
        </>
      )}
    </>
  );
}

/**
 * The picked credential's name, as a button that opens the menu. The menu
 * hangs under the button, moved left as far as it must be to stay inside the
 * line's row, so on a phone it never runs off the screen's edge.
 */
function CredentialMenu({
  credentials,
  picked,
  onPick,
  onAdd,
}: {
  credentials: Credential[];
  picked: Credential;
  onPick: (id: string) => void;
  onAdd?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLSpanElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    menuItems(menuRef.current)
      .find((item) => item.getAttribute('aria-checked') === 'true')
      ?.focus();
    function onPointerDown(e: MouseEvent) {
      if (!(e.target instanceof Node) || wrapRef.current?.contains(e.target)) return;
      setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // The menu's width is known only once it is drawn, so it is placed after, unseen until then.
  useEffect(() => {
    if (!open) {
      setPlace(null);
      return;
    }
    function placeMenu() {
      const menu = menuRef.current;
      const button = buttonRef.current;
      const row = menu?.offsetParent;
      if (menu === null || button === null || !(row instanceof HTMLElement)) return;
      const within = row.getBoundingClientRect();
      const under = button.getBoundingClientRect();
      setPlace({ left: Math.max(0, Math.min(under.left - within.left, within.width - menu.offsetWidth)), top: under.bottom - within.top + 4 });
    }
    placeMenu();
    window.addEventListener('resize', placeMenu);
    return () => window.removeEventListener('resize', placeMenu);
  }, [open]);

  const onMenuKeyDown = (e: ReactKeyboardEvent) => {
    if (moveFocus(menuRef.current, e.key)) e.preventDefault();
    if (e.key !== 'Tab') return;
    // The focused item is about to unmount: hand focus back to the button rather than to the page.
    e.preventDefault();
    close();
  };

  return (
    <span ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Credential: ${picked.name}`}
        title={picked.name}
        onClick={() => setOpen((was) => !was)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown') return;
          e.preventDefault();
          setOpen(true);
        }}
        className="inline-flex max-w-full cursor-pointer items-center gap-1 rounded bg-primary-50 px-1.5 align-baseline text-primary-700 hover:bg-primary-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <span className="min-w-0 truncate">{picked.name}</span>
        <ChevronDown className="h-3 w-3 shrink-0" strokeWidth={3} aria-hidden />
      </button>
      {open && (
        <span
          ref={menuRef}
          role="menu"
          aria-label="Credential"
          onKeyDown={onMenuKeyDown}
          style={place === null ? { left: 0, top: '100%', opacity: 0 } : place}
          className="absolute z-20 flex w-max min-w-[220px] max-w-[min(320px,calc(100vw-32px))] flex-col whitespace-normal rounded-[10px] border border-gray-200 bg-white p-1.5 font-sans shadow-lg"
        >
          <CredentialMenuList
            credentials={credentials}
            pickedId={picked.id}
            onPick={(id) => {
              close();
              onPick(id);
            }}
            onAdd={
              onAdd === undefined
                ? undefined
                : () => {
                    close();
                    onAdd();
                  }
            }
          />
        </span>
      )}
    </span>
  );
}

function NamedCredential({
  name,
  credentials,
  picked,
  onPick,
  onAdd,
}: {
  name: string;
  credentials: Credential[];
  picked: Credential | null;
  onPick?: (id: string) => void;
  onAdd?: () => void;
}) {
  // One credential and no way to add another: a menu would offer nothing to choose.
  if (picked === null || onPick === undefined || (credentials.length === 1 && onAdd === undefined)) return <span>{name}</span>;
  return <CredentialMenu credentials={credentials} picked={picked} onPick={onPick} onAdd={onAdd} />;
}

function LineWithCopy({ copy, children }: { copy: string | null; children: ReactNode }) {
  return (
    <div className="relative flex min-w-0 flex-wrap items-center gap-2">
      <div className={`${LINE} ${copy === null ? 'text-gray-500' : 'text-gray-900'}`}>{children}</div>
      {copy !== null && <CopyButton text={copy} />}
    </div>
  );
}

/**
 * `credentials` are those the reader may use, oldest first; `picked` is the
 * one the line names. `onAddCredential` is absent when the reader can't add one.
 */
export function UseSection({
  line,
  listenExample,
  credentials,
  picked,
  onPickCredential,
  onAddCredential,
}: {
  line: ConnectLine | null;
  listenExample: string | null;
  credentials: Credential[];
  picked: Credential | null;
  onPickCredential?: (id: string) => void;
  onAddCredential?: () => void;
}) {
  if (line === null) {
    if (listenExample === null) return null;
    return (
      <Section icon={Plug} title="Use it">
        <LineWithCopy copy={listenExample}>{listenExample}</LineWithCopy>
      </Section>
    );
  }
  return (
    <Section icon={Plug} title="Use it">
      {(() => {
        switch (line.kind) {
          case 'plain':
            return <LineWithCopy copy={line.text}>{line.text}</LineWithCopy>;
          case 'named':
            return (
              <LineWithCopy copy={line.text}>
                {line.head}
                <NamedCredential name={line.name} credentials={credentials} picked={picked} onPick={onPickCredential} onAdd={onAddCredential} />
              </LineWithCopy>
            );
          case 'missing':
            return (
              <LineWithCopy copy={null}>
                {line.head}
                {onAddCredential === undefined ? (
                  <span>&lt;credential&gt;</span>
                ) : (
                  <button
                    type="button"
                    onClick={onAddCredential}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-dashed border-primary-600 bg-white px-1.5 align-baseline text-primary-700 hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <Plus className="h-3 w-3 shrink-0" strokeWidth={3} aria-hidden />
                    Add credential
                  </button>
                )}
              </LineWithCopy>
            );
          default: {
            const unreachable: never = line;
            return unreachable;
          }
        }
      })()}
    </Section>
  );
}
