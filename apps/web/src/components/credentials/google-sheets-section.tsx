'use client';

// The spreadsheets a Google Drive credential can reach. Under the `drive.file`
// scope this is the only way to add, list or remove them; the granted set
// feeds the Sheets adapter's catalog.

import { useCallback, useState } from 'react';
import { Loader2, Plus, Sheet, X } from 'lucide-react';

import { trpc } from '@/lib/trpc';
import { Button } from '@/components/ui';
import { openDriveSpreadsheetPicker } from '@/components/movements/connect-actions/google-drive-picker';

import { Card, Row } from './detail-sections';

export function GoogleSheetsSection({ credentialsId }: { credentialsId: string }) {
  const utils = trpc.useUtils();
  const ref = { credentialsId };
  const grants = trpc.views.googleSheets.listGrants.useQuery(ref);
  const grant = trpc.views.googleSheets.grant.useMutation();
  const revoke = trpc.views.googleSheets.revoke.useMutation();
  const [picking, setPicking] = useState(false);
  const [removeFailed, setRemoveFailed] = useState(false);

  const invalidate = () => utils.views.googleSheets.listGrants.invalidate(ref);

  const addSheet = useCallback(async () => {
    setPicking(true);
    try {
      const token = await utils.client.views.googleSheets.pickerToken.query(ref);
      const picked = await openDriveSpreadsheetPicker(token);
      for (const sheet of picked) {
        await grant.mutateAsync({ credentialsId, spreadsheetId: sheet.id, name: sheet.name });
      }
      if (picked.length > 0) await invalidate();
    } catch (err) {
      console.error('Failed to connect a Google Sheet:', err);
    } finally {
      setPicking(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [credentialsId]);

  const removeSheet = useCallback(
    async (spreadsheetId: string) => {
      setRemoveFailed(false);
      try {
        await revoke.mutateAsync({ credentialsId, spreadsheetId });
        await invalidate();
      } catch {
        setRemoveFailed(true);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [credentialsId],
  );

  const sheetLabel = (
    <>
      <Sheet className="h-3.5 w-3.5" /> Sheet
    </>
  );

  return (
    <Card>
      {grants.isLoading ? (
        <Row label={sheetLabel}>
          <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" />
        </Row>
      ) : (
        (grants.data ?? []).map((g) => (
          <Row
            key={g.spreadsheetId}
            label={sheetLabel}
            end={
              <Button
                type="button"
                size="sm"
                aria-label="Remove"
                title="Remove"
                className="!px-1.5"
                onClick={() => void removeSheet(g.spreadsheetId)}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            }
          >
            <span className="min-w-0 truncate">{g.name ?? g.spreadsheetId}</span>
          </Row>
        ))
      )}
      {removeFailed && (
        <Row label="">
          <span className="text-[12px] text-red-600">Couldn&apos;t remove this sheet. Please try again.</span>
        </Row>
      )}
      <Row
        label=""
        end={
          <Button type="button" size="sm" onClick={() => void addSheet()} disabled={picking}>
            {picking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Add a sheet
          </Button>
        }
      />
    </Card>
  );
}
