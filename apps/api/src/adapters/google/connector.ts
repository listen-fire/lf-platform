import { z } from 'zod';
import { Request, Response } from 'express';

import { GoogleConnector } from './interface';
import { logger } from 'movement-engine/public/log';
import { storePendingCredentials } from '../../lib/pendingCredentials';
import { getFlowUserId } from '../../lib/oauthFlows';
import { resolveOAuthCallbackRedirect } from '../../lib/oauthCallbackRedirect';
import { GoogleAuthClient, googleCredsParser } from './authClient';
import { GoogleSheetsApiClient, TableInfo } from '../googleSheets/apiClient';

const driveAboutSchema = z.object({ user: z.object({ emailAddress: z.string().min(1) }) });

/** Whose Google account just signed in, asked of Drive with the fresh token:
 *  `about.get` is open to the `drive.file` scope the connect already holds, so
 *  no wider consent is needed. A failure only costs the label, never the connect. */
async function signedInAccountEmail(accessToken: string): Promise<string | undefined> {
  try {
    const response = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {
      headers: { Authorization: `Bearer ${accessToken}` },
      // The sign-in window waits on this; a stalled answer costs the label, not the connect.
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      logger.warn(`[GOOGLE] Could not read the signed-in account: Drive answered ${response.status}`);
      return undefined;
    }
    const about = driveAboutSchema.safeParse(await response.json());
    if (!about.success) {
      logger.warn('[GOOGLE] Could not read the signed-in account: unexpected Drive answer');
      return undefined;
    }
    return about.data.user.emailAddress;
  } catch (error) {
    logger.warn(`[GOOGLE] Could not read the signed-in account: ${error instanceof Error ? error.message : 'request failed'}`);
    return undefined;
  }
}

class GoogleAppAdapter implements GoogleConnector {
  authClient: GoogleAuthClient;

  constructor({ authClient }: { authClient: GoogleAuthClient }) {
    this.authClient = authClient;
  }

  async handleCallback(req: Request, res: Response): Promise<void> {
    const state = req.query.state;
    if (typeof state !== 'string') {
      res.status(401).send('Invalid state parameter');
      return;
    }

    if (req.query.error) {
      logger.error({ error: req.query.error });
      res.status(401).send('Error authorizing Google connection');
      return;
    }

    const code = req.query.code as string;

    try {
      const userId = getFlowUserId(state);
      if (!userId) {
        res.status(401).send('Unknown OAuth flow');
        return;
      }
      const tokenResult = await this.authClient.codeToToken({ state, code });
      const accountEmail = await signedInAccountEmail(tokenResult.accessToken);
      const claimToken = await storePendingCredentials(
        accountEmail === undefined ? tokenResult : { ...tokenResult, accountEmail },
        userId,
      );

      res.redirect(
        resolveOAuthCallbackRedirect({ state, claimToken, callbackUrl: this.authClient.callbackUrl }),
      );
    } catch (e) {
      logger.error(e);
      res.status(401).end();
    }
  }

  async generateInstallUrl(): Promise<string> {
    return this.authClient.generateInstallUrl();
  }

  async listSheets({
    spreadsheetId,
    id,
    credentials,
  }: {
    spreadsheetId: string;
    id: string;
    credentials: z.infer<typeof googleCredsParser>;
  }): Promise<{ name: string; id: number }[]> {
    const sheetsApiClient = new GoogleSheetsApiClient(id, credentials);
    const sheets = await sheetsApiClient.listSheets({ spreadsheetId });
    return sheets.map((sheet: { title: string; sheetId: number }) => ({
      name: sheet.title,
      id: sheet.sheetId,
    }));
  }

  async listTables({
    spreadsheetId,
    id,
    credentials,
  }: {
    spreadsheetId: string;
    id: string;
    credentials: z.infer<typeof googleCredsParser>;
  }): Promise<TableInfo[]> {
    const sheetsApiClient = new GoogleSheetsApiClient(id, credentials);
    return sheetsApiClient.listTables({ spreadsheetId });
  }
}

export { GoogleAppAdapter };
