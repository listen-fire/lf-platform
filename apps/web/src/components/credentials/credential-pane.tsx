'use client';

// The detail pane wired to the server: it reads one credential (or built-in
// channel) and opens what its buttons ask for. The views it renders are pure;
// the sections that read the server themselves are handed to them here.

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { trpc } from '@/lib/trpc';
import { Button } from '@/components/ui';
import { Modal } from '@/components/ontology/modal';
import { AccessPanel } from '@/components/access/access-panel';
import { ConnectionDeliveries } from '@/components/integrations/connection-deliveries';
import { eventCountLine, firedLine } from '@/components/integrations/delivery-lines';
import { CONNECTABLE_CREDENTIAL_TYPES, IntegrationModal } from '@/components/integrations/integration-modal';

import {
  BuiltInDetailView,
  CredentialDetailView,
  PaneBody,
  type BuiltInDetail,
  type CredentialAction,
  type CredentialDetail,
} from './credential-detail';
import { Row, SkeletonPane } from './detail-sections';
import { DeleteCredentialDialog } from './delete-credential-dialog';
import { GoogleSheetsSection } from './google-sheets-section';
import { TelegramSection } from './telegram-section';

const RECENT = 2;

function deliveryTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function RecentEvents({ connectionId, name }: { connectionId: string; name: string }) {
  // The same query the full list reads, so expanding it fetches nothing new.
  const { data } = trpc.views.connections.deliveries.useQuery({ id: connectionId });
  const [all, setAll] = useState(false);
  const latest = (data ?? []).slice(0, RECENT);

  return (
    <>
      <Row
        label="Recent events"
        end={
          <Button type="button" size="sm" aria-expanded={all} onClick={() => setAll((was) => !was)}>
            All events
          </Button>
        }
      >
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {data !== undefined && latest.length === 0 && <span className="text-gray-400">None</span>}
          {latest.map((delivery) => (
            <div key={delivery.deliveryId} className="flex min-w-0 gap-2.5 text-[12px] text-gray-600">
              <span className="w-[96px] shrink-0 text-gray-400">{deliveryTime(String(delivery.receivedAt))}</span>
              <span className="min-w-0 truncate">
                {eventCountLine(delivery.eventCount)} · {firedLine(delivery.fired)}
              </span>
            </div>
          ))}
        </div>
      </Row>
      {all && (
        <div className="px-3.5 pb-3">
          <ConnectionDeliveries connectionId={connectionId} name={name} />
        </div>
      )}
    </>
  );
}

export function PaneMessage({ text }: { text: string }) {
  return (
    <PaneBody>
      <p className="text-gray-400">{text}</p>
    </PaneBody>
  );
}

// Until the new credential form lands, Reconnect, Replace key and Edit open
// today's integration modal, which knows the built-in service types only.
function modalTarget(detail: CredentialDetail): { id: string; name: string; type: string } | null {
  if (!('serviceType' in detail.icon) || !CONNECTABLE_CREDENTIAL_TYPES.has(detail.icon.serviceType)) return null;
  return { id: detail.id, name: detail.name, type: detail.icon.serviceType };
}

export function CredentialPane({ id }: { id: string }) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const { data: detail, error } = trpc.views.credentials.detail.useQuery({ id });
  const [changing, setChanging] = useState<{ id: string; name: string; type: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [changingUse, setChangingUse] = useState(false);

  if (error) return <PaneMessage text={error.data?.code === 'NOT_FOUND' ? 'Not found' : "Couldn't load this credential"} />;
  if (detail === undefined) return <SkeletonPane />;

  const refresh = () => {
    void utils.views.credentials.list.invalidate();
    void utils.views.credentials.detail.invalidate({ id });
  };

  const onAction = (action: CredentialAction) => {
    switch (action) {
      case 'reconnect':
      case 'replace-key':
      case 'edit':
        setChanging(modalTarget(detail));
        return;
      case 'delete':
        setDeleting(true);
        return;
      // Sections of the pane, not buttons that open something.
      case 'manage-sheets':
      case 'link-telegram':
        return;
      default: {
        const unreachable: never = action;
        return unreachable;
      }
    }
  };

  return (
    <>
      <CredentialDetailView
        detail={detail}
        onAction={onAction}
        onChangeUse={() => setChangingUse(true)}
        live={{
          telegram: detail.telegram && <TelegramSection telegram={detail.telegram} />,
          sheets: detail.actions.includes('manage-sheets') && <GoogleSheetsSection credentialsId={detail.id} />,
          events: <RecentEvents connectionId={detail.id} name={detail.name} />,
        }}
      />
      <IntegrationModal
        isOpen={changing !== null}
        onClose={() => {
          setChanging(null);
          refresh();
        }}
        existing={changing ?? undefined}
      />
      <DeleteCredentialDialog
        credential={deleting ? detail : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => router.push('/credentials')}
      />
      <Modal
        isOpen={changingUse}
        onClose={() => {
          setChangingUse(false);
          refresh();
        }}
        title={`Who may use ${detail.name}`}
      >
        <div className="p-5">{changingUse && <AccessPanel thing="connection" id={detail.id} />}</div>
      </Modal>
    </>
  );
}

export function BuiltInPane({ channel }: { channel: BuiltInDetail['channel'] }) {
  const { data, error } = trpc.views.credentials.builtInDetail.useQuery({ channel });
  if (error) return <PaneMessage text="Couldn't load this channel" />;
  if (data === undefined) return <SkeletonPane />;
  return <BuiltInDetailView detail={data} />;
}
