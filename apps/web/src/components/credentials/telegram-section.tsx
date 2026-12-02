'use client';

// The team's shared Telegram bot, and the viewer's own link to it. Linking is
// two gestures behind one button: connect the team to the shared bot
// (`connectTelegramTeam`, idempotent, and the only step that may ask who may
// use the connection it creates), then mint this person's one-time
// `t.me/<bot>?start=<token>` link (`connectTelegram`). Pressing Start in
// Telegram completes the bind server-side, so messages they send reach the
// system as them.

import { useState } from 'react';
import { Link as LinkIcon, Loader2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

import { trpc } from '@/lib/trpc';
import { Button } from '@/components/ui';
import { telegramStepAfter } from '@/components/access/connection-refusal';
import { useConnectionUseChoice } from '@/components/access/creation';
import type { Grantee } from '@/components/access/grantees';

import { Card, CopyButton, Dot, Row } from './detail-sections';
import type { CredentialDetail } from './credential-detail';

type Telegram = NonNullable<CredentialDetail['telegram']>;

function expiryTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function TelegramSection({ telegram }: { telegram: Telegram }) {
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  // The server says whether connecting creates the team's connection; only then is who may use it asked.
  const [asking, setAsking] = useState(false);
  const { use, field: useField, reset: resetUse } = useConnectionUseChoice({ enabled: asking });
  const [error, setError] = useState<string | null>(null);
  const [making, setMaking] = useState(false);

  const utils = trpc.useUtils();
  const { mutateAsync: connectTelegram } = trpc.views.connections.connectTelegram.useMutation();
  const { mutateAsync: connectTelegramTeam } = trpc.views.connections.connectTelegramTeam.useMutation();

  const connect = async (chosenUse: Grantee[] | undefined) => {
    setError(null);
    setMaking(true);
    try {
      const connected = await connectTelegramTeam(chosenUse === undefined ? undefined : { use: chosenUse });
      if (!connected.ok) {
        const next = telegramStepAfter(connected.reason);
        switch (next.step) {
          case 'ask_use':
            setAsking(true);
            return;
          case 'connect_without_use':
            setAsking(false);
            resetUse();
            await connect(undefined);
            return;
          case 'say':
            setError(next.sentence);
            return;
          default: {
            const unreachable: never = next;
            return unreachable;
          }
        }
      }
      setAsking(false);
      resetUse();
      void utils.views.credentials.list.invalidate();
      void utils.views.credentials.detail.invalidate();
      const res = await connectTelegram();
      setLink({ url: res.url, expiresAt: String(res.expiresAt) });
    } catch (e) {
      setError(
        e instanceof Error && /not configured/i.test(e.message)
          ? "Telegram linking isn't set up for this workspace yet."
          : "Couldn't create a Telegram link. Please try again.",
      );
    } finally {
      setMaking(false);
    }
  };

  const linked = telegram.yourAccount !== null;

  return (
    <Card>
      <Row label="Team bot">
        {telegram.teamBotConnected ? (
          <>
            <Dot tone="green" /> Connected
          </>
        ) : (
          <>
            <Dot tone="amber" /> Not connected
          </>
        )}
      </Row>
      <Row
        label="Your account"
        end={
          <Button
            type="button"
            size="sm"
            onClick={() => void connect(asking && use !== null ? use : undefined)}
            disabled={making || (asking && use === null)}
          >
            {making ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LinkIcon className="h-3.5 w-3.5" />}
            {linked || link !== null ? 'Relink' : 'Link'}
          </Button>
        }
      >
        {telegram.yourAccount ?? <span className="text-gray-400">None</span>}
      </Row>
      {asking && (
        <Row label="May use it">
          <div className="w-full" data-testid="telegram-use-choice">
            {useField}
          </div>
        </Row>
      )}
      {link !== null && (
        <>
          <Row label="Link" end={<CopyButton text={link.url} />}>
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 truncate text-primary underline decoration-primary/30 hover:decoration-primary"
            >
              {link.url}
            </a>
          </Row>
          <Row label="Expires">{expiryTime(link.expiresAt)}</Row>
          <Row label="QR code">
            <div className="max-w-full rounded-lg border border-gray-200 bg-white p-2">
              <QRCodeSVG value={link.url} size={176} level="M" style={{ display: 'block', maxWidth: '100%', height: 'auto' }} />
            </div>
          </Row>
        </>
      )}
      {error && (
        <Row label="">
          <span className="text-[12px] text-red-600">{error}</span>
        </Row>
      )}
    </Card>
  );
}
