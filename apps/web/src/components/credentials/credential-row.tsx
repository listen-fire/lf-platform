import Link from 'next/link';
import { KeyRound, Layers, Link as LinkIcon, Lock, PenLine, Sparkles, User, Users as UsersIcon } from 'lucide-react';

import { ServiceIcon } from '@/components/service-icon';

import { setByName, type BuiltInRowFacts, type ConnectHow, type CredentialRowFacts, type ListItem, type Users } from './list-filter';

const SMALL_ICON = 'h-3 w-3 shrink-0';

function HowIcon({ how }: { how: ConnectHow }) {
  switch (how) {
    case 'sign-in':
    case 'shared-bot':
      return <LinkIcon className={SMALL_ICON} />;
    case 'key':
      return <KeyRound className={SMALL_ICON} />;
    case 'made-by-listen-fire':
      return <Sparkles className={SMALL_ICON} />;
    case 'built-in':
      return <Layers className={SMALL_ICON} />;
    default: {
      const unreachable: never = how;
      return unreachable;
    }
  }
}

function UsersIndicator({ users }: { users: Users }) {
  const base = 'inline-flex shrink-0 items-center gap-1 text-[11px]';
  switch (users.kind) {
    case 'team':
      return (
        <span className={`${base} text-gray-500`}>
          <UsersIcon className="h-3 w-3" /> Team
        </span>
      );
    case 'only-you':
      return (
        <span className={`${base} text-amber-700`}>
          <User className="h-3 w-3" /> Only you
        </span>
      );
    case 'people':
      return (
        <span className={`${base} min-w-0 max-w-[45%] text-gray-500`}>
          <UsersIcon className="h-3 w-3 shrink-0" /> <span className="truncate">{users.names.join(', ')}</span>
        </span>
      );
    case 'not-you':
      return (
        <span className={`${base} text-gray-500`}>
          <Lock className="h-3 w-3" /> Not you
        </span>
      );
    default: {
      const unreachable: never = users;
      return unreachable;
    }
  }
}

export function builtInIconType(channel: BuiltInRowFacts['channel']): string {
  switch (channel) {
    case 'email':
      return 'EMAIL';
    case 'whatsapp':
      return 'WHATSAPP';
    default: {
      const unreachable: never = channel;
      return unreachable;
    }
  }
}

const TILE_SIZES = {
  row: { tile: 'h-[42px] w-[42px] rounded-[10px] text-[15px]', icon: 'h-5 w-5' },
  header: {
    tile: 'h-[38px] w-[38px] rounded-[11px] text-[16px] min-[720px]:h-12 min-[720px]:w-12 min-[720px]:text-[19px]',
    icon: 'h-6 w-6',
  },
} as const;

export function IconTile({ icon, size = 'row' }: { icon: CredentialRowFacts['icon']; size?: keyof typeof TILE_SIZES }) {
  const { tile, icon: iconClass } = TILE_SIZES[size];
  return (
    <div className={`flex shrink-0 items-center justify-center self-center bg-gray-100 font-bold text-gray-600 ${tile}`}>
      {'serviceType' in icon ? <ServiceIcon type={icon.serviceType} className={iconClass} /> : icon.letter}
    </div>
  );
}

// "14 Nov". UTC so the date a row shows does not depend on the viewer's zone.
function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function CredentialRow({ item, selected, href }: { item: ListItem; selected: boolean; href: string }) {
  const facts = item.facts;
  const locked = facts.users.kind === 'not-you';
  const name = item.kind === 'credential' ? item.facts.name : item.facts.channel;
  const icon: CredentialRowFacts['icon'] =
    item.kind === 'credential' ? item.facts.icon : { serviceType: builtInIconType(item.facts.channel) };

  return (
    <Link
      href={href}
      aria-current={selected ? 'true' : undefined}
      className={`mx-1.5 my-px flex gap-3 rounded-lg px-3 py-[9px] transition-colors ${
        selected ? 'bg-primary-50' : 'hover:bg-gray-50'
      }`}
    >
      <IconTile icon={icon} />
      <div className="min-w-0 flex-1 text-[12px]">
        <div className="flex items-center gap-1.5">
          <span
            className={`min-w-0 flex-1 truncate font-mono text-[13px] font-medium ${locked ? 'text-gray-400' : 'text-gray-900'}`}
          >
            {name}
          </span>
          <UsersIndicator users={facts.users} />
        </div>
        <div className="mt-0.5 flex items-center gap-[5px] whitespace-nowrap text-gray-500">
          <span className={`min-w-0 max-w-[50%] truncate ${locked ? 'text-gray-400' : 'text-gray-700'}`}>{facts.system}</span>
          {facts.identity !== null && <span className="text-gray-400">·</span>}
          <HowIcon how={facts.how} />
          {facts.identity !== null && <span className="min-w-0 truncate">{facts.identity}</span>}
        </div>
        <div className="mt-0.5 flex items-center gap-[5px] whitespace-nowrap text-gray-400">
          {item.kind === 'credential' ? (
            <>
              <PenLine className={SMALL_ICON} />
              <span className="min-w-0 truncate">
                {setByName(item.facts)} · {shortDate(item.facts.setAt)}
              </span>
            </>
          ) : (
            <>
              <Layers className={SMALL_ICON} />
              <span>Built in</span>
            </>
          )}
        </div>
      </div>
    </Link>
  );
}
