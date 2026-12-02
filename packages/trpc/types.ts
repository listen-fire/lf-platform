import * as zod from 'zod';
import { Arrival } from 'engine-contracts';
import { CapturedWrite } from 'movement-engine/public/adapter';
import * as _prisma_client_runtime_library from '@prisma/client/runtime/library';
import { StepFacts } from '@listen-fire/bpmn';
import { CatalogSnapshot, InstanceSchema, LanguageVersion, Diagnostic } from 'movement-lang';
import { FieldType } from 'legacy-lang';
import * as movement_lang_index from 'movement-lang/index';
import * as _trpc_server_observable from '@trpc/server/observable';
import { AskState } from '@listen-fire/ask';
import * as engine_contracts_adapter from 'engine-contracts/adapter';
import * as engine_contracts_catalog from 'engine-contracts/catalog';
import * as _prisma_client from '@prisma/client';
import * as _trpc_server from '@trpc/server';
import * as _trpc_server_dist_error_formatter from '@trpc/server/dist/error/formatter';
import * as _trpc_server_rpc from '@trpc/server/rpc';
import { WebSocketServer } from 'ws';

/** Represents the enum automations.ExternalServiceType */
export const enum ExternalServiceType {
    SLACK = "SLACK",
    AFFINITY = "AFFINITY",
    ATTIO = "ATTIO",
    PIPEDRIVE = "PIPEDRIVE",
    MAILGUN = "MAILGUN",
    TWILIO = "TWILIO",
    AIRTABLE = "AIRTABLE",
    GOOGLE = "GOOGLE",
    GOOGLE_GMAIL = "GOOGLE_GMAIL",
    DROPBOX = "DROPBOX",
    SLACK_QUERY = "SLACK_QUERY",
    GRANOLA = "GRANOLA",
    NATIVE_VALUATIONS = "NATIVE_VALUATIONS",
    NATIVE_KNOWLEDGE = "NATIVE_KNOWLEDGE",
    TELEGRAM = "TELEGRAM",
    REMOTE = "REMOTE",
    EVERTRACE = "EVERTRACE",
    DEALROOM = "DEALROOM",
    MCP = "MCP"
}

/** Identifier type for automations.external_service_credentials */
export type ExternalServiceCredentialsId = string & {
    __brand: 'automations.external_service_credentials';
};

/** Identifier type for automations.webhook_subscription */
export type WebhookSubscriptionId = string & {
    __brand: 'automations.webhook_subscription';
};

/** `code_sent`: a code is on its way and the link is verified only once it
 *  comes back. `linked`: the link is verified already (the deployment trusts a
 *  signed-in user's claim) and there is no code to ask for. */
export type StartOutcome = {
    ok: true;
    outcome: 'code_sent';
    expiresAt: Date;
} | {
    ok: true;
    outcome: 'linked';
} | {
    ok: false;
    reason: 'cooldown' | 'too_many_sends' | 'number_taken';
};
export type ConfirmOutcome = {
    ok: true;
} | {
    ok: false;
    reason: 'no_active_code' | 'expired' | 'too_many_attempts' | 'invalid_code' | 'no_code_needed';
};

/** Represents the enum valuations.CurrencyIsoCode */
export const enum CurrencyIsoCode {
    CHF = "CHF",
    EUR = "EUR",
    GBP = "GBP",
    NOK = "NOK",
    SEK = "SEK",
    USD = "USD",
    DKK = "DKK"
}

export interface GroupKeyEntity {
    id: string | null;
    name: string | null;
}
export interface ValuationGroupKey {
    company?: GroupKeyEntity;
    investment?: GroupKeyEntity;
    investingEntity?: GroupKeyEntity;
    round?: GroupKeyEntity;
    degree?: number;
    asset?: {
        id: string;
        name: string;
        type: string;
    };
    /** Null on cash lots: a fact has no live exposure. */
    trackedEntity?: GroupKeyEntity | null;
}
export interface ValuationQueryRow {
    groupKey: ValuationGroupKey;
    /** Σ cash out, each lot at the rate on the day it moved. Positive. */
    cashPaid: number;
    /** Σ cash in, each lot at the rate on the day it moved. */
    cashReceived: number;
    /** Σ held positions at the latest price on or before the analysis date,
     *  converted at that date's rate. */
    heldValue: number;
    lotCount: number;
}
export interface ValuationQueryResult {
    currency: CurrencyIsoCode;
    asOfDate: Date;
    rows: ValuationQueryRow[];
    /** Assets we could not value. A missing price is reported, never counted as
     *  zero — an unpriced holding is an unknown, not an empty one. */
    warnings: string[];
}

/** Identifier type for core.team */
export type TeamId = string & {
    __brand: 'core.team';
};

/** Identifier type for core.user */
export type UserId = string & {
    __brand: 'core.user';
};

/** Identifier type for core.user_email */
export type UserEmailId = string & {
    __brand: 'core.user_email';
};

/** Identifier type for core.team_invite */
export type TeamInviteId = string & {
    __brand: 'core.team_invite';
};

declare const TEAM_ENGINES: readonly ["platform", "lf"];
export type TeamEngine = (typeof TEAM_ENGINES)[number];

export interface TeamEngineSwitch {
    engine: TeamEngine;
    /** Whether this call changed the setting (false: it already was `engine`). */
    changed: boolean;
    /** What the vendor registrations could not do, one line each. Empty when
     *  every webhook was registered or removed as the engine requires. */
    notes: string[];
}

/** What the judge makes of the event for one listen, in words a person reads. */
export type ExplainedVerdict = 'fires' | 'does_not_fire' | 'cannot_tell' | 'not_heard';
export interface ExplainedListen {
    automationId: string;
    automationName: string;
    /** The listen, as listArrivals names it. */
    listen: string;
    verdict: ExplainedVerdict;
    /** The first term of the filter that failed, as the filter is normalised from the program (a host function by its catalog key). */
    firstFailed?: string;
    /** Why, when the term alone does not say. */
    reason?: string;
    /** Whether the host was asked to judge it; the answers are as of the question. */
    hostAnswers: {
        used: false;
    } | {
        used: true;
        asOf: string;
        note: string;
    };
}
export interface ExplainedArrival {
    ok: true;
    deliveryId: string;
    arrivalIndex: number;
    /** The edge the event arrived on; absent when no listen is readable to the asker, so nothing read the event. */
    edge?: string;
    listens: ExplainedListen[];
}
export type ExplainArrivalResult = ExplainedArrival | {
    ok: false;
    errors: string[];
};

export type ShownKept = {
    kind: 'request';
    method: string;
    path: string;
    query: string;
    headers: Record<string, string>;
    /** The body as text when it is UTF-8, else base64. */
    body: string;
    bodyEncoding: 'utf8' | 'base64';
    /** The arrivals it brought, by receipt key. */
    arrivalIds: string[];
} | {
    /** What a poll or a door read itself: there was no request to keep. */
    kind: 'page';
    adapter: string;
    credential: string | null;
    arrivals: Arrival[];
};
export type ShownRequest = {
    outcome: 'refused';
    reason: string;
} | {
    outcome: 'shown';
    deliveryId: string;
    receivedAt: Date;
    source: string;
    replayOf: string | null;
    kept: ShownKept;
};

/** What a replay did, said in lines a person reads. */
export type ReplayOutcome = 
/** It could not be replayed at all: no such listen or delivery, or no
 *  request kept. Nothing was judged. */
{
    outcome: 'refused';
    reason: string;
} | {
    outcome: 'replayed';
    /** The runs it queued (their `fire_event` rows run them). */
    runIds: string[];
    /** The replay's own delivery, when it queued a run. */
    replayDeliveryId: string | null;
    /** The attempt the listen's facts were kept as. */
    attempt: number;
    /** Whether the listen still cannot judge an arrival it brought. */
    stillUndecided: boolean;
    lines: string[];
};

/** One would-be write the movement produced under dry-run — the
 *  `CapturedWrite` currency, surfaced verbatim to the UI. */
export type MovementTestRunWrite = CapturedWrite;
export type MovementTestRunResult = {
    ok: true;
    /** The synthetic inbound payload we made up — shown to the author so
     *  they can see what the run was fed (the source-side event). */
    event: Record<string, unknown>;
    /** Would-create / would-update / would-link intents, in program order. */
    writes: MovementTestRunWrite[];
    /** Honest gaps surfaced while assembling the run (catalog notes). */
    notes: string[];
} | {
    ok: false;
    error: string;
};

/**
 * Plain-English status derivation for an automation (automations.trigger +
 * its bound TGs). Shared between the home dashboard (U3) and the
 * automation list/detail (U4) so both surfaces agree on the badge
 * colour and label.
 *
 * Status pill is the user-facing summary of "is this thing working?"
 * per principle 3 of the 2026-05-29 redesign. The set is fixed:
 *
 *   - **live**         — at least one bound TG body has roots AND the
 *                        last run wasn't an error (or there have been
 *                        no errors in the lookback window).
 *   - **setting_up**   — at least one bound TG body is empty/placeholder
 *                        OR no runs ever AND the trigger was created
 *                        recently. The Setup or Translation agent owes
 *                        the user a next step.
 *   - **error**        — the most recent run errored. The user needs to
 *                        know.
 *   - **paused**       — explicit pause flag. Reserved for when we add
 *                        one; today nothing returns this.
 *
 * The thresholds below are intentionally generous; this is a triage
 * heuristic, not a SLA. Edge cases (a trigger that was live yesterday
 * but had a transient error this morning) fall into `error` — the
 * user surfaces the recent error and can investigate.
 *
 */
export type AutomationStatus = 'live' | 'setting_up' | 'paused' | 'error';

export type TriggerRunMode = 'off' | 'dry_run' | 'live';

export interface MovementRunNowFailure {
    ok: false;
    errors: string[];
}
export interface MovementRunAsyncDispatched {
    ok: true;
    runId: string;
    status: 'running';
    movementName: string;
}
export type MovementRunAsyncResult = MovementRunAsyncDispatched | MovementRunNowFailure;
export interface RunWithEventStarted {
    ok: true;
    /** One run for each listen of the automation the arrival came on. */
    runIds: string[];
    movementName: string;
}
export interface MovementRunStatus {
    runId: string;
    /** 'running' | 'parked' (waiting on a human ask) | 'success' | 'partial' | 'failed'. */
    status: string;
    /** Total writes the firing applied across its steps. */
    recordCount: number;
    /** The run rehearsed: its writes were captured, not committed. */
    dryRun: boolean;
    /** Per-step errors (terminal aggregate); empty on a clean run. */
    errors: Array<{
        tgId?: string;
        nodeId?: string | null;
        message: string;
    }>;
    startedAt: string;
    /** Set once the run reaches a terminal SUCCESS/partial state. */
    finishedAt: string | null;
    /** Set once the run FAILED. */
    failedAt: string | null;
    failureReason: string | null;
    /** Model-call cost this run incurred, in USD to 4 decimal places — 0 when
     *  it made no model calls. Rolled up from `llm_usage`. */
    costUsd: number;
    /** How many model calls this run made. */
    modelCalls: number;
    /** Present while the run is PAUSED at its cost limit (status stays
     *  'parked'): why, what it spent against the limit, and the limit. Resume it
     *  with `resumeRun`. */
    paused?: {
        reason: string;
        spentUsd: number;
        capUsd: number;
        pausedAt: string;
    };
}
/** One write the firing applied (or rehearsed) — the concrete record landed
 *  in a target system, with the FINAL field values it sent. */
export interface MovementRunWrite {
    /** The movement binding / node this write came from. */
    binding: string;
    /** `${adapter}:${recordType}` — where the record landed. */
    target: string;
    /**
     * What this write did: `create` (record minted), `update` (at least one
     * field sent), `attach` (nothing but the parent association sent — a
     * matched record whose own fields were unchanged), `noop` (nothing sent
     * at all), or `link` / `unlink` / `delete` for the standalone statements.
     * `match` is a record a `match` FOUND: listed so a reader sees what the run
     * resolved to, never written and never counted as a write.
     */
    action: string;
    /** Whether this write actually landed in the target system. False when it
     *  was REHEARSED — the target instance was constructed `dry_run: true`, or
     *  the whole run was a rehearsal — so the effect was captured, not
     *  committed. A live run can still capture a `dry_run` instance's write. */
    committed: boolean;
    externalId?: string;
    /** The edge, for a standalone link/unlink. */
    link?: unknown;
    /** The parent record(s) this write hangs off + the connecting edge —
     *  a linked/tuple write's structural attachment. Absent for root writes. */
    parents?: unknown;
    /** What the TARGET SYSTEM did about those parents: `made` (the record was
     *  not attached and now is) or `already` (it was). Absent for a root write,
     *  and for runs recorded before the systems were asked. `parents` is what
     *  the author wrote; this is what the system did about it. */
    association?: 'made' | 'already';
    /** The resolved field values sent to the adapter (post no-op suppression) —
     *  every `?:` outcome and enum coercion already applied. */
    values: Record<string, unknown>;
    /** Per-field origin (extraction site / prior write) when captured. */
    provenance?: unknown;
}

export type TriggerListItem = {
    id: string;
    name: string;
    kind: string;
    kindLabel: string;
    configSummary: string;
    boundTgCount: number;
    createdAt: Date;
    updatedAt: Date;
};
/**
 * A source a user can start a manual automation from — surfaced in the
 * "Create automation" modal's source picker. `connected` is false when
 * the adapter needs a credential the team hasn't authorised yet; such
 * sources still appear (flagged "connect first") so the picker shows the
 * full menu of what the system supports.
 */
export type CreatableSource = {
    adapterType: string;
    name: string;
    /** Uppercase trigger kind the created `automations.trigger.kind` takes. */
    triggerKind: string;
    needsConnection: boolean;
    connected: boolean;
};
export type TriggerDetail = {
    id: string;
    name: string;
    kind: string;
    kindLabel: string;
    config: unknown;
    credentialsId: string | null;
    provisionedBySetupAgent: boolean;
    createdAt: Date;
    updatedAt: Date;
    /**
     * Retired with the TG storage layer (kill-tg phase 6). Schema types
     * and bound TGs no longer exist; both are kept on the shape (always
     * empty) so the web detail page stays type-stable.
     */
    schemaTypes: Array<{
        id: string;
        name: string;
    }>;
    entries: Array<never>;
};
export interface AutomationRecentEvent {
    id: string;
    status: string;
    startedAt: Date;
    completedAt: Date | null;
    failedAt: Date | null;
    failureReason: string | null;
    /** Total records written across the firing's steps. */
    nodesWritten: number;
    /** True when the firing ran in dry-run mode — it captured writes but
     *  committed nothing. The activity feed badges it as a preview. */
    dryRun: boolean;
    summary: string;
}
export interface AutomationDetail {
    id: string;
    name: string;
    kind: string;
    kindLabel: string;
    summarySentence: string;
    status: AutomationStatus;
    statusLabel: string;
    /** Why the automation is in this status (mainly for "Setting up" /
     *  "Error"); null when the status is self-explanatory. */
    statusDetail: string | null;
    /** Per-automation liveness, READ-ONLY: dry_run (runs but captures writes
     *  instead of committing) or live, both derived from the movement text on
     *  every save. `off` still appears on rows that predate the operator-pause
     *  removal; nothing can set it any more. */
    runMode: TriggerRunMode;
    /** Set when the loop guard has paused this automation (distinct from the
     *  retired run_mode 'off'). The UI offers a "Resume" control and shows why
     *  the guard stepped in. Null when not safety-paused. */
    guardPaused: {
        pausedAt: string;
        reason: string | null;
        signal: string | null;
    } | null;
    /** The orchestration program tree was retired with the TG storage layer
     *  (kill-tg phase 6). Movement-derived triggers render via the movement
     *  link, so this is always null; kept on the shape for web type-stability. */
    program: null;
    /** The trigger's incoming feed (adapter + credentials), used by the
     *  branch editor to resolve condition fields. */
    triggerSource: {
        adapterKind: string;
        credentialsId: string | null;
    };
    /** The source's credential binding. `requiredCredentialType` is null when
     *  the source needs no connection (the UI hides the control then).
     *  Otherwise the UI shows the bound credential (or "not connected") and
     *  lets the user pick from `options` (the connections of that type the caller
     *  may use). `bound` is true when the source has a connection at all; the id
     *  and name are null when the caller may not use the one it has. */
    connection: {
        requiredCredentialType: ExternalServiceType | null;
        bound: boolean;
        credentialsId: string | null;
        credentialName: string | null;
        options: Array<{
            id: string;
            name: string;
        }>;
    };
    /** When the trigger is a listener compiled from a movement script, the
     *  movement it belongs to — the detail page links there instead of
     *  offering the orchestration editor. Null for hand-built automations. */
    movement: {
        id: string;
        name: string;
    } | null;
    recentEvents: AutomationRecentEvent[];
}

/** Represents the enum valuations.LegalEntityType */
export const enum LegalEntityType {
    COMPANY = "COMPANY",
    ESOP = "ESOP",
    FUND = "FUND",
    NATURAL_PERSON = "NATURAL_PERSON",
    PORTFOLIO_COMPANY = "PORTFOLIO_COMPANY",
    SPV = "SPV"
}

/** Represents the enum valuations.CompanyLegalStatus */
export const enum CompanyLegalStatus {
    ACTIVE = "ACTIVE",
    INACTIVE = "INACTIVE",
    DISSOLVED = "DISSOLVED"
}

/** Identifier type for valuations.legal_entity */
export type LegalEntityId = string & {
    __brand: 'valuations.legal_entity';
};

/** Identifier type for valuations.funding_changelog */
export type FundingChangelogId = string & {
    __brand: 'valuations.funding_changelog';
};

/** Represents the enum valuations.EquityRoundType */
export const enum EquityRoundType {
    PRE_PRE_SEED = "PRE_PRE_SEED",
    PRE_SEED = "PRE_SEED",
    SEED = "SEED",
    SEED_EXT = "SEED_EXT",
    SERIES_A = "SERIES_A",
    SERIES_A_EXT = "SERIES_A_EXT",
    SERIES_A2 = "SERIES_A2",
    SERIES_B = "SERIES_B",
    SERIES_B_EXT = "SERIES_B_EXT",
    SERIES_C = "SERIES_C",
    SERIES_C_EXT = "SERIES_C_EXT",
    SERIES_D = "SERIES_D",
    SERIES_E = "SERIES_E",
    SERIES_F = "SERIES_F",
    SERIES_G = "SERIES_G",
    SERIES_H = "SERIES_H",
    SERIES_I = "SERIES_I",
    SERIES_J = "SERIES_J",
    UNKNOWN = "UNKNOWN"
}

/** Represents the enum valuations.ConvertibleType */
export const enum ConvertibleType {
    ASA = "ASA",
    BSA_AIR = "BSA_AIR",
    CONVERTIBLE_NOTE = "CONVERTIBLE_NOTE",
    LOAN = "LOAN",
    POST_MONEY_SAFE = "POST_MONEY_SAFE",
    PRE_MONEY_SAFE = "PRE_MONEY_SAFE",
    SAFT = "SAFT",
    SEEDFAST = "SEEDFAST",
    SEEDNOTE = "SEEDNOTE",
    SLIP = "SLIP"
}

export type InvestingEntityId = string & {
    __brand: 'InvestingEntityId';
};
export type InvestingEntityName = string & {
    __brand: 'InvestingEntityName';
};
export type InvestingEntityKey = `${InvestingEntityId}:${InvestingEntityName}`;
export type AssetId$1 = string & {
    __brand: 'valuations.asset';
};
export type InvesteeEntityId = string & {
    __brand: 'InvesteeEntityId';
};
export type InvesteeEntityName = string & {
    __brand: 'InvesteeEntityName';
};
export type InvesteeEntityKey = `${InvesteeEntityId}:${InvesteeEntityName}`;

export type Flow = {
    assetId: AssetId$1;
    assetName: string;
    assetType: string;
    numAssets: number;
};
export type TransactionFlow = {
    transactionId: string;
    investmentId: string | null;
    inflows: Array<Flow>;
    outflows: Array<Flow>;
};
export type TransactionFlowClassification = 'CASH_INVESTMENT' | 'NON_CASH_INVESTMENT' | 'ASSET_EXCHANGE_FOR_NEW_INVESTMENT' | 'ASSET_EXCHANGE' | 'ASSET_PURCHASE' | 'UNRELATED_ASSET_EXCHANGE' | 'ONE_WAY_TRANSACTION';

/** Represents the enum valuations.InvestmentRoundType */
export const enum InvestmentRoundType {
    EQUITY = "EQUITY",
    CONVERTIBLE = "CONVERTIBLE",
    OTHER = "OTHER"
}

/** Represents the enum valuations.EventType */
export const enum EventType {
    FOUNDER_EQUITY_SPLIT = "FOUNDER_EQUITY_SPLIT",
    INVESTMENT_ROUND = "INVESTMENT_ROUND",
    SHARE_SPLIT = "SHARE_SPLIT",
    SHARE_REVERSE_SPLIT = "SHARE_REVERSE_SPLIT",
    SECONDARY_SALE = "SECONDARY_SALE",
    DISTRIBUTION = "DISTRIBUTION",
    DIVIDEND = "DIVIDEND",
    MARKDOWN = "MARKDOWN",
    FUND_DISTRIBUTION = "FUND_DISTRIBUTION",
    FUND_CLOSE = "FUND_CLOSE",
    SHARE_PRICE = "SHARE_PRICE",
    LIQUIDATION = "LIQUIDATION"
}

export type ProcessMessage = {
    level: 'info' | 'debug' | 'trace';
    timestamp: string;
} & ({
    type: 'text';
    content: string;
} | {
    type: 'header';
    content: string;
} | {
    type: 'table';
    content: TableContent;
});
export interface TableContent {
    headers: string[];
    rows: (string | number)[][];
}

export type ClassifiedTransactionFlow = TransactionFlow & {
    date: Date;
    eventId: string | null;
    convertedToId: string | null;
    dueToRightsFromAssetId: string | null;
    investingEntityKey: InvestingEntityKey;
    investeeEntityKey: InvesteeEntityKey;
    classification: TransactionFlowClassification;
};

/** Identifier type for valuations.note */
export type NoteId = string & {
    __brand: 'valuations.note';
};

/** Represents the enum valuations.PriceType */
export const enum PriceType {
    FROM_PRICED_ROUND = "FROM_PRICED_ROUND",
    FROM_ASSET_HOLDER = "FROM_ASSET_HOLDER",
    CONVERSION = "CONVERSION"
}

/** Represents the enum valuations.AssetType */
export const enum AssetType {
    CONVERTIBLE = "CONVERTIBLE",
    CURRENCY = "CURRENCY",
    EMPLOYEE_STOCK_OPTIONS = "EMPLOYEE_STOCK_OPTIONS",
    EQUITY = "EQUITY",
    EQUITY_UNKNOWN_SHARES = "EQUITY_UNKNOWN_SHARES",
    LP_INTEREST_POINT = "LP_INTEREST_POINT",
    SPV_INTEREST_POINT = "SPV_INTEREST_POINT",
    UNKNOWN = "UNKNOWN",
    FUND_OUTSTANDING_COMMITMENT = "FUND_OUTSTANDING_COMMITMENT",
    ACCRUED_INCOME = "ACCRUED_INCOME"
}

/** Represents the enum valuations.ValuationType */
export const enum ValuationType {
    PRE_MONEY = "PRE_MONEY",
    POST_MONEY = "POST_MONEY"
}

/** Identifier type for valuations.event */
export type EventId = string & {
    __brand: 'valuations.event';
};

/** Identifier type for valuations.asset */
export type AssetId = string & {
    __brand: 'valuations.asset';
};

/** Identifier type for valuations.price */
export type PriceId = string & {
    __brand: 'valuations.price';
};

/** Identifier type for valuations.investment */
export type InvestmentId = string & {
    __brand: 'valuations.investment';
};

/** Identifier type for valuations.transaction */
export type TransactionId = string & {
    __brand: 'valuations.transaction';
};

/** Identifier type for valuations.asset_transfer */
export type AssetTransferId = string & {
    __brand: 'valuations.asset_transfer';
};

export interface Acquisition {
    investmentId: string;
    fund: {
        id: string;
        name: string;
    };
    acquiredCompany: {
        id: string;
        name: string;
        slug: string | null;
    };
    date: string;
    sharesReceived: {
        assetId: string;
        assetName: string;
        quantity: number;
    }[];
    /**
     * What the fund paid for the acquired company in total, in `currency`. The
     * engine keeps no cost per share, so this is not the cost of just the shares
     * handed over in this swap: it equals that only when the swap took the
     * fund's whole holding, which is the usual acquisition.
     */
    acquiredCompanyCost: number | null;
    /** Shares received at the latest price, in `currency`; null if any is unpriced. */
    valueNow: number | null;
    /** Cash paid alongside the shares, at the rate on the day it arrived; null if none. */
    cashReceived: number | null;
    /** (value now + cash received) / acquired company cost. */
    multiple: number | null;
    currency: CurrencyIsoCode;
}

export interface HoldingRow {
    fundId: string;
    fundName: string;
    assetId: string;
    assetName: string;
    assetType: string;
    numAssets: number;
}

export type InvestmentStatus = 'active' | 'realised';

export type PluginCatalogEntry = {
    /** Registry name the engine dispatches on (e.g. `vc-url-retrieval`). */
    pluginName: string;
    /** The name a movement imports: `import { <importName> } from plugins`. */
    importName: string;
    name: string;
    description: string;
    /** Plain-language account of what the plugin adds to the data it runs on. */
    contextAdditions: string;
    params: {
        name: string;
        required: boolean;
        description: string;
    }[];
};

/** Represents the enum public.OpsRunStatus */
export const enum OpsRunStatus {
    running = "running",
    parked = "parked",
    completed = "completed",
    failed = "failed"
}

/** Represents the enum public.OpsEventType */
export const enum OpsEventType {
    PORTFOLIO = "PORTFOLIO",
    DEALFLOW = "DEALFLOW",
    DIRECTORY = "DIRECTORY",
    LIVE_FEED = "LIVE_FEED",
    ONBOARDING = "ONBOARDING",
    SCHEDULED_COMMS = "SCHEDULED_COMMS",
    SUPPORT = "SUPPORT",
    SOCIAL = "SOCIAL",
    METRICS = "METRICS",
    OVI = "OVI",
    AUTOMATION = "AUTOMATION"
}

/** Represents the enum public.OpsSeverity */
export const enum OpsSeverity {
    info = "info",
    notable = "notable",
    warn = "warn",
    critical = "critical"
}

/** Identifier type for public.ops_event */
export type OpsEventId = string & {
    __brand: 'public.ops_event';
};

/** How an arrival reached one of a movement's listens: a run it started, an
 *  `Arrival Not Judged` fact (the listen could not tell), one the listen
 *  waits on (its host function could not be reached, or an earlier arrival
 *  waits), which its retry judges again, or a carried version's receipt that
 *  ran nothing (`does_not_fire`: its gate dropped it, or it failed before its
 *  run started), with the reason, as "why didn't this fire?" says one. */
export type MovementEventStatus = 'ran' | 'run_failed' | 'not_judged' | 'waiting_for_host' | 'does_not_fire';
export type MovementEventItem = {
    id: string;
    /** The lane (trigger name) of the listen it reached. */
    lane: string;
    /** The listen, and the kept delivery it came in: what a replay names. */
    triggerId: string;
    deliveryId: string | null;
    /** Which of the delivery's events it was, when that is known: what "Run with this event" names. */
    arrivalIndex: number | null;
    /** The module it came from. */
    adapterType: string;
    status: MovementEventStatus;
    failureReason: string | null;
    /** For a fact, which attempt (0 as delivered, one more per replay). */
    attempt: number | null;
    occurredAt: Date;
    createdAt: Date;
};

/**
 * What the server hands every mount of the diagram: the BPMN file drawn from
 * the checked program, and a fact sheet per drawn step keyed by its element
 * id. The browser only shows these; it never reads the program.
 */
export type DiagramValidity = 'valid' | 'unverified' | 'invalid';
export interface DiagramProblem {
    code: string;
    message: string;
    severity: 'error' | 'warning' | 'info';
    span: {
        start: {
            line: number;
            col: number;
        };
        end: {
            line: number;
            col: number;
        };
    };
}
export interface DiagramView {
    movement: {
        id: string;
        name: string;
        validity: DiagramValidity;
    };
    xml: string;
    steps: StepFacts[];
    rendererVersion: string;
}
/** `unreadable`: the program has an error, so nothing is drawn. `pinned`: it
 *  is written in a language release this renderer does not read, and is drawn
 *  once it is upgraded. */
export type DiagramResult = {
    ok: true;
    view: DiagramView;
} | {
    ok: false;
    reason: 'unreadable' | 'pinned';
    movement: {
        id: string;
        name: string;
    };
    problems: DiagramProblem[];
};

export interface WalkedProperty {
    type: FieldType;
    /** Resolved, never inferred by the reader: a field's `readable` defaults
     *  true, its `writable` is stated outright. */
    readable: boolean;
    writable: boolean;
    required: boolean;
    description?: string;
}
/**
 * A node as an edge's LANDING — everything it says about itself except its own
 * onward edges. The omission is the contract: an agent holds the landing's
 * fields, so it can author a write with no further call, while deciding to walk
 * further costs exactly one hop.
 *
 * ...unless the adapter judged describing it too expensive, in which case the
 * landing is a STUB: named, and saying so. An agent reading `stub: true` knows
 * the fields exist and cost one hop; it must never read a stub as a node that
 * happens to have no fields.
 *
 * Mirrors `EdgeTargetNode` on the adapter side.
 */
export type WalkedNodeShape = WalkedDescribedNode | WalkedStubNode;
export interface WalkedDescribedNode {
    name: string;
    description?: string;
    properties: Record<string, WalkedProperty>;
    /** What identifies one of these records: each entry is a combination of
     *  names (properties, or this node's own edges) that the source treats as
     *  unique — a `unique by` candidate. Absent when the source declares none.
     *  A rule naming anything this node cannot spell is left out rather than
     *  half-stated. */
    unique?: string[][];
    stub?: false;
}
/** Named, not described. `properties` is ABSENT rather than empty — an empty
 *  map would claim the node has no fields, which is a different (and false)
 *  statement from "we did not fetch them". */
export interface WalkedStubNode {
    name: string;
    description?: string;
    stub: true;
    /** What to do about it, in the agent's own terms. */
    hint: string;
}
export interface WalkedMember {
    name: string;
    /** The narrowing that reaches this member — echo it as a position. */
    position: string;
}
export interface WalkedEdge {
    name: string;
    description?: string;
    cardinality: 'one' | 'many';
    readable: boolean;
    writable: boolean;
    /** Present only when true: what lands on this edge is announced, so a
     *  listen can hear it (`listen to x-[:E]->`) and a run can wait on it
     *  (`await first(x-[:E]->)`). */
    listenable?: true;
    /** The landing's field that tells one arrival on this edge from another,
     *  where the adapter names one. */
    identity?: string;
    /** Present only when true: writing here performs an action and materialises
     *  nothing. */
    ephemeral?: true;
    /** The address that walks this edge. Absent when the adapter handed over no
     *  path — the edge is real, but reaching it is by name, not by walking. */
    position?: string;
    /** A polymorphic edge is ONE edge with MANY members (Airtable's bases). The
     *  members ride the edge because that is where the fact is true — which
     *  bases exist is a fact about the hop, not about the workspace. */
    members?: WalkedMember[];
    /** The fields a narrowing predicate may test, drawn from what the adapter
     *  labelled its members with. Without it the names are visible but there is
     *  no way to tell what to write a `WHERE` against. */
    narrowBy?: string[];
    /** What you land on. ABSENT means the target was not hydrated — a different
     *  fact from a landing with no properties, and the reason it is optional. */
    target?: WalkedNodeShape;
    /**
     * The types this ONE edge can land on, when the landing varies per record (an
     * Attio reference allowed on both People and Companies). There is no single
     * `target` to name, and that is the fact — not a missing hydration.
     *
     * Distinct from `members`, which are things you pick between with a `WHERE`
     * at authoring time. These are decided by the DATA: an automation traverses
     * the edge, gets a mixed set, and narrows with an `IS` test per record.
     */
    landsOn?: string[];
}
/** The node you asked about is ALWAYS described — you walked to it, so the
 *  fetch has already happened. Only an edge's target can be a stub. */
export interface WalkedNode extends WalkedDescribedNode {
    /** The address of THIS node — empty at the root. Every edge's address is
     *  built onto it. */
    position: string;
    edges: WalkedEdge[];
}

/** A referenced adapter this catalog could not type — so nothing schema-shaped
 *  about that instance was checked. */
export interface CatalogGap {
    adapter: string;
    detail: string;
}
export interface TeamCatalogSnapshot {
    snapshot: CatalogSnapshot;
    /** Honest gaps hit while assembling (untyped adapters, collisions, …). */
    notes: string[];
    /** Per remote-adapter-install connection status — 'needs-secret' when the
     *  install has no credential yet, 'connected' once its secret is provisioned.
     *  Agent-view only (NOT on the checker's `CatalogSnapshot`): construction is
     *  credential-free, so this is a connection fact, not a type-catalog fact. */
    remoteConnections?: Record<string, 'connected' | 'needs-secret'>;
    /**
     * Referenced adapters that could NOT be typed (introspection failed, or the
     * construction's credential didn't resolve) — the same structured signal
     * `movementCatalogForTeam` reports. Only populated for the source-aware form;
     * the skeleton introspects nothing, so it has nothing to fail at.
     *
     * The editor needs this to tell "this instance is untyped, so I am staying
     * silent about it" apart from "this instance is fine" — the two look
     * identical in the diagnostics, which is why it must be said out loud.
     */
    gaps?: CatalogGap[];
}
export interface DescribedInstance {
    /** Null when the pair can't be introspected — the instance stays
     *  untyped and the checker stays silent for it, by design. */
    schema: InstanceSchema | null;
    notes: string[];
    /**
     * THE WALK'S ANSWER: the node at the requested position (the root when none
     * was given) — what it is, its properties, and every edge leaving it, each
     * edge carrying what it lands on and the address that walks it.
     *
     * This is the shape the contract is converging on: one call, one shape at
     * every depth, and no second mechanism by which a type becomes known. It is
     * present only for adapters that walk (`edgesFrom`); while the rest are
     * Every adapter walks, so this is THE answer — there is no second view of
     * the same graph to disagree with.
     *
     */
    node?: WalkedNode;
    /** The adapter's user-facing one-liner (what it is, what connecting it does). */
    description?: string;
    /** Plain-language truth about what a listener on this adapter fires on —
     *  the agent grounds trigger claims in this rather than inventing them. */
    triggerExpectation?: string;
    /** Movement-authoring tips and caveats for the agent — adapter-specific
     *  guidance that helps it write correct movements. Not surfaced in any
     *  public or user-facing UI; for the authoring agent only. */
    authoringHints?: string;
    /** Who a movement over this system runs AS (the connecting account), and
     *  whose activity triggers a listener on it — derived from the manifest's
     *  credential + registered-actor facts, so the identity idiosyncrasy is
     *  carried by the manifest rather than hand-written prose. Absent for a
     *  system with neither axis (an intrinsic, or a manual/scheduled channel). */
    identity?: string;
    /** What Listen-Fire can and can't do with this system — read/write limits and
     *  whether it can be listened to — derived from its methods + triggers.
     *  Absent when there's nothing limiting to say. */
    capability?: string;
}

export interface AuthoringDiagnostic {
    code: string;
    message: string;
    severity: 'error' | 'warning' | 'info';
    /** 1-based line/col into the source. */
    line: number;
    col: number;
    endLine: number;
    endCol: number;
    /** The offending source line, verbatim — repair context without re-reading. */
    sourceLine: string;
    /** Marks a construct whose meaning changed between the pin and the version
     *  checked, on an upgrade check (the checker's `Diagnostic.upgrade`). */
    upgrade?: true;
    /** The exact rewrite that resolves it (also spelled out in `message`):
     *  replace each 1-based range with `text`; an empty range inserts. `safe`:
     *  it provably keeps the meaning, so an upgrade may apply it unasked. */
    fix?: {
        edits: AuthoringEdit[];
        safe?: true;
    };
}
export interface AuthoringEdit {
    line: number;
    col: number;
    endLine: number;
    endCol: number;
    text: string;
}
export interface MovementValidityAssessment {
    status: MovementValidityStatus;
    /** Structured `validity_reason`: `{ diagnostics }` for invalid,
     *  `{ gaps }` for unverified, `null` for valid. */
    reason: unknown;
}

/** Runtime validity of the CURRENT source against the adapters' CURRENT live
 *  shape. Null = never checked.
 *  See plans/2026-07-13-movement-validity-lifecycle. */
export type MovementValidityStatus = 'valid' | 'invalid' | 'unverified';
export interface MovementRow {
    id: string;
    teamId: string;
    name: string;
    source: string;
    description: string;
    triggerId: string | null;
    /** The version a new run pins (versioning D2/D3); null until the movement's
     *  first clean save mints one. */
    currentVersionId: string | null;
    /** Runtime validity — null until the first check. `validitySourceHash` is the
     *  `movementSourceHash` of the source the status describes; the status is
     *  trustworthy only while it matches the current `source` (version-match rule). */
    validityStatus: MovementValidityStatus | null;
    validityReason: unknown;
    validitySourceHash: string | null;
    validityCheckedAt: Date | null;
    validityConsentedAt: Date | null;
    /** The language version the last validity check ran under; null until the
     *  first check since versioning. */
    validityCheckedAgainst: LanguageVersion | null;
    /** The language version this movement is written against — stamped at first
     *  save, never moved by an edit. Validation and runs of it use this. */
    languageVersion: LanguageVersion;
    /** What stands between this movement and `upgradeCheckedAgainst`: the error
     *  and warning diagnostics validating it under that version found. Null =
     *  nothing recorded (never checked, or already on that version). */
    upgradeDiagnostics: AuthoringDiagnostic[] | null;
    upgradeCheckedAgainst: LanguageVersion | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface MovementFileFacets {
    /** `listen` statements — events fire this file. */
    listenerCount: number;
    /** The file declares a manual-channel listener — "Run now" works. */
    runnableOnDemand: boolean;
    /** Something invokes this file: listeners (the only invoker). */
    isAutomation: boolean;
    /** Movements marked `export` — importable by other files. */
    exportedMovementCount: number;
    /** Node declarations marked `export` — importable by other files. */
    exportedShapeCount: number;
    /** The file explicitly exports (≥1 `export` declaration). */
    isLibrary: boolean;
}
export interface MovementDependent {
    id: string;
    name: string;
    validityStatus: MovementValidityStatus | null;
}
export interface DependentCheckResult {
    id: string;
    name: string;
    /** Would this dependent's own save go live against the current state? */
    ok: boolean;
    /** Error-severity diagnostics found (0 when ok). */
    problemCount: number;
}

export type Thing = 'automation' | 'connection';
/**
 * The verbs each thing's statement has: reading and writing are an automation's,
 * using is a connection's, and a file that exports (a library) has it too: use
 * lets someone import and call what it exports without reading its source.
 */
export type StatedVerb<T extends Thing> = T extends 'automation' ? 'read' | 'write' | 'use' : 'use';
/** One entry on a verb's list: the team, or one person on it. */
export type Grantee = {
    kind: 'team';
} | {
    kind: 'user';
    userId: string;
};

export type StatementRefusal = 'empty' | 'needs_use_on_names' | 'not_a_library' | 'not_found' | 'not_allowed' | 'not_a_member' | 'not_a_writer' | 'malformed' | 'already_stated';
/** The read and write lists a new automation is created with, and its use list when it exports. */
export type CreationStatements = Readonly<Record<'read' | 'write', readonly Grantee[]>> & {
    readonly use?: readonly Grantee[];
};

/** Why a creation's statements were refused: the decision's own reasons, and statements given to a save that overwrites. */
export type StatementReason = StatementRefusal | 'on_overwrite' | 'first_export';
/** Why a person's save was refused. Nothing of the text was stored. */
export type SaveRefusal = {
    kind: 'read_only';
} | {
    kind: 'name_taken';
    name: string;
} | {
    kind: 'name_gone';
    name: string;
} | {
    kind: 'missing_statement';
    missing: StatedVerb<'automation'>[];
} | {
    kind: 'statement';
    reason: StatementReason;
    message: string;
} | {
    kind: 'connections';
    connections: {
        connection: string;
        file: string;
    }[];
} | {
    kind: 'libraries';
    libraries: string[];
};

/** Why a listen runs nothing until a person resumes it. */
export interface ListenPause {
    /** Said by whichever paused it (the loop breaker's `LISTEN_LOOP` line, or
     *  the loop guard's reason). */
    reason: string;
    /** The arrivals it held while paused (the loop breaker counts them; the
     *  loop guard keeps their runs, failed, instead). */
    held: number;
}

export interface ProvisionedListener {
    triggerId: string;
    /** The movement this listener fires. */
    movementName: string;
    /** `automations.trigger.kind` — the source adapter slug (the channel). */
    kind: string;
    credentialsId: string | null;
    config: Record<string, unknown>;
    /** `config.key`, when the listen declares one. */
    configKey: string | null;
    /** `<local>+<key>@<domain>` for adapters with an inbound routing key, else null. */
    inboundAddress: string | null;
    /** The one hand-editable listener field (never touched by reconciliation). */
    runMode: TriggerRunMode;
    /** Whether an existing derived row was kept (identity + run history preserved). */
    reused: boolean;
}
export interface ProvisionedMovement {
    ok: true;
    /** The file's primary movement name (the row's name source). */
    movementName: string;
    /** One per `listen` statement, in file order. Empty = library file. */
    listeners: ProvisionedListener[];
    /** Info-severity diagnostics (e.g. MOV_LISTEN_MISSING) — never blocking. */
    infos: Diagnostic[];
    /** Catalog assembly notes (honest gaps — untyped adapters, collisions). */
    catalogNotes: string[];
    /** The save SUCCEEDED, but something about what now runs would surprise the
     *  author — listeners retired by a consented unparseable save, a movement
     *  name another automation already fires. Never blocking; always shown. */
    warnings: string[];
    /** What a person's shipped save plays back, one plain line per listen: what
     *  it fires and on what, as written. It carries no judgement, so it is not
     *  among `warnings`. Absent when the file has no listen. */
    playback?: string[];
    /** A language upgrade's: the listens it left paused because it could not
     *  tell which of the earlier listens a person had paused. Not a warning of
     *  every save, so it is not among `warnings`. */
    leftPaused?: string[];
    /** A language upgrade's: the listens whose poll's place it could not carry,
     *  which start from their first poll. Not a warning of every save either. */
    placesNotCarried?: string[];
}
export interface ProvisionMovementFailure {
    ok: false;
    /** Parse/check diagnostics, when the check failed. */
    diagnostics?: Diagnostic[];
    /** Unsupported-construct or provisioning errors. */
    errors?: string[];
    catalogNotes: string[];
}
export interface SavedMovement extends ProvisionedMovement {
    movementId: string;
    /** The runtime validity the save shipped at — `valid`, or the consented
     *  non-`valid` state (decision 3b: a consented broken save replaces what
     *  runs and fires-and-fails). */
    validity: MovementValidityAssessment;
}
export interface SaveMovementFailure extends ProvisionMovementFailure {
    /** Absent only when no row could be saved (no derivable name). */
    movementId?: string;
    /** The stored row changed since the editor loaded — nothing was saved.
     *  The caller can show the current version and let the user reload it or
     *  overwrite (re-save with no baseUpdatedAt). */
    conflict?: {
        currentSource: string;
        currentUpdatedAt: string;
        /** Present when the conflict was detected by `expectedRevision` (or
         *  always computable regardless) — the CURRENT content hash, so a caller
         *  that wants to skip a redundant `getMovement` round-trip can re-save
         *  straight off it once it has merged. */
        currentRevision?: string;
    };
    /** A person's save that was not theirs to make; `errors` says why. Nothing
     *  was stored. */
    refused?: SaveRefusal;
    /** The save landed non-`valid` and no consent was given: the source is
     *  persisted (retained artifact) but not shipped live. The caller either
     *  self-repairs off `validity.reason` or re-calls with `acknowledgeErrors`. */
    needsConfirmation?: boolean;
    /** The runtime validity the save was assessed at (present on a
     *  `needsConfirmation` return). */
    validity?: MovementValidityAssessment;
}
export type SaveMovementResult = SavedMovement | SaveMovementFailure;
export interface MovementListenerInfo {
    triggerId: string;
    /** `movement/<file>/<movement>`. */
    name: string;
    /** The channel — source adapter slug. */
    kind: string;
    config: Record<string, unknown>;
    configKey: string | null;
    /** `<local>+<key>@<domain>` for adapters with an inbound routing key, else null. */
    inboundAddress: string | null;
    /** The fired movement (the trigger-name convention's last segment). */
    movementName: string | null;
    /** Derived from the movement text on every save; not settable — see
     *  triggers/run_mode.ts. */
    runMode: TriggerRunMode;
    /** Why it runs nothing until a person resumes it (the loop breaker or the
     *  loop guard paused it); null while it runs. */
    paused: ListenPause | null;
}
export interface MovementListItem {
    id: string;
    name: string;
    /** Runtime validity of the current source (null = never checked) — NOT
     *  whether the file runs on its own. A library checks clean and is
     *  'valid' without anything ever invoking it; see `facets` for what the
     *  file actually is. */
    validityStatus: MovementValidityStatus | null;
    validityCheckedAt: Date | null;
    /** The language version the last validity check ran under. */
    validityCheckedAgainst: LanguageVersion | null;
    /** The language version the movement is written against (its pin). */
    languageVersion: LanguageVersion;
    /** What keeps it off the current language version — the errors and warnings
     *  validating it under that version found (pendingUpgradeDiagnostics). Null
     *  when it is on it, or nothing is recorded. */
    upgradeDiagnostics: AuthoringDiagnostic[] | null;
    /** First listener's channel (null for libraries). */
    kind: string | null;
    /** Derived listeners — one per `listen` statement of the last shipped save. */
    listeners: MovementListenerInfo[];
    /** The source declares a manual-channel listener — "Run now" works. */
    runnable: boolean;
    /** What the file IS, derived from its text: an automation (something
     *  invokes it), a library (others import it), or both. */
    facets: MovementFileFacets;
    createdAt: Date;
    updatedAt: Date;
}
export interface MovementDetail extends MovementRow {
    /** Derived listeners — one per `listen` statement of the last shipped save. */
    listeners: MovementListenerInfo[];
    /** First listener's channel, kept for back-compat with the list shape. */
    kind: string | null;
    /** First listener's inbound address (adapters with an inbound routing key). */
    inboundAddress: string | null;
    /** The source declares a manual-channel listener — "Run now" works. */
    runnable: boolean;
    /** Content hash of the CURRENT `source` (`movementSourceHash`) — an
     *  optimistic-concurrency fingerprint. Pass it back as `expectedRevision` on
     *  a later `saveMovement` to guard against clobbering an edit made by
     *  someone (or something) else in the meantime; a mismatch there is refused
     *  as a conflict instead of silently overwriting. */
    revision: string;
}

export type MovementRunItem = {
    id: string;
    status: string;
    startedAt: Date;
    completedAt: Date | null;
    failedAt: Date | null;
    failureReason: string | null;
    nodesWritten: number;
    dryRun: boolean;
    summary: string;
    /** The lane (trigger name) that produced this run. */
    lane: string;
    /** Model-call cost this run incurred, rolled up from `llm_usage` — zero
     *  when the run made no model calls (or ran before cost tracking). */
    costMicrodollars: number;
    calls: number;
    inputTokens: number;
    outputTokens: number;
};
/**
 * How the editor treats a pin. `kind`: whose checker lints it (`legacy`: the
 * browser's; `installed`: the server's `check`, on the current version;
 * `carried`: the server's `check` too, by the pin's own earlier release the
 * platform carries; `refused`: nothing reads it). Completions, hover and
 * definition follow the same kind. Only the kind crosses to the browser.
 */
export interface MovementLanguageRoute {
    kind: 'legacy' | 'installed' | 'carried' | 'refused';
    /** For a carried pin, what its version provides on this platform: whether
     *  someone can run it (Run now, a test run), whether its parked runs
     *  resume, and whether its listens fire. */
    provides?: {
        run: boolean;
        resume: boolean;
        listen: boolean;
    };
}
/** The listens of a text on a carried version, as that version's parser read
 *  them. Stated here so the browser's types carry no version's package. */
export interface MovementListen {
    instance: string;
    configKey: string | null;
    address: string | null;
    movement: string;
    startLine: number;
    endLine: number;
}
export interface MovementListenOutline {
    active: (MovementListen & {
        adapter: string | null;
        traversal: boolean;
    })[] | null;
    paused: MovementListen[];
    adapters: Record<string, string> | null;
}
/** The skeleton, with the release a new movement is pinned to. */
export type MovementCatalogResponse = TeamCatalogSnapshot & {
    installed: {
        pin: LanguageVersion;
    };
};

export interface CypherResult {
    columns: string[];
    data: Record<string, unknown>[];
    meta: {
        rowCount: number;
        timeMs: number;
        generatedSql?: string;
    };
}

/** Identifier type for knowledge.recipe */
export type RecipeId = string & {
    __brand: 'knowledge.recipe';
};

/** Identifier type for knowledge.document */
export type DocumentId = string & {
    __brand: 'knowledge.document';
};

/** Represents the enum knowledge.LinkedObjectSource */
export const enum LinkedObjectSource {
    retrieval = "retrieval",
    output = "output",
    manual = "manual",
    input = "input"
}

/** Represents the enum knowledge.change_kind */
export const enum ChangeKind {
    property_set = "property_set",
    property_cleared = "property_cleared",
    edge_created = "edge_created",
    edge_removed = "edge_removed",
    edge_retargeted = "edge_retargeted",
    node_created = "node_created",
    node_removed = "node_removed"
}

/** Represents the enum knowledge.change_source */
export const enum ChangeSource {
    pipeline = "pipeline",
    user_edit = "user_edit",
    agent = "agent",
    api = "api",
    mcp = "mcp"
}

/** Represents the enum knowledge.node_type_category */
export const enum NodeTypeCategory {
    message = "message",
    object = "object",
    scoped_object = "scoped_object"
}

/** Identifier type for knowledge.node_type */
export type NodeTypeId = string & {
    __brand: 'knowledge.node_type';
};

/** Identifier type for knowledge.node */
export type NodeId = string & {
    __brand: 'knowledge.node';
};

/** Identifier type for knowledge.edge_type */
export type EdgeTypeId = string & {
    __brand: 'knowledge.edge_type';
};

/** Identifier type for knowledge.edge */
export type EdgeId = string & {
    __brand: 'knowledge.edge';
};

/** Represents the enum knowledge.property_value_type */
export const enum PropertyValueType {
    text = "text",
    number = "number",
    date = "date",
    boolean = "boolean",
    json = "json"
}

/** Represents the enum knowledge.property_identity */
export const enum PropertyIdentity {
    unique = "unique",
    fuzzy = "fuzzy",
    none = "none"
}

/** Represents the enum knowledge.evaluation_strategy */
export const enum EvaluationStrategy {
    latest = "latest",
    llm = "llm"
}

/** Represents the enum knowledge.property_cardinality */
export const enum PropertyCardinality {
    single = "single",
    multi = "multi"
}

/** Represents the enum knowledge.evidence_type */
export const enum EvidenceType {
    extraction = "extraction",
    user_edit = "user_edit",
    retrieval = "retrieval",
    input_mapping = "input_mapping",
    arbitration = "arbitration"
}

/** Identifier type for knowledge.property_type */
export type PropertyTypeId = string & {
    __brand: 'knowledge.property_type';
};

/** Identifier type for knowledge.property */
export type PropertyId = string & {
    __brand: 'knowledge.property';
};

/** Identifier type for knowledge.linked_object */
export type LinkedObjectId = string & {
    __brand: 'knowledge.linked_object';
};

/** Identifier type for knowledge.evidence */
export type EvidenceId = string & {
    __brand: 'knowledge.evidence';
};

/** Identifier type for knowledge.change */
export type ChangeId = string & {
    __brand: 'knowledge.change';
};

/** Represents the enum knowledge.ResourceType */
export const enum ResourceType {
    URL = "URL",
    EMAIL = "EMAIL",
    WHATSAPP = "WHATSAPP",
    FILE = "FILE",
    TEXT = "TEXT"
}

/** Identifier type for knowledge.resource */
export type ResourceId = string & {
    __brand: 'knowledge.resource';
};

/** Identifier type for knowledge.saved_filter */
export type SavedFilterId = string & {
    __brand: 'knowledge.saved_filter';
};

export type MaterializeResult = {
    nodeTypesCreated: number;
    propertyTypesCreated: number;
    edgeTypesCreated: number;
};

export interface HourBucket {
    total: number;
    failed: number;
}

export interface ListenLine {
    kind: string | null;
    address: string | null;
    configKey: string | null;
}

export type DashboardKind = 'empty' | 'live';

export interface FailedCard {
    runId: string;
    automationId: string | null;
    automationName: string;
    failedAt: string;
    firedBy: string;
    writesLanded: number;
    failureReason: string | null;
    rerunnable: boolean;
}
export interface DashboardAutomation {
    id: string;
    name: string;
    listeners: ListenLine[];
    /** 24 buckets, oldest first; the last is the latest hour. */
    hours: HourBucket[];
    lastRunAt: string | null;
    lastRunFailed: boolean;
}
export interface DashboardNumbers {
    listening: number;
    eventsToday: number;
    runsToday: number;
    failedToday: number;
}
export interface DashboardPayload {
    kind: DashboardKind;
    numbers: DashboardNumbers;
    /** The newest failed runs in the last 24 hours. */
    failed: FailedCard[];
    /** Failed runs in the window beyond those shown. */
    failedMore: number;
    /** Readable automations with at least one listener: newest last run first, then by name. */
    automations: DashboardAutomation[];
}

export type BookStatus = 'available' | 'legacy' | 'coming_soon';
export interface BookChapter {
    id: string;
    title: string;
    content: string;
}
export interface BookIntentEntry {
    intent: string;
    chapter: string;
    section?: string;
}
export interface LibraryBook {
    bookId: string;
    title: string;
    description: string;
    status: BookStatus;
    /** Short note shown next to the status badge (e.g. what superseded a legacy book). */
    statusNote?: string;
    /** External pointer for books that live elsewhere (e.g. a public repo). */
    link?: {
        label: string;
        url: string;
    };
    chapters: BookChapter[];
    intentIndex: BookIntentEntry[];
}

export type GraphExplorerInstance = {
    adapterType: string;
    displayName: string;
    credential: {
        id: string;
        name: string;
        type: string;
    } | null;
    remote: boolean;
};
export type GraphExplorerTeam = {
    id: string;
    name: string;
};
/**
 * One hop's answer. `node` absent with a `note` is the honest shape for "the
 * walk went nowhere" — never a silent fall back to the root, which would answer
 * a different question than the one asked.
 */
export type GraphExplorerHop = {
    node?: WalkedNode;
    note?: string;
    footnote?: string;
    elapsedMs: number;
};

export interface GrantedSpreadsheet {
    spreadsheetId: string;
    name: string | null;
}

export interface ParkedRunSummary {
    runId: string;
    /** The automation's user-facing name (`automations.trigger.name`); a sensible
     *  fallback when the trigger is gone. */
    automationName: string;
    /** The source kind the run came in on (the trigger's adapter kind). */
    source: string;
    /** When the run started — drives the "since" age in the UI. */
    startedAt: Date;
    /** How many of this run's asks are still open (waiting on a human). */
    openAskCount: number;
    /** How many distinct fan-out / parallel groups in this run still have ≥2
     *  pending siblings — "waiting on 3 of 5" lives on the ask rows; this is the
     *  run-level hint that the run fanned out. */
    pendingJoinGroups: number;
    /** What this run is waiting on, in plain language — one line per live
     *  await/timer leaf (P22). Covers the new ask store, Slack replies, and
     *  recurring `until` checks; empty when the run's only holds are legacy asks
     *  (surfaced as the ask rows) or engine holds. */
    awaiting: string[];
}

export type RunOutcome = 'running' | 'paused' | 'succeeded' | 'partial' | 'failed';

export interface RunHistoryRow {
    runId: string;
    /** The movement's id; null for an lf run, which has no trigger row to resolve it from. */
    automationId: string | null;
    automationName: string;
    outcome: RunOutcome;
    dryRun: boolean;
    cancelRequested: boolean;
    /** What the run did, in words; empty while it is still running. */
    did: string;
    firedBy: string;
    startedAt: string;
    durationMs: number | null;
    costMicrodollars: number;
    failureReason: string | null;
    writesLanded: number;
    rerunnable: boolean;
    resumable: boolean;
}
export interface RunHistoryPage {
    rows: RunHistoryRow[];
    nextCursor: string | null;
}

export interface SameRecordsRun {
    runId: string;
    automationId: string | null;
    automationName: string;
    at: string;
    sharedRecords: number;
}

/** Which rule chose a run's level (`trigger_run.recording_reason`). */
export type RecordingReason = 'team_setting' | 'author_test';

export interface RunFile {
    /** `sha256:` and the hex digest of its text */
    file: string;
    /** The import path it was linked at; null for the automation itself. */
    path: string | null;
    name: string;
    /** The saved version with this text, newest before the run started. */
    version: number | null;
    text: string | null;
    /** Why there is no text: no store holds it, or the viewer may not read it. */
    withheld: 'missing' | 'no_access' | null;
}

/** What happened to the values a run's steps saw. `lf`: the run ran in a
 *  cloud lf, which keeps none. */
export type ValuesState = 'kept' | 'off' | 'deleted' | 'lf';
export type RunPage = {
    kind: 'debugger';
    run: RunHistoryRow;
    ranVersion: number | null;
    firedFunction: string;
    values: ValuesState;
    /** The team's days, for "deleted after N days". */
    valuesDays: number | null;
    /** The rule that chose the run's level; null on a run that names none. */
    recordingReason: RecordingReason | null;
    /** The incoming event's fields. */
    event: Record<string, unknown> | null;
    files: RunFile[];
    /** Placed entries, values joined, each `write` with its stored `record`. */
    trace: unknown[];
} | {
    kind: 'summary';
    run: RunHistoryRow;
    ranVersion: number | null;
    event: Record<string, unknown> | null;
    trace: unknown[];
    writes: MovementRunWrite[];
    errors: string[];
};

/** One offered option, in the `{ id, label, value }` shape the checklist /
 *  button controls consume. */
export interface AskViewOption {
    id: string;
    label: string;
    value: unknown;
}
/** One editable record offered to a Correct ask, plus a display label. */
export interface AskViewCorrectRow {
    ephemeralId: string;
    fields: Record<string, unknown>;
    label: string;
}
export interface AskViewCorrect {
    columns: string[];
    rows: AskViewCorrectRow[];
}

/** One new-store question, projected for the "your asks" surface. Field names
 *  mirror the legacy `OpenAskSummary` (question / detail / interactionType /
 *  resultType / options / correct) so the same in-place answer control renders
 *  it, plus the terminal fields a settled record shows. */
export interface AskRecordSummary {
    askId: string;
    state: AskState;
    question: string;
    detail: string | null;
    interactionType: string;
    resultType: {
        graph: string;
        position?: string;
    };
    options: AskViewOption[] | null;
    correct: AskViewCorrect | null;
    /** The recorded answer — present once the question is answered. */
    answer: unknown;
    createdAt: Date;
    /** When a run is parked waiting on this question, its automation name — so the
     *  surface can say which workflow is waiting; null in the ask's afterlife
     *  (answerable with no run waiting, F7). */
    awaitingAutomationName: string | null;
}

export interface LandedWrite {
    /** `adapter:RecordType` */
    target: string;
    action: string;
    externalId: string | null;
}
export type RerunPreview = {
    ok: true;
    automationId: string;
    automationName: string;
    willRunVersion: number | null;
    ranVersion: number | null;
    landed: LandedWrite[];
    sameRecords: SameRecordsRun[];
    recordsKept: boolean;
    /** Every write the run landed only filled empty fields. */
    fillsOnly: boolean;
} | {
    ok: false;
    refusal: string;
};
export type RerunResult = {
    ok: true;
    runIds: string[];
    automationName: string;
} | {
    ok: false;
    refusal: string;
};

/**
 * How a credential type is connected through the link, or null if it can't be.
 *   - 'oauth'      → the landing route redirects to the provider's sign-in.
 *   - 'key-entry'  → the landing route renders a browser form for the key.
 *   - 'intrinsic'  → no external auth; the user confirms and the server mints +
 *                    provisions the Listen-Fire-owned credential (e.g. Listen-Fire Valuations).
 *   - 'handshake'  → the credential is secret-less; the submit connects the team
 *                    and hands the user into the adapter's own identity handshake
 *                    (Telegram's `t.me/<bot>?start=<token>` deep link).
 */
export type ConnectKind = 'oauth' | 'key-entry' | 'intrinsic' | 'handshake' | 'item-picker';
/**
 * The connect method the catalog advertises for a type — the SAME live
 * derivation a real connect attempt takes (`connectKindForType`), so the
 * advertisement can never disagree with what `mintConnectLink` will actually
 * do. Falls back to 'app-only' when no link can be minted: either the type
 * genuinely connects in-app, or its OAuth connector isn't wired on this server
 * (missing client-id/secret). In both cases connectSystem can't mint a link, so
 * we must not advertise it as link-connectable — an author must never author
 * toward a connect that would then fail.
 */
export type ConnectMethod = Exclude<ConnectKind, 'item-picker'> | 'app-only';

export type ConnectHow = 'sign-in' | 'key' | 'made-by-listen-fire' | 'built-in' | 'shared-bot';
export type ServiceRef = {
    kind: 'type';
    type: ExternalServiceType;
} | {
    kind: 'module';
    adapterType: string;
    declaredCredential: string;
};
export interface DescribedField {
    name: string;
    label: string;
    secret: boolean;
    optional: boolean;
    kind: 'text' | 'url';
    placeholder?: string;
    help?: string;
}
export interface ServiceDescription {
    ref: ServiceRef;
    /** The service's name as a person says it: "Gmail", "Acme CRM". */
    system: string;
    icon: {
        serviceType: string;
    } | {
        letter: string;
    };
    how: ConnectHow;
    /** Empty for sign-in only and made-by-listen-fire services. */
    fields: DescribedField[];
    /** Form-only help, from the spec. */
    guide: string[];
    /** A second way in beside signing in: the same service connected by pasting
     *  something the sign-in would otherwise obtain. */
    alternative?: {
        fields: DescribedField[];
        guide: string[];
    };
}

export type Users = {
    kind: 'team';
} | {
    kind: 'only-you';
} | {
    kind: 'people';
    names: string[];
} | {
    kind: 'not-you';
};
export type SetBy = {
    kind: 'person';
    name: string;
} | {
    kind: 'listen-fire';
};
export interface CredentialRowFacts {
    id: string;
    name: string;
    system: string;
    icon: ServiceDescription['icon'];
    how: ConnectHow;
    /** The mailbox, workspace, account, URL host, or a module's first non-secret field. */
    identity: string | null;
    setBy: SetBy;
    /** ISO. */
    setAt: string;
    users: Users;
    locked: boolean;
}
export type BuiltInChannelName = 'email' | 'whatsapp';
export interface BuiltInRowFacts {
    channel: BuiltInChannelName;
    system: string;
    identity: string | null;
    how: 'built-in';
    users: {
        kind: 'team';
    };
}
export type ShownField = {
    name: string;
    label: string;
    secret: true;
} | {
    name: string;
    label: string;
    secret: false;
    value: string | null;
};
export type CredentialAction = 'reconnect' | 'replace-key' | 'edit' | 'delete' | 'manage-sheets' | 'link-telegram';
export interface UsedBy {
    automations: {
        id: string;
        name: string;
    }[];
    movements: {
        id: string;
        name: string;
    }[];
}
export interface CredentialDetail extends CredentialRowFacts {
    /** Empty when locked. */
    fields: ShownField[];
    /** needs-reconnect only for a row that cannot be read (a shell among them). */
    status: 'signed-in' | 'needs-reconnect' | null;
    /** Gmail's granted scopes, as words. */
    permissions: string[] | null;
    /** Empty when locked. */
    programLines: string[];
    usedBy: UsedBy;
    actions: CredentialAction[];
    telegram?: {
        teamBotConnected: boolean;
        yourAccount: string | null;
    };
}
export type BuiltInDetail = BuiltInRowFacts & {
    usedBy: UsedBy;
};

export interface FiredListen {
    automationId: string;
    automationName: string;
    /** The listen, as listArrivals names it. */
    listen: string;
}
export interface ConnectionDelivery {
    deliveryId: string;
    receivedAt: string;
    /** The events it brought, each judged again by its place (`arrivalIndex`); null when the kept request does not say. */
    eventCount: number | null;
    /** The listens it set off when it arrived, of automations the caller may read. */
    fired: FiredListen[];
    /** The automations the caller may write that listen on its module and connection: each may be run with one of its events. */
    runnable: Array<{
        automationId: string;
        automationName: string;
    }>;
}

export type ConnectionsIntegration = {
    locked: false;
    id: string;
    name: string;
    type: string;
    reads: boolean;
    writes: boolean;
    automationCount: number;
    /**
     * The names a program connects with this credential under —
     * ``connect `@lf/attio` using <name>``. Computed with the movement
     * catalog's own projection (`credentialImportNames`) so the page shows
     * exactly what the language resolves. Usually one entry; several when
     * one credential type serves multiple adapters (e.g. a Google account
     * powering both Sheets and Drive); empty when no adapter can use the
     * credential from a program.
     */
    importNames: string[];
    /** Each `connect` a program writes with this credential: one per module
     *  the credential's type connects, under each of its names. */
    connectLines: string[];
    /** Whether only the caller may use it. */
    onlyYou: boolean;
    /** The libraries (files that export) that name it, so it is shared through them with those who may use the library: derived each time, never stored on the connection. */
    sharedThrough: string[];
};
/** A connection a team admin may not use, shown by its name alone: its list is its access panel's. */
export type LockedConnection = {
    locked: true;
    id: string;
    name: string;
};
export type ConnectionsSourceChannel = {
    /** Stable key matching the trigger.kind for this built-in receiver. */
    kind: string;
    name: string;
    identifier: string;
    automationCount: number;
};
export type ConnectionsCustomRow = {
    id: string;
    name: string;
    kind: string;
    kindLabel: string;
    configSummary: string;
};
export type ConnectionsPayload = {
    integrations: (ConnectionsIntegration | LockedConnection)[];
    sourceChannels: ConnectionsSourceChannel[];
    custom: ConnectionsCustomRow[];
};
/**
 * Everything that would be affected by deleting one credential — the
 * payload behind the delete-confirmation dialog. Enumerated honestly
 * from the schema and the movement TEXT:
 *
 *   - `movements` — saved movement files whose source imports one of the
 *     credential's import names (`import { <name> } from credentials`).
 *     No FK exists (the TEXT is canonical); re-derived by scanning each
 *     team source, the same posture as movement file dependents. These
 *     break loud: their next check/save/run fails on the unresolved
 *     import.
 *   - `automations` — `automations.trigger` rows with
 *     `credentials_id = <this credential>`. The delete releases them
 *     (the vault's in-schema ON DELETE SET NULL), so the trigger row
 *     survives but stops matching inbound events — silent at the database
 *     layer, which is exactly why the dialog lists them by name before
 *     the user confirms.
 *   - `webhookSubscriptionCount` — `automations.webhook_subscription` rows
 *     (ON DELETE CASCADE: they go away with the credential). The
 *     source-side registration is deregistered best-effort on delete.
 *   - `remoteAdapterCount` — the remaining `credentials_id` FK in the
 *     schema (`remote_adapter`), ON DELETE SET NULL. Surfaced as a count
 *     so the dialog never hides a reference.
 */
export type CredentialDependentsPayload = {
    importNames: string[];
    movements: {
        id: string;
        name: string;
        validityStatus: string | null;
    }[];
    automations: {
        id: string;
        name: string;
    }[];
    webhookSubscriptionCount: number;
    remoteAdapterCount: number;
};

/** Identifier type for public.signup_event */
export type SignupEventId = string & {
    __brand: 'public.signup_event';
};

export interface UsageStatus {
    allowed: boolean;
    used: number;
    weeklyMax: number;
    additional: number;
    effectiveLimit: number;
    remaining: number;
    periodStart: Date;
    periodEnd: Date;
}

/** Identifier type for public.team_usage_config */
export type TeamUsageConfigId = string & {
    __brand: 'public.team_usage_config';
};

/** Identifier type for public.agent_conversation */
export type AgentConversationId = string & {
    __brand: 'public.agent_conversation';
};

/** Identifier type for public.llm_usage */
export type LlmUsageId = string & {
    __brand: 'public.llm_usage';
};

export type CreatedMember = {
    id: UserId;
    username: string;
    email: string;
};

/** Represents the enum automations.OpsDetailLevel */
export const enum OpsDetailLevel {
    low = "low",
    medium = "medium",
    full = "full"
}

export type AdapterCatalogEntry = {
    /** Canonical adapter slug — the engine's routing identity. */
    slug: string;
    name: string;
    description: string;
    /** What a program's `connect` names it by, or null for a run host unit. */
    connectAs: string | null;
    /** Movements can read records out of this system. */
    reads: boolean;
    /** Movements can create/update/delete records in this system. */
    writes: boolean;
    /** Can start a movement when something happens in this system. */
    listensForEvents: boolean;
    /** Credential type the Connect flow creates, or null when none is needed. */
    connectType: string | null;
    /** How many credentials of `connectType` the team already holds. */
    connectedCount: number;
};

/** One entry on a list: a named user with who they are, anything else as stored. */
export type ShownGrantee = Exclude<Grantee, {
    kind: 'user';
}> | {
    kind: 'user';
    userId: string;
    name: string | null;
    email: string | null;
    onTeam: boolean;
};
/** An automation's lists: read and write, and use once it is a library (it has a use list). */
export type AutomationLists = Record<'read' | 'write', ShownGrantee[]> & {
    use?: ShownGrantee[];
};
export type Lists<T extends Thing> = T extends 'automation' ? AutomationLists : Record<StatedVerb<T>, ShownGrantee[]>;
export type Shown<T extends Thing> = {
    thing: T;
    id: string;
    lists: Lists<T>;
    /** Whether the caller may change these lists; otherwise they are read-only. */
    mayChange: boolean;
    /** Whether the lists that let someone see it admit the caller alone. */
    onlyYou: boolean;
    /** The caller's own user id as the lists store it, so a page can say "you". */
    viewerUserId: string | null;
};
export type AccessView = Shown<'automation'> | Shown<'connection'>;

/**
 * A change of a list: the thing as it now stands, or why the list was refused.
 * The page says each reason in its own words, never the decision's text,
 * which is written for agents.
 */
export type SetResult = {
    ok: true;
    view: AccessView;
} | {
    ok: false;
    refusal: StatementRefusal;
};

declare const trpcRouter: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
    ctx: {
        authorise: () => Promise<void>;
    };
    meta: object;
    errorShape: {
        message: string;
        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
        data: _trpc_server_dist_error_formatter.DefaultErrorData;
    };
    transformer: _trpc_server.DefaultDataTransformer;
}>, {
    models: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
        ctx: {
            authorise: () => Promise<void>;
        };
        meta: object;
        errorShape: {
            message: string;
            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
            data: _trpc_server_dist_error_formatter.DefaultErrorData;
        };
        transformer: _trpc_server.DefaultDataTransformer;
    }>, {
        user: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            context: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
                _meta: object;
            }, {
                id: string;
                email: string;
                secondaryEmails: Array<string>;
                phoneNumber?: string | null;
                username: string;
                isPlatformAdmin: boolean;
                hasAccess: boolean;
                hasCompletedRegistration: boolean;
                defaultTeam: {
                    id: string;
                    name: string;
                    members: Array<{
                        id: string;
                        email: string;
                        username: string;
                        publicProfile?: {
                            __typename?: "Profile";
                            id: string;
                            imageUrl?: string | null;
                        } | null;
                        readonly: boolean;
                        isHomeTeam: boolean;
                    }>;
                };
                teams: Array<{
                    id: string;
                    name: string;
                    members: Array<{
                        id: string;
                        email: string;
                        username: string;
                        publicProfile?: {
                            __typename?: "Profile";
                            id: string;
                            imageUrl?: string | null;
                        } | null;
                        readonly: boolean;
                        isHomeTeam: boolean;
                    }>;
                }>;
                permission: {
                    readonly: boolean;
                    readonlyByTeam: Array<{
                        __typename?: "ReadonlyByTeam";
                        id: string;
                        teamId: string;
                        readonly: boolean;
                    }>;
                };
                publicProfile?: {
                    id: string;
                    fullname: string;
                    imageUrl?: string | null;
                    description: string;
                    linkedin?: string | null;
                    descriptorsGeo: Array<string>;
                    descriptorsInvestorType: Array<string>;
                    descriptorsStage: Array<string>;
                    descriptorsMiscTags: Array<string>;
                    slug?: string | null;
                    roles: Array<{
                        id: string;
                        description?: string | null;
                        entityProfile?: {
                            __typename?: "Profile";
                            id: string;
                            fullname: string;
                            slug?: string | null;
                        } | null;
                    }>;
                } | null;
            }>;
        }>;
    }>;
    views: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
        ctx: {
            authorise: () => Promise<void>;
        };
        meta: object;
        errorShape: {
            message: string;
            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
            data: _trpc_server_dist_error_formatter.DefaultErrorData;
        };
        transformer: _trpc_server.DefaultDataTransformer;
    }>, {
        access: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            get: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    thing: "automation" | "connection";
                    id: string;
                };
                _input_out: {
                    thing: "automation" | "connection";
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, AccessView>;
            set: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    thing: "automation";
                    id: string;
                    verb: "read" | "write" | "use";
                    grantees: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[];
                } | {
                    thing: "connection";
                    id: string;
                    verb: "use";
                    grantees: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[];
                };
                _input_out: {
                    thing: "automation";
                    id: string;
                    verb: "read" | "write" | "use";
                    grantees: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[];
                } | {
                    thing: "connection";
                    id: string;
                    verb: "use";
                    grantees: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[];
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, SetResult>;
        }>;
        account: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            getPasswordStatus: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                hasPassword: boolean;
            }>;
            setPassword: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    password: string;
                };
                _input_out: {
                    password: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                success: boolean;
            }>;
            changePassword: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    currentPassword: string;
                    newPassword: string;
                };
                _input_out: {
                    currentPassword: string;
                    newPassword: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                success: boolean;
            }>;
            removePassword: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                success: boolean;
            }>;
        }>;
        adapters: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            list: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, AdapterCatalogEntry[]>;
        }>;
        admin: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            legalEntityManager: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
                ctx: {
                    authorise: () => Promise<void>;
                };
                meta: object;
                errorShape: {
                    message: string;
                    code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                    data: _trpc_server_dist_error_formatter.DefaultErrorData;
                };
                transformer: _trpc_server.DefaultDataTransformer;
            }>, {
                getTeams: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: typeof _trpc_server.unsetMarker;
                    _input_out: typeof _trpc_server.unsetMarker;
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                    _meta: object;
                }, {
                    id: string;
                    name: string;
                }[]>;
                getLegalEntitiesWithJargon: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        teamId: string;
                        page?: number | undefined;
                        limit?: number | undefined;
                    };
                    _input_out: {
                        teamId: string;
                        page: number;
                        limit: number;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    entities: {
                        id: LegalEntityId;
                        description: string | null;
                        type: LegalEntityType | null;
                        name: string;
                        slug: string | null;
                        personalWebsite: string | null;
                        createdAt: Date;
                        investments: {
                            id: LegalEntityId;
                            name: string;
                            slug: string | null;
                            personalWebsite: string | null;
                        }[];
                    }[];
                    pagination: {
                        page: number;
                        limit: number;
                        totalCount: number;
                        totalPages: number;
                        hasNextPage: boolean;
                        hasPreviousPage: boolean;
                    };
                }>;
                getPotentialMatches: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        entityId: string;
                        teamId: string;
                    };
                    _input_out: {
                        entityId: string;
                        teamId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    selectedEntity: {
                        teamId: string | null;
                        name: string;
                        legalName: string | null;
                    };
                    potentialMatches: {
                        id: LegalEntityId;
                        description: string | null;
                        type: LegalEntityType | null;
                        name: string;
                        slug: string | null;
                        createdAt: Date;
                        investments: {
                            id: LegalEntityId | null;
                            name: string | null;
                            slug: string | null;
                            personalWebsite: string | null;
                        }[];
                    }[];
                }>;
                updateEntity: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        entityId: string;
                        teamId: string;
                        name: string;
                        type?: "COMPANY" | "FUND" | "NATURAL_PERSON" | "SPV" | undefined;
                        personalWebsite?: string | undefined;
                    };
                    _input_out: {
                        entityId: string;
                        teamId: string;
                        name: string;
                        type?: "COMPANY" | "FUND" | "NATURAL_PERSON" | "SPV" | undefined;
                        personalWebsite?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: string;
                    type: _prisma_client.$Enums.LegalEntityType | null;
                    name: string;
                    personalWebsite: string | null;
                }>;
            }>;
            authenticateAs: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
                ctx: {
                    authorise: () => Promise<void>;
                };
                meta: object;
                errorShape: {
                    message: string;
                    code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                    data: _trpc_server_dist_error_formatter.DefaultErrorData;
                };
                transformer: _trpc_server.DefaultDataTransformer;
            }>, {
                usersByEmailPrefix: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        emailPrefix: string;
                    };
                    _input_out: {
                        emailPrefix: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: string;
                    email: string;
                    token: string;
                    name: string;
                }[]>;
            }>;
            logs: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
                ctx: {
                    authorise: () => Promise<void>;
                };
                meta: object;
                errorShape: {
                    message: string;
                    code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                    data: _trpc_server_dist_error_formatter.DefaultErrorData;
                };
                transformer: _trpc_server.DefaultDataTransformer;
            }>, {
                getLogsUrl: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        requestId: string;
                    };
                    _input_out: {
                        requestId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, string | null>;
            }>;
            userManagement: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
                ctx: {
                    authorise: () => Promise<void>;
                };
                meta: object;
                errorShape: {
                    message: string;
                    code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                    data: _trpc_server_dist_error_formatter.DefaultErrorData;
                };
                transformer: _trpc_server.DefaultDataTransformer;
            }>, {
                getTeams: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: typeof _trpc_server.unsetMarker;
                    _input_out: typeof _trpc_server.unsetMarker;
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                    _meta: object;
                }, {
                    id: TeamId;
                    name: string;
                    ops_detail_level: OpsDetailLevel;
                }[]>;
                setTeamDetailLevel: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        teamId: string;
                        level: OpsDetailLevel;
                    };
                    _input_out: {
                        teamId: string;
                        level: OpsDetailLevel;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    ok: boolean;
                }>;
                searchUsersByEmail: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        emailPrefix: string;
                    };
                    _input_out: {
                        emailPrefix: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: UserId;
                    username: string;
                    teamId: TeamId;
                    team: {
                        name: string;
                    };
                    emails: {
                        email: string;
                    }[];
                }[]>;
                createTeamWithAdmin: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        teamName: string;
                        users?: {
                            email: string;
                            username: string;
                        }[] | undefined;
                    };
                    _input_out: {
                        teamName: string;
                        users: {
                            email: string;
                            username: string;
                        }[];
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    team: {
                        id: TeamId;
                        name: string;
                    };
                    users: {
                        id: UserId;
                        username: string;
                        email: string;
                    }[];
                }>;
                addUserToTeam: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        teamId: string;
                        access: "read" | "write" | "admin";
                        email: string;
                        username: string;
                    };
                    _input_out: {
                        teamId: string;
                        access: "read" | "write" | "admin";
                        email: string;
                        username: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: string;
                    username: string;
                    email: string;
                }>;
                createServiceAccount: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        teamId: string;
                        access: "read" | "write" | "admin";
                        email: string;
                    };
                    _input_out: {
                        teamId: string;
                        access: "read" | "write" | "admin";
                        email: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, CreatedMember>;
                grantTeamAccess: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        userId: string;
                        teamId: string;
                        access: "read" | "write" | "admin";
                    };
                    _input_out: {
                        userId: string;
                        teamId: string;
                        access: "read" | "write" | "admin";
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    username: string;
                    teamName: string;
                    access: "read" | "write" | "admin";
                }>;
                addEmailToUser: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        userId: string;
                        email: string;
                        isPrimary?: boolean | undefined;
                    };
                    _input_out: {
                        userId: string;
                        email: string;
                        isPrimary: boolean;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    username: string;
                    email: string;
                }>;
                addPhoneNumberToUser: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        userId: string;
                        phoneNumber: string;
                    };
                    _input_out: {
                        userId: string;
                        phoneNumber: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    username: string;
                    phoneNumber: string;
                }>;
                getUserContactInfo: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        userId: string;
                    };
                    _input_out: {
                        userId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    username: string;
                    teamId: string;
                    emails: {
                        id: string;
                        email: string;
                        isPrimary: boolean;
                        isServiceEmail: boolean;
                        acceptsPlusAddressing: boolean;
                    }[];
                    phoneNumber: {
                        id: string;
                        phoneNumber: string;
                    } | null;
                }>;
                updateUsername: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        userId: string;
                        username: string;
                    };
                    _input_out: {
                        userId: string;
                        username: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    ok: boolean;
                }>;
                moveUserToTeam: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        userEmail: string;
                        newTeamId: string;
                        access: "read" | "write" | "admin";
                        newUsername?: string | undefined;
                    };
                    _input_out: {
                        userEmail: string;
                        newTeamId: string;
                        access: "read" | "write" | "admin";
                        newUsername?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: string;
                    username: string;
                    email: string;
                }>;
                listUserMemberships: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        userId: string;
                    };
                    _input_out: {
                        userId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    teamId: string;
                    teamName: string;
                    access: string;
                    isPersonal: boolean;
                    isHomeTeam: boolean;
                }[]>;
                removeUserFromTeam: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        teamId: string;
                        userId: string;
                    };
                    _input_out: {
                        teamId: string;
                        userId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    removed: true;
                }>;
            }>;
            llmUsage: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
                ctx: {
                    authorise: () => Promise<void>;
                };
                meta: object;
                errorShape: {
                    message: string;
                    code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                    data: _trpc_server_dist_error_formatter.DefaultErrorData;
                };
                transformer: _trpc_server.DefaultDataTransformer;
            }>, {
                summary: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        startDate: string;
                        endDate: string;
                        teamId?: string | undefined;
                    };
                    _input_out: {
                        startDate: string;
                        endDate: string;
                        teamId?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    team_id: string;
                    team_name: string;
                    call_count: number;
                    total_input_tokens: number;
                    total_output_tokens: number;
                    total_cache_read_tokens: number;
                    total_cost_microdollars: number;
                }[]>;
                byModel: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        startDate: string;
                        endDate: string;
                        teamId?: string | undefined;
                    };
                    _input_out: {
                        startDate: string;
                        endDate: string;
                        teamId?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    provider: string;
                    model: string;
                    call_count: number;
                    total_input_tokens: number;
                    total_output_tokens: number;
                    total_cost_microdollars: number;
                }[]>;
                byLabel: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        startDate: string;
                        endDate: string;
                        teamId?: string | undefined;
                    };
                    _input_out: {
                        startDate: string;
                        endDate: string;
                        teamId?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    call_type: string;
                    call_count: number;
                    total_input_tokens: number;
                    total_output_tokens: number;
                    total_cost_microdollars: number;
                    label: string;
                }[]>;
                byConversation: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        startDate: string;
                        endDate: string;
                        teamId?: string | undefined;
                        limit?: number | undefined;
                    };
                    _input_out: {
                        startDate: string;
                        endDate: string;
                        limit: number;
                        teamId?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    conversation_id: AgentConversationId | null;
                    team_name: string;
                    call_count: number;
                    total_input_tokens: number;
                    total_output_tokens: number;
                    total_cost_microdollars: number;
                    conversation_title: string | null;
                    conversation_created_at: Date;
                }[]>;
                conversationDetail: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        conversationId: string;
                    };
                    _input_out: {
                        conversationId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: LlmUsageId;
                    created_at: Date;
                    team_id: string;
                    provider: string;
                    model: string;
                    call_type: string;
                    label: string | null;
                    input_tokens: number;
                    output_tokens: number;
                    cache_read_tokens: number;
                    cache_creation_tokens: number;
                    cost_microdollars: number;
                    duration_ms: number | null;
                    conversation_id: AgentConversationId | null;
                    trigger_run_id: string | null;
                    preferred_model: string | null;
                }[]>;
                teams: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: typeof _trpc_server.unsetMarker;
                    _input_out: typeof _trpc_server.unsetMarker;
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                    _meta: object;
                }, {
                    team_id: string;
                    team_name: string;
                }[]>;
            }>;
            usageConfig: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
                ctx: {
                    authorise: () => Promise<void>;
                };
                meta: object;
                errorShape: {
                    message: string;
                    code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                    data: _trpc_server_dist_error_formatter.DefaultErrorData;
                };
                transformer: _trpc_server.DefaultDataTransformer;
            }>, {
                getForTeam: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        teamId: string;
                    };
                    _input_out: {
                        teamId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: TeamUsageConfigId;
                    created_at: Date;
                    updated_at: Date;
                    team_id: string;
                    max_weekly_query_inputs: number;
                    additional_query_inputs: number;
                    alert_threshold_pct: number;
                    week_starts_on: number;
                } | null>;
                upsert: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        teamId: string;
                        maxWeeklyQueryInputs: number;
                        additionalQueryInputs?: number | undefined;
                        alertThresholdPct?: number | undefined;
                        weekStartsOn?: number | undefined;
                    };
                    _input_out: {
                        teamId: string;
                        maxWeeklyQueryInputs: number;
                        additionalQueryInputs: number;
                        alertThresholdPct: number;
                        weekStartsOn: number;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                }>;
            }>;
            crossTeamOps: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
                ctx: {
                    authorise: () => Promise<void>;
                };
                meta: object;
                errorShape: {
                    message: string;
                    code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                    data: _trpc_server_dist_error_formatter.DefaultErrorData;
                };
                transformer: _trpc_server.DefaultDataTransformer;
            }>, {
                listTeams: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        search?: string | undefined;
                        limit?: number | undefined;
                        offset?: number | undefined;
                    };
                    _input_out: {
                        limit: number;
                        offset: number;
                        search?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    items: Array<{
                        id: string;
                        name: string;
                        ops_detail_level: OpsDetailLevel;
                    }>;
                    total: number;
                }>;
                listUsageAcrossTeams: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        search?: string | undefined;
                        limit?: number | undefined;
                        offset?: number | undefined;
                    };
                    _input_out: {
                        limit: number;
                        offset: number;
                        search?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    items: {
                        teamId: string;
                        teamName: string;
                        queryInputs: UsageStatus | null;
                        alertThresholdPct: number;
                        weekStartsOn: number;
                    }[];
                    total: number;
                }>;
                getBillingContacts: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        teamId: string;
                    };
                    _input_out: {
                        teamId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    email: string;
                    userId: string;
                }[]>;
                setBillingContact: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        userEmailId: string;
                        isBillingContact: boolean;
                    };
                    _input_out: {
                        userEmailId: string;
                        isBillingContact: boolean;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                }>;
            }>;
            signups: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
                ctx: {
                    authorise: () => Promise<void>;
                };
                meta: object;
                errorShape: {
                    message: string;
                    code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                    data: _trpc_server_dist_error_formatter.DefaultErrorData;
                };
                transformer: _trpc_server.DefaultDataTransformer;
            }>, {
                list: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        limit?: number | undefined;
                    } | undefined;
                    _input_out: {
                        limit?: number | undefined;
                    } | undefined;
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    rows: {
                        id: SignupEventId;
                        created_at: Date;
                        team_id: string;
                        email: string;
                        channel: string;
                        utm_source: string | null;
                        utm_medium: string | null;
                        utm_campaign: string | null;
                        utm_term: string | null;
                        utm_content: string | null;
                        referrer: string | null;
                    }[];
                }>;
            }>;
        }>;
        apiKeys: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            list: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
                _meta: object;
            }, {
                id: string;
                name: string;
                createdAt: Date;
                scopes: string[];
                expiresAt: Date | null;
                keyPrefix: string;
                lastUsedAt: Date | null;
            }[]>;
            create: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    name: string;
                    scopes?: string[] | undefined;
                    expiresAt?: Date | undefined;
                };
                _input_out: {
                    name: string;
                    scopes?: string[] | undefined;
                    expiresAt?: Date | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: string;
                name: string;
                keyPrefix: string;
                key: string;
                scopes: string[];
                expiresAt: Date | null;
                createdAt: Date;
            }>;
            revoke: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                };
                _input_out: {
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                success: boolean;
            }>;
        }>;
        attachments: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            getDownloadLinkByDocumentId: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    documentId: string;
                };
                _input_out: {
                    documentId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                name: string;
                url: string;
            }>;
        }>;
        connections: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            getAll: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, ConnectionsPayload>;
            deliveries: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                };
                _input_out: {
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, ConnectionDelivery[]>;
            credentialDependents: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                };
                _input_out: {
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, CredentialDependentsPayload>;
            connectTelegram: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                url: string;
                token: string;
                expiresAt: Date;
            }>;
            connectTelegramTeam: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    use?: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[] | undefined;
                } | undefined;
                _input_out: {
                    use?: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[] | undefined;
                } | undefined;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                ok: true;
                id: string;
                name: string;
                created: boolean;
            } | {
                ok: false;
                reason: "needs_use" | "not_usable" | "given_for_existing";
            }>;
        }>;
        credentials: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            getCredentials: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: ExternalServiceCredentialsId;
                name: string;
                type: ExternalServiceType;
            }[]>;
            list: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                credentials: CredentialRowFacts[];
                builtIns: BuiltInRowFacts[];
            }>;
            detail: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                };
                _input_out: {
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, CredentialDetail>;
            builtInDetail: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    channel: "email" | "whatsapp";
                };
                _input_out: {
                    channel: "email" | "whatsapp";
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, BuiltInDetail>;
            services: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, ServiceDescription[]>;
            startSignIn: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    service: {
                        kind: "type";
                        type: ExternalServiceType;
                    };
                } | {
                    service: {
                        kind: "module";
                        adapterType: string;
                        declaredCredential: string;
                    };
                    name: string;
                    use?: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[] | undefined;
                    fields?: Record<string, string> | undefined;
                } | {
                    replaces: string;
                    fields?: Record<string, string> | undefined;
                };
                _input_out: {
                    service: {
                        kind: "type";
                        type: ExternalServiceType;
                    };
                } | {
                    service: {
                        kind: "module";
                        adapterType: string;
                        declaredCredential: string;
                    };
                    name: string;
                    use?: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[] | undefined;
                    fields?: Record<string, string> | undefined;
                } | {
                    replaces: string;
                    fields?: Record<string, string> | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                url: string;
            } | {
                unavailable: true;
            }>;
            create: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    service: {
                        kind: "type";
                        type: ExternalServiceType;
                    } | {
                        kind: "module";
                        adapterType: string;
                        declaredCredential: string;
                    };
                    name: string;
                    entry: {
                        kind: "fields";
                        values: Record<string, string>;
                    } | {
                        kind: "claim";
                        claimToken: string;
                    } | {
                        kind: "made-by-listen-fire";
                        baseUrl?: string | undefined;
                    };
                    use?: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[] | undefined;
                };
                _input_out: {
                    service: {
                        kind: "type";
                        type: ExternalServiceType;
                    } | {
                        kind: "module";
                        adapterType: string;
                        declaredCredential: string;
                    };
                    name: string;
                    entry: {
                        kind: "fields";
                        values: Record<string, string>;
                    } | {
                        kind: "claim";
                        claimToken: string;
                    } | {
                        kind: "made-by-listen-fire";
                        baseUrl?: string | undefined;
                    };
                    use?: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[] | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: string;
            }>;
            change: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                    entry: {
                        kind: "fields";
                        values: Record<string, string>;
                    } | {
                        kind: "claim";
                        claimToken: string;
                    } | {
                        kind: "made-by-listen-fire";
                        baseUrl?: string | undefined;
                    };
                };
                _input_out: {
                    id: string;
                    entry: {
                        kind: "fields";
                        values: Record<string, string>;
                    } | {
                        kind: "claim";
                        claimToken: string;
                    } | {
                        kind: "made-by-listen-fire";
                        baseUrl?: string | undefined;
                    };
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: string;
            }>;
            addCredential: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    name: string;
                    use?: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[] | undefined;
                } & ({
                    type: ExternalServiceType.AFFINITY;
                    credentials: {
                        apiKey: string;
                        baseUrl?: string | undefined;
                        webhookSignatureKey?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.ATTIO;
                    credentials: {
                        accessToken: string;
                        baseUrl?: string | undefined;
                        apiTokenId?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.SLACK;
                    credentials: {
                        accessToken: string;
                        teamId?: string | undefined;
                        enterpriseId?: string | undefined;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.AIRTABLE;
                    credentials: {
                        accessToken: string;
                        refreshToken: string;
                        accessTokenExpiresAt: string;
                        refreshTokenExpiresAt: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.GOOGLE;
                    credentials: {
                        accessToken: string;
                        refreshToken: string;
                        expiresAt: number;
                        accountEmail?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.GOOGLE_GMAIL;
                    credentials: {
                        refreshToken: string;
                        baseUrl?: string | undefined;
                    } | {
                        mailbox: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.DROPBOX;
                    credentials: {
                        accessToken: string;
                        refreshToken: string;
                        expiresAt: number;
                    };
                } | {
                    type: ExternalServiceType.GRANOLA;
                    credentials: {
                        apiKey: string;
                    };
                } | {
                    type: ExternalServiceType.EVERTRACE;
                    credentials: {
                        apiKey: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.DEALROOM;
                    credentials: {
                        apiKey: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.MCP;
                    credentials: {
                        url: string;
                        token: string;
                        header?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.NATIVE_VALUATIONS | ExternalServiceType.NATIVE_KNOWLEDGE;
                    baseUrl?: string | undefined;
                } | {
                    type: ExternalServiceType;
                    claimToken: string;
                });
                _input_out: {
                    name: string;
                    use?: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[] | undefined;
                } & ({
                    type: ExternalServiceType.AFFINITY;
                    credentials: {
                        apiKey: string;
                        baseUrl?: string | undefined;
                        webhookSignatureKey?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.ATTIO;
                    credentials: {
                        accessToken: string;
                        baseUrl?: string | undefined;
                        apiTokenId?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.SLACK;
                    credentials: {
                        accessToken: string;
                        teamId?: string | undefined;
                        enterpriseId?: string | undefined;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.AIRTABLE;
                    credentials: {
                        accessToken: string;
                        refreshToken: string;
                        accessTokenExpiresAt: string;
                        refreshTokenExpiresAt: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.GOOGLE;
                    credentials: {
                        accessToken: string;
                        refreshToken: string;
                        expiresAt: number;
                        accountEmail?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.GOOGLE_GMAIL;
                    credentials: {
                        refreshToken: string;
                        baseUrl?: string | undefined;
                    } | {
                        mailbox: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.DROPBOX;
                    credentials: {
                        accessToken: string;
                        refreshToken: string;
                        expiresAt: number;
                    };
                } | {
                    type: ExternalServiceType.GRANOLA;
                    credentials: {
                        apiKey: string;
                    };
                } | {
                    type: ExternalServiceType.EVERTRACE;
                    credentials: {
                        apiKey: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.DEALROOM;
                    credentials: {
                        apiKey: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.MCP;
                    credentials: {
                        url: string;
                        token: string;
                        header?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.NATIVE_VALUATIONS | ExternalServiceType.NATIVE_KNOWLEDGE;
                    baseUrl?: string | undefined;
                } | {
                    type: ExternalServiceType;
                    claimToken: string;
                });
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, void>;
            updateCredential: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                    name: string;
                } & ({
                    type: ExternalServiceType.AFFINITY;
                    credentials: {
                        apiKey: string;
                        baseUrl?: string | undefined;
                        webhookSignatureKey?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.ATTIO;
                    credentials: {
                        accessToken: string;
                        baseUrl?: string | undefined;
                        apiTokenId?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.SLACK;
                    credentials: {
                        accessToken: string;
                        teamId?: string | undefined;
                        enterpriseId?: string | undefined;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.AIRTABLE;
                    credentials: {
                        accessToken: string;
                        refreshToken: string;
                        accessTokenExpiresAt: string;
                        refreshTokenExpiresAt: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.GOOGLE;
                    credentials: {
                        accessToken: string;
                        refreshToken: string;
                        expiresAt: number;
                        accountEmail?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.GOOGLE_GMAIL;
                    credentials: {
                        refreshToken: string;
                        baseUrl?: string | undefined;
                    } | {
                        mailbox: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.DROPBOX;
                    credentials: {
                        accessToken: string;
                        refreshToken: string;
                        expiresAt: number;
                    };
                } | {
                    type: ExternalServiceType.GRANOLA;
                    credentials: {
                        apiKey: string;
                    };
                } | {
                    type: ExternalServiceType.EVERTRACE;
                    credentials: {
                        apiKey: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.DEALROOM;
                    credentials: {
                        apiKey: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.MCP;
                    credentials: {
                        url: string;
                        token: string;
                        header?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.NATIVE_VALUATIONS;
                    baseUrl?: string | undefined;
                } | {
                    type: ExternalServiceType;
                    claimToken: string;
                });
                _input_out: {
                    id: string;
                    name: string;
                } & ({
                    type: ExternalServiceType.AFFINITY;
                    credentials: {
                        apiKey: string;
                        baseUrl?: string | undefined;
                        webhookSignatureKey?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.ATTIO;
                    credentials: {
                        accessToken: string;
                        baseUrl?: string | undefined;
                        apiTokenId?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.SLACK;
                    credentials: {
                        accessToken: string;
                        teamId?: string | undefined;
                        enterpriseId?: string | undefined;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.AIRTABLE;
                    credentials: {
                        accessToken: string;
                        refreshToken: string;
                        accessTokenExpiresAt: string;
                        refreshTokenExpiresAt: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.GOOGLE;
                    credentials: {
                        accessToken: string;
                        refreshToken: string;
                        expiresAt: number;
                        accountEmail?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.GOOGLE_GMAIL;
                    credentials: {
                        refreshToken: string;
                        baseUrl?: string | undefined;
                    } | {
                        mailbox: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.DROPBOX;
                    credentials: {
                        accessToken: string;
                        refreshToken: string;
                        expiresAt: number;
                    };
                } | {
                    type: ExternalServiceType.GRANOLA;
                    credentials: {
                        apiKey: string;
                    };
                } | {
                    type: ExternalServiceType.EVERTRACE;
                    credentials: {
                        apiKey: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.DEALROOM;
                    credentials: {
                        apiKey: string;
                        baseUrl?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.MCP;
                    credentials: {
                        url: string;
                        token: string;
                        header?: string | undefined;
                    };
                } | {
                    type: ExternalServiceType.NATIVE_VALUATIONS;
                    baseUrl?: string | undefined;
                } | {
                    type: ExternalServiceType;
                    claimToken: string;
                });
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, void>;
            deleteCredential: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                };
                _input_out: {
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, void>;
            connectMethods: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, Partial<Record<ExternalServiceType, ConnectMethod>>>;
            slackConnectUrl: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, string | undefined>;
            airtableConnectUrl: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, string | undefined>;
            attioConnectUrl: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, string | undefined>;
            googleConnectUrl: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, string | undefined>;
            gmailConnectPolicy: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                method: "oauth" | "delegated";
                signIn: boolean;
            }>;
            gmailConnectUrl: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, string | undefined>;
            dropboxConnectUrl: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, string | undefined>;
            attioListObjects: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    credentialsId?: string | null | undefined;
                };
                _input_out: {
                    credentialsId?: string | null | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: string;
                name: string;
                singular: string;
                slug: string | null;
            }[]>;
            listEntryPoints: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    ref: {
                        kind: "knowledge-graph";
                    } | {
                        kind: "adapter";
                        adapterType: string;
                        credentialsId?: string | null | undefined;
                    } | {
                        kind: "generic";
                        shape: {
                            properties: Record<string, unknown>;
                            edges: Record<string, {
                                target: unknown;
                            }>;
                        };
                    } | {
                        kind: "generic_reference";
                        tg_id: unknown;
                    } | {
                        kind: "dynamic";
                        adapterKind: string;
                        credentialsId: string | null;
                        objectType?: string | undefined;
                    } | {
                        kind: "static";
                        schemaTypeId: string;
                    } | {
                        kind: "unset";
                    };
                    credentialsId?: string | undefined;
                };
                _input_out: {
                    ref: {
                        kind: "knowledge-graph";
                    } | {
                        kind: "adapter";
                        adapterType: string;
                        credentialsId?: string | null | undefined;
                    } | {
                        kind: "generic";
                        shape: {
                            properties: Record<string, engine_contracts_catalog.ExpressionType>;
                            edges: Record<string, {
                                target: engine_contracts_catalog.ExpressionType;
                            }>;
                        };
                    } | {
                        kind: "generic_reference";
                        tg_id: string & {
                            readonly __brand: "TranslationGraphId";
                        };
                    } | {
                        kind: "dynamic";
                        adapterKind: string;
                        credentialsId: string | null;
                        objectType?: string | undefined;
                    } | {
                        kind: "static";
                        schemaTypeId: string;
                    } | {
                        kind: "unset";
                    };
                    credentialsId?: string | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                entries: never[];
                runtimeCapabilities: null;
                supportedTriggers: never[];
            } | {
                entries: {
                    typeId: string;
                    displayName: string;
                    writable: boolean;
                    readable: boolean;
                    bounded?: boolean | undefined;
                    boundedBy?: string[] | undefined;
                    delivery?: "connection" | "scope" | "polled" | undefined;
                    pollEverySeconds?: number | undefined;
                    carries?: string[] | undefined;
                    scopedBy?: string | undefined;
                    attributes?: boolean | undefined;
                    addressed?: boolean | undefined;
                    membersChange?: "pushed" | {
                        relistEverySeconds: number;
                    } | undefined;
                    description?: string | undefined;
                    externalId?: string | undefined;
                    scope?: "self-configured" | "inherits-parent-config" | undefined;
                    labelTemplate?: string | undefined;
                    collectionName?: string | undefined;
                    listenable?: boolean | undefined;
                    cursor?: boolean | undefined;
                    identity?: string | undefined;
                    version?: string | undefined;
                    capability?: {
                        supportsLimit: boolean;
                        filter?: "bounded" | "native" | undefined;
                        order?: "bounded" | "native" | undefined;
                        naturalOrder?: {
                            field: string;
                            direction: "asc" | "desc";
                        } | undefined;
                    } | undefined;
                }[];
                runtimeCapabilities: engine_contracts_adapter.RuntimeCapabilities;
                supportedTriggers: readonly ("mutation" | "extraction" | "snapshot" | "poll" | "changes-feed" | "webhook")[];
            }>;
            describeTypes: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    ref: {
                        kind: "knowledge-graph";
                    } | {
                        kind: "adapter";
                        adapterType: string;
                        credentialsId?: string | null | undefined;
                    } | {
                        kind: "generic";
                        shape: {
                            properties: Record<string, unknown>;
                            edges: Record<string, {
                                target: unknown;
                            }>;
                        };
                    } | {
                        kind: "generic_reference";
                        tg_id: unknown;
                    } | {
                        kind: "dynamic";
                        adapterKind: string;
                        credentialsId: string | null;
                        objectType?: string | undefined;
                    } | {
                        kind: "static";
                        schemaTypeId: string;
                    } | {
                        kind: "unset";
                    };
                    typeIds: string[];
                    credentialsId?: string | undefined;
                };
                _input_out: {
                    ref: {
                        kind: "knowledge-graph";
                    } | {
                        kind: "adapter";
                        adapterType: string;
                        credentialsId?: string | null | undefined;
                    } | {
                        kind: "generic";
                        shape: {
                            properties: Record<string, engine_contracts_catalog.ExpressionType>;
                            edges: Record<string, {
                                target: engine_contracts_catalog.ExpressionType;
                            }>;
                        };
                    } | {
                        kind: "generic_reference";
                        tg_id: string & {
                            readonly __brand: "TranslationGraphId";
                        };
                    } | {
                        kind: "dynamic";
                        adapterKind: string;
                        credentialsId: string | null;
                        objectType?: string | undefined;
                    } | {
                        kind: "static";
                        schemaTypeId: string;
                    } | {
                        kind: "unset";
                    };
                    typeIds: string[];
                    credentialsId?: string | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, Record<string, {
                typeId: string;
                displayName: string;
                fields: {
                    fieldId: string;
                    displayName: string;
                    kind: "string" | "number" | "boolean" | "record" | "date" | "file" | "enum" | "json" | "owned" | "reference";
                    writable: boolean;
                    required: boolean;
                    enumValues?: string[] | undefined;
                    knownValues?: string[] | undefined;
                    knownValuePattern?: string | undefined;
                    referenceTargetType?: string | undefined;
                    readable?: boolean | undefined;
                    pinned?: boolean | undefined;
                    anchor?: {
                        kind: "node";
                    } | {
                        kind: "edge";
                        edgeTypeId: string;
                        side: "target" | "source";
                    } | undefined;
                    cardinality?: "one" | "many" | undefined;
                    uiHint?: "string" | "number" | "boolean" | "date" | "select" | "prompt" | "json" | "textarea" | undefined;
                    hideOn?: "root" | "child" | undefined;
                    placeholder?: string | undefined;
                    description?: string | undefined;
                    functions?: {
                        name: string;
                        displayName: string;
                        summary: string;
                        params: {
                            name: string;
                            kind: "string" | "value";
                            doc: string;
                            variadic?: boolean | undefined;
                        }[];
                        returnKind?: "string" | "number" | "boolean" | "record" | "date" | "file" | "enum" | "json" | "owned" | "reference" | undefined;
                        effects?: {
                            reads?: string[] | undefined;
                            writes?: string[] | undefined;
                            ai?: boolean | undefined;
                            now?: boolean | undefined;
                            suspend?: boolean | undefined;
                        } | undefined;
                    }[] | undefined;
                    capability?: {
                        filterOperators?: ("in" | "contains" | "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "exists" | "within" | "containsAny")[] | undefined;
                        orderable?: boolean | undefined;
                    } | undefined;
                    owned?: {
                        name: string;
                        allowPattern?: string | undefined;
                        format?: "timeZone" | "cron" | undefined;
                    } | undefined;
                    record?: {
                        typeId: string;
                    } | undefined;
                    mayBeAbsent?: boolean | undefined;
                    brands?: string[] | undefined;
                    changedIn?: {
                        release: string;
                        note: string;
                        unchangedValues?: string[] | undefined;
                    } | undefined;
                }[];
                references: {
                    fieldId: string;
                    targetTypeId: string;
                    cardinality: "one" | "many";
                    genericOver?: {
                        field: string;
                        onNonLiteral?: "error" | "warn" | undefined;
                    } | undefined;
                    literalsFrom?: {
                        at: string[];
                        from: string;
                    }[] | undefined;
                    answerShapeFrom?: string | undefined;
                    bounded?: boolean | undefined;
                    boundedBy?: string[] | undefined;
                    delivery?: "connection" | "scope" | "polled" | undefined;
                    pollEverySeconds?: number | undefined;
                    carries?: string[] | undefined;
                    scopedBy?: string | undefined;
                    attributes?: boolean | undefined;
                    addressed?: boolean | undefined;
                    membersChange?: "pushed" | {
                        relistEverySeconds: number;
                    } | undefined;
                    targetTypeIds?: string[] | undefined;
                    required?: boolean | undefined;
                    direction?: "outgoing" | "incoming" | undefined;
                    name?: string | undefined;
                    description?: string | undefined;
                    edgeFields?: {
                        fieldId: string;
                        displayName: string;
                        kind: "string" | "number" | "boolean" | "record" | "date" | "file" | "enum" | "json" | "owned" | "reference";
                        writable: boolean;
                        required: boolean;
                        enumValues?: string[] | undefined;
                        knownValues?: string[] | undefined;
                        knownValuePattern?: string | undefined;
                        referenceTargetType?: string | undefined;
                        readable?: boolean | undefined;
                        pinned?: boolean | undefined;
                        anchor?: {
                            kind: "node";
                        } | {
                            kind: "edge";
                            edgeTypeId: string;
                            side: "target" | "source";
                        } | undefined;
                        cardinality?: "one" | "many" | undefined;
                        uiHint?: "string" | "number" | "boolean" | "date" | "select" | "prompt" | "json" | "textarea" | undefined;
                        hideOn?: "root" | "child" | undefined;
                        placeholder?: string | undefined;
                        description?: string | undefined;
                        functions?: {
                            name: string;
                            displayName: string;
                            summary: string;
                            params: {
                                name: string;
                                kind: "string" | "value";
                                doc: string;
                                variadic?: boolean | undefined;
                            }[];
                            returnKind?: "string" | "number" | "boolean" | "record" | "date" | "file" | "enum" | "json" | "owned" | "reference" | undefined;
                            effects?: {
                                reads?: string[] | undefined;
                                writes?: string[] | undefined;
                                ai?: boolean | undefined;
                                now?: boolean | undefined;
                                suspend?: boolean | undefined;
                            } | undefined;
                        }[] | undefined;
                        capability?: {
                            filterOperators?: ("in" | "contains" | "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "exists" | "within" | "containsAny")[] | undefined;
                            orderable?: boolean | undefined;
                        } | undefined;
                        owned?: {
                            name: string;
                            allowPattern?: string | undefined;
                            format?: "timeZone" | "cron" | undefined;
                        } | undefined;
                        record?: {
                            typeId: string;
                        } | undefined;
                        mayBeAbsent?: boolean | undefined;
                        brands?: string[] | undefined;
                        changedIn?: {
                            release: string;
                            note: string;
                            unchangedValues?: string[] | undefined;
                        } | undefined;
                    }[] | undefined;
                    backingFields?: string[] | undefined;
                    capability?: {
                        supportsLimit: boolean;
                        filter?: "bounded" | "native" | undefined;
                        order?: "bounded" | "native" | undefined;
                        naturalOrder?: {
                            field: string;
                            direction: "asc" | "desc";
                        } | undefined;
                    } | undefined;
                    sequenced?: "arrival" | "document" | "chronological" | undefined;
                    readable?: boolean | undefined;
                    subject?: boolean | undefined;
                    writable?: boolean | undefined;
                    linkable?: boolean | undefined;
                    ephemeral?: boolean | undefined;
                    requiresLiveRecord?: boolean | undefined;
                    listenable?: boolean | undefined;
                    cursor?: boolean | undefined;
                    identity?: string | undefined;
                    version?: string | undefined;
                }[];
                description?: string | undefined;
                externalId?: string | undefined;
                labelTemplate?: string | undefined;
                scope?: "self-configured" | "inherits-parent-config" | undefined;
                lazyFields?: boolean | undefined;
                uniquenessConstraints?: {
                    any: {
                        all: {
                            field: string;
                            fuzzy?: boolean | undefined;
                        }[];
                    }[];
                } | undefined;
                supportsFuzzyResolution?: boolean | string[] | undefined;
                uniquenessAuthorable?: boolean | undefined;
                deletable?: boolean | undefined;
                discriminatedWrite?: {
                    discriminant: string;
                    variantTypes: Record<string, string>;
                } | undefined;
                writeUnion?: {
                    variants: {
                        name: string;
                        fields: string[];
                    }[];
                } | undefined;
            }>>;
        }>;
        controlTower: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            listParkedRuns: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, ParkedRunSummary[]>;
            listAskRecords: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, AskRecordSummary[]>;
            answerAskRecord: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    askId: string;
                    answer?: unknown;
                };
                _input_out: {
                    askId: string;
                    answer?: unknown;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                askId: string;
                state: string;
            }>;
            abortRun: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    runId: string;
                };
                _input_out: {
                    runId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                runId: string;
            }>;
            resumeRun: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    runId: string;
                };
                _input_out: {
                    runId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                runId: string;
                resumed: number;
            }>;
            listRunHistory: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    automationId?: string | undefined;
                    outcome?: "running" | "failed" | "all" | undefined;
                    since?: string | undefined;
                    cursor?: string | undefined;
                    limit?: number | undefined;
                };
                _input_out: {
                    automationId?: string | undefined;
                    outcome?: "running" | "failed" | "all" | undefined;
                    since?: string | undefined;
                    cursor?: string | undefined;
                    limit?: number | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, RunHistoryPage>;
            runPage: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    runId: string;
                };
                _input_out: {
                    runId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, RunPage>;
            rerunPreview: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    runId: string;
                };
                _input_out: {
                    runId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, RerunPreview>;
            rerun: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    runId: string;
                };
                _input_out: {
                    runId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, RerunResult>;
        }>;
        googleSheets: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            pickerToken: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    credentialsId: string;
                } | {
                    credentialName: string;
                };
                _input_out: {
                    credentialsId: string;
                } | {
                    credentialName: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, string>;
            grant: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: ({
                    credentialsId: string;
                } | {
                    credentialName: string;
                }) & {
                    spreadsheetId: string;
                    name?: string | undefined;
                };
                _input_out: ({
                    credentialsId: string;
                } | {
                    credentialName: string;
                }) & {
                    spreadsheetId: string;
                    name?: string | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                granted: true;
            }>;
            listGrants: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    credentialsId: string;
                } | {
                    credentialName: string;
                };
                _input_out: {
                    credentialsId: string;
                } | {
                    credentialName: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, GrantedSpreadsheet[]>;
            revoke: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: ({
                    credentialsId: string;
                } | {
                    credentialName: string;
                }) & {
                    spreadsheetId: string;
                };
                _input_out: ({
                    credentialsId: string;
                } | {
                    credentialName: string;
                }) & {
                    spreadsheetId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                revoked: true;
            }>;
        }>;
        graphExplorer: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            listTeams: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, GraphExplorerTeam[]>;
            listInstances: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    teamId?: string | undefined;
                } | undefined;
                _input_out: {
                    teamId?: string | undefined;
                } | undefined;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, GraphExplorerInstance[]>;
            walk: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    adapterType: string;
                    credentialsId?: string | undefined;
                    position?: string | undefined;
                    forceRefresh?: boolean | undefined;
                    teamId?: string | undefined;
                };
                _input_out: {
                    adapterType: string;
                    credentialsId?: string | undefined;
                    position?: string | undefined;
                    forceRefresh?: boolean | undefined;
                    teamId?: string | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, GraphExplorerHop>;
        }>;
        handbook: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            getShelf: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                books: LibraryBook[];
            }>;
        }>;
        home: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            getDashboard: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, DashboardPayload>;
        }>;
        investments: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            getPortfolioInvestments: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    filter: {
                        name?: string | null | undefined;
                        portfolioIds?: string[] | null | undefined;
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        raisedFrom?: string | null | undefined;
                        raisedTo?: string | null | undefined;
                        coInvestors?: string[] | null | undefined;
                        themes?: string[] | null | undefined;
                        geos?: string[] | null | undefined;
                        entityTypes?: ("COMPANY" | "FUND" | "NATURAL_PERSON" | "SPV" | "ESOP" | "PORTFOLIO_COMPANY")[] | null | undefined;
                    };
                    config: {
                        portfolioIds?: string[] | null | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationDate?: string | null | undefined;
                        showDetails?: boolean | null | undefined;
                        aggregation?: "investment" | "company" | undefined;
                    };
                    grouping?: "investment_date" | "moic" | "fair_value" | "total_value" | null | undefined;
                    lens?: "investment" | "holdings" | undefined;
                };
                _input_out: {
                    filter: {
                        name?: string | null | undefined;
                        portfolioIds?: string[] | null | undefined;
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        raisedFrom?: string | null | undefined;
                        raisedTo?: string | null | undefined;
                        coInvestors?: string[] | null | undefined;
                        themes?: string[] | null | undefined;
                        geos?: string[] | null | undefined;
                        entityTypes?: ("COMPANY" | "FUND" | "NATURAL_PERSON" | "SPV" | "ESOP" | "PORTFOLIO_COMPANY")[] | null | undefined;
                    };
                    config: {
                        aggregation: "investment" | "company";
                        portfolioIds?: string[] | null | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationDate?: string | null | undefined;
                        showDetails?: boolean | null | undefined;
                    };
                    lens: "investment" | "holdings";
                    grouping?: "investment_date" | "moic" | "fair_value" | "total_value" | null | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                items: {
                    totalInvested: number | null;
                    currentValueCurrency: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK";
                    moic: number | null;
                    unrealizedValue: number;
                    realizedValue: number;
                    realizedCash: number;
                    totalValue: number;
                    retainedAll: number;
                    retainedInCompany: number;
                    holdsRetainedAssets: boolean;
                    holdsTrackingAssets: boolean;
                    carriesSwapValue: boolean;
                    name: string;
                    slug: string | null;
                    image_url: string | null;
                    country: string | null;
                    personal_website: string | null;
                    short_description: string | null;
                    acquired_by_legal_entity_id: LegalEntityId | null;
                    legal_entity_id: LegalEntityId;
                    investment_ids: string[];
                    investments: {
                        id: string;
                        date: Date;
                        type: string;
                    }[];
                    is_exited: unknown;
                    first_invested_at: Date | null;
                    point_of_contact: {
                        id: UserId | null;
                        name: string | null;
                        image_url: string | null;
                    };
                    acquirer: {
                        id: LegalEntityId | null;
                        name: string | null;
                        image_url: string | null;
                        slug: string | null;
                    };
                    acquired_by: {
                        id: string;
                        name: string;
                        image_url: string | null;
                        slug: string | null;
                    }[];
                    attributions: {
                        name: string;
                        image_url: string | null;
                    }[];
                    investors: {
                        name: string;
                        image_url: string | null;
                    }[];
                    co_investors: {
                        id: string;
                        name: string;
                    }[] | null;
                    description?: string | null | undefined;
                    themes?: string[] | null | undefined;
                    latest_round?: {
                        date: Date;
                        name: string;
                        raisedAmount: number | null;
                        raisedCurrency: CurrencyIsoCode | null;
                        valuationAmount: number | null;
                        valuationCurrency: CurrencyIsoCode | null;
                        valuationType: ValuationType | null;
                    } | null | undefined;
                    matches_name_filter?: boolean | undefined;
                }[];
                totals: {
                    moic: number | null;
                    currency: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK";
                    totalInvested: number;
                    unrealizedValue: number;
                    realizedValue: number;
                    totalValue: number;
                };
            }>;
            getInvestmentCalculation: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    investments: {
                        id: string;
                        date: unknown;
                    }[];
                    config: {
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationDate?: string | null | undefined;
                    };
                };
                _input_out: {
                    investments: {
                        id: string;
                        date: Date | null;
                    }[];
                    config: {
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationDate?: string | null | undefined;
                    };
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                message: ProcessMessage[];
            }>;
            getPortfolioTotals: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    filter: {
                        name?: string | null | undefined;
                        portfolioIds?: string[] | null | undefined;
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        raisedFrom?: string | null | undefined;
                        raisedTo?: string | null | undefined;
                        coInvestors?: string[] | null | undefined;
                        themes?: string[] | null | undefined;
                        geos?: string[] | null | undefined;
                        entityTypes?: ("COMPANY" | "FUND" | "NATURAL_PERSON" | "SPV" | "ESOP" | "PORTFOLIO_COMPANY")[] | null | undefined;
                    };
                    config: {
                        portfolioIds?: string[] | null | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationDate?: string | null | undefined;
                        aggregation?: "investment" | "company" | undefined;
                    };
                };
                _input_out: {
                    filter: {
                        name?: string | null | undefined;
                        portfolioIds?: string[] | null | undefined;
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        raisedFrom?: string | null | undefined;
                        raisedTo?: string | null | undefined;
                        coInvestors?: string[] | null | undefined;
                        themes?: string[] | null | undefined;
                        geos?: string[] | null | undefined;
                        entityTypes?: ("COMPANY" | "FUND" | "NATURAL_PERSON" | "SPV" | "ESOP" | "PORTFOLIO_COMPANY")[] | null | undefined;
                    };
                    config: {
                        aggregation: "investment" | "company";
                        portfolioIds?: string[] | null | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationDate?: string | null | undefined;
                    };
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                totalInvested: number;
                unrealizedValue: number;
                realizedValue: number;
                totalValue: number;
                moic: number | null;
                currency: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK";
            }>;
            updatePointOfContact: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    legalEntityId: string;
                    pointOfContactUserId?: string | null | undefined;
                };
                _input_out: {
                    legalEntityId: string;
                    pointOfContactUserId?: string | null | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, void>;
            getCountryOptions: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    filter: {
                        name?: string | null | undefined;
                        portfolioIds?: string[] | null | undefined;
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        raisedFrom?: string | null | undefined;
                        raisedTo?: string | null | undefined;
                        coInvestors?: string[] | null | undefined;
                        themes?: string[] | null | undefined;
                        geos?: string[] | null | undefined;
                        entityTypes?: ("COMPANY" | "FUND" | "NATURAL_PERSON" | "SPV" | "ESOP" | "PORTFOLIO_COMPANY")[] | null | undefined;
                    };
                    config: {
                        portfolioIds?: string[] | null | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationDate?: string | null | undefined;
                        showDetails?: boolean | null | undefined;
                    };
                };
                _input_out: {
                    filter: {
                        name?: string | null | undefined;
                        portfolioIds?: string[] | null | undefined;
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        raisedFrom?: string | null | undefined;
                        raisedTo?: string | null | undefined;
                        coInvestors?: string[] | null | undefined;
                        themes?: string[] | null | undefined;
                        geos?: string[] | null | undefined;
                        entityTypes?: ("COMPANY" | "FUND" | "NATURAL_PERSON" | "SPV" | "ESOP" | "PORTFOLIO_COMPANY")[] | null | undefined;
                    };
                    config: {
                        portfolioIds?: string[] | null | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationDate?: string | null | undefined;
                        showDetails?: boolean | null | undefined;
                    };
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, string[] | undefined>;
            getYearOptions: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    filter: {
                        name?: string | null | undefined;
                        portfolioIds?: string[] | null | undefined;
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        raisedFrom?: string | null | undefined;
                        raisedTo?: string | null | undefined;
                        coInvestors?: string[] | null | undefined;
                        themes?: string[] | null | undefined;
                        geos?: string[] | null | undefined;
                        entityTypes?: ("COMPANY" | "FUND" | "NATURAL_PERSON" | "SPV" | "ESOP" | "PORTFOLIO_COMPANY")[] | null | undefined;
                    };
                    config: {
                        portfolioIds?: string[] | null | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationDate?: string | null | undefined;
                        showDetails?: boolean | null | undefined;
                    };
                    scope?: "investment" | "company" | undefined;
                };
                _input_out: {
                    filter: {
                        name?: string | null | undefined;
                        portfolioIds?: string[] | null | undefined;
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        raisedFrom?: string | null | undefined;
                        raisedTo?: string | null | undefined;
                        coInvestors?: string[] | null | undefined;
                        themes?: string[] | null | undefined;
                        geos?: string[] | null | undefined;
                        entityTypes?: ("COMPANY" | "FUND" | "NATURAL_PERSON" | "SPV" | "ESOP" | "PORTFOLIO_COMPANY")[] | null | undefined;
                    };
                    config: {
                        portfolioIds?: string[] | null | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationDate?: string | null | undefined;
                        showDetails?: boolean | null | undefined;
                    };
                    scope: "investment" | "company";
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, string[] | undefined>;
            getCSVExport: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    filter: {
                        name?: string | null | undefined;
                        portfolioIds?: string[] | null | undefined;
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        raisedFrom?: string | null | undefined;
                        raisedTo?: string | null | undefined;
                        coInvestors?: string[] | null | undefined;
                        themes?: string[] | null | undefined;
                        geos?: string[] | null | undefined;
                        entityTypes?: ("COMPANY" | "FUND" | "NATURAL_PERSON" | "SPV" | "ESOP" | "PORTFOLIO_COMPANY")[] | null | undefined;
                    };
                    config: {
                        portfolioIds?: string[] | null | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationDate?: string | null | undefined;
                        showDetails?: boolean | null | undefined;
                        aggregation?: "investment" | "company" | null | undefined;
                    };
                    grouping: "investment_date" | "moic" | "fair_value" | "total_value";
                };
                _input_out: {
                    filter: {
                        name?: string | null | undefined;
                        portfolioIds?: string[] | null | undefined;
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        raisedFrom?: string | null | undefined;
                        raisedTo?: string | null | undefined;
                        coInvestors?: string[] | null | undefined;
                        themes?: string[] | null | undefined;
                        geos?: string[] | null | undefined;
                        entityTypes?: ("COMPANY" | "FUND" | "NATURAL_PERSON" | "SPV" | "ESOP" | "PORTFOLIO_COMPANY")[] | null | undefined;
                    };
                    config: {
                        portfolioIds?: string[] | null | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationDate?: string | null | undefined;
                        showDetails?: boolean | null | undefined;
                        aggregation?: "investment" | "company" | null | undefined;
                    };
                    grouping: "investment_date" | "moic" | "fair_value" | "total_value";
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, Record<string, string | number | null | undefined>[]>;
            getPerCompanyMovementExport: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    filter: {
                        name?: string | null | undefined;
                        portfolioIds?: string[] | null | undefined;
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        raisedFrom?: string | null | undefined;
                        raisedTo?: string | null | undefined;
                        coInvestors?: string[] | null | undefined;
                        themes?: string[] | null | undefined;
                        geos?: string[] | null | undefined;
                        entityTypes?: ("COMPANY" | "FUND" | "NATURAL_PERSON" | "SPV" | "ESOP" | "PORTFOLIO_COMPANY")[] | null | undefined;
                    };
                    config: {
                        portfolioIds?: string[] | null | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationDate?: string | null | undefined;
                        showDetails?: boolean | null | undefined;
                    };
                    range: {
                        from: string;
                        to: string;
                    };
                };
                _input_out: {
                    filter: {
                        name?: string | null | undefined;
                        portfolioIds?: string[] | null | undefined;
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        raisedFrom?: string | null | undefined;
                        raisedTo?: string | null | undefined;
                        coInvestors?: string[] | null | undefined;
                        themes?: string[] | null | undefined;
                        geos?: string[] | null | undefined;
                        entityTypes?: ("COMPANY" | "FUND" | "NATURAL_PERSON" | "SPV" | "ESOP" | "PORTFOLIO_COMPANY")[] | null | undefined;
                    };
                    config: {
                        portfolioIds?: string[] | null | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationDate?: string | null | undefined;
                        showDetails?: boolean | null | undefined;
                    };
                    range: {
                        from: string;
                        to: string;
                    };
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, Record<string, string | number | null | undefined>[]>;
        }>;
        journey: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            funnel: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    subject: "user" | "team";
                };
                _input_out: {
                    subject: "user" | "team";
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                subject: "user";
                steps: readonly ["signed_up", "mcp_connected", "first_mcp_call", "first_automation_saved"];
                counts: {
                    signed_up: number;
                    mcp_connected: number;
                    first_mcp_call: number;
                    first_automation_saved: number;
                };
                launchAt: Date;
            } | {
                subject: "team";
                steps: readonly ["created", "first_automation_saved", "first_run"];
                counts: {
                    first_automation_saved: number;
                    created: number;
                    first_run: number;
                };
                launchAt: Date;
            }>;
            list: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    subject: "user" | "team";
                    stuckAt?: "signed_up" | "mcp_connected" | "first_mcp_call" | "first_automation_saved" | "created" | "first_run" | null | undefined;
                    limit?: number | undefined;
                    cursor?: string | undefined;
                };
                _input_out: {
                    subject: "user" | "team";
                    limit: number;
                    stuckAt?: "signed_up" | "mcp_connected" | "first_mcp_call" | "first_automation_saved" | "created" | "first_run" | null | undefined;
                    cursor?: string | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                rows: {
                    mcp_connected_at: Date | null;
                    first_mcp_call_at: Date | null;
                    first_mcp_tool: string | null;
                    first_automation_saved_at: Date | null;
                    id: UserId;
                    label: string;
                    created_at: Date;
                }[];
                nextCursor: string | null;
            } | {
                rows: {
                    first_automation_saved_at: Date | null;
                    first_run_at: Date | null;
                    id: TeamId;
                    label: string;
                    created_at: Date;
                }[];
                nextCursor: string | null;
            }>;
        }>;
        knowledge: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            ontology: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
                ctx: {
                    authorise: () => Promise<void>;
                };
                meta: object;
                errorShape: {
                    message: string;
                    code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                    data: _trpc_server_dist_error_formatter.DefaultErrorData;
                };
                transformer: _trpc_server.DefaultDataTransformer;
            }>, {
                onResourceChange: _trpc_server.BuildProcedure<"subscription", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        kinds?: ("movement" | "ontology" | "kg-data")[] | undefined;
                    };
                    _input_out: {
                        kinds?: ("movement" | "ontology" | "kg-data")[] | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, _trpc_server_observable.Observable<{
                    kind: "ontology" | "movement" | "kg-data";
                    teamId: string;
                    source: "agent" | "user" | "api" | "pipeline";
                    action: string;
                    resourceId?: string;
                    originId?: string;
                }, unknown>>;
                getNodeTypes: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: typeof _trpc_server.unsetMarker;
                    _input_out: typeof _trpc_server.unsetMarker;
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    description: string;
                    id: NodeTypeId;
                    name: string;
                    created_at: Date;
                    updated_at: Date;
                    category: NodeTypeCategory;
                    display_name_template: string | null;
                    display_name_expression: unknown;
                    sort_order: number;
                }[]>;
                getNodeType: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    description: string;
                    id: NodeTypeId;
                    name: string;
                    created_at: Date;
                    updated_at: Date;
                    category: NodeTypeCategory;
                    display_name_template: string | null;
                    display_name_expression: unknown;
                }>;
                createNodeType: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        name: string;
                        category: NodeTypeCategory;
                        description?: string | undefined;
                    };
                    _input_out: {
                        name: string;
                        description: string;
                        category: NodeTypeCategory;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: NodeTypeId;
                    name: string;
                    category: NodeTypeCategory;
                }>;
                updateNodeType: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                        name?: string | undefined;
                        description?: string | undefined;
                        category?: NodeTypeCategory | undefined;
                        displayNameTemplate?: string | null | undefined;
                        displayNameExpression?: any;
                        uniquenessConstraints?: any;
                    };
                    _input_out: {
                        id: string;
                        name?: string | undefined;
                        description?: string | undefined;
                        category?: NodeTypeCategory | undefined;
                        displayNameTemplate?: string | null | undefined;
                        displayNameExpression?: any;
                        uniquenessConstraints?: any;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: NodeTypeId;
                    name: string;
                    category: NodeTypeCategory;
                }>;
                deleteNodeType: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: NodeTypeId;
                }>;
                getPropertyTypes: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeTypeId?: string | undefined;
                        edgeTypeId?: string | undefined;
                    };
                    _input_out: {
                        nodeTypeId?: string | undefined;
                        edgeTypeId?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    writable_by: string[] | null;
                    description: string;
                    id: PropertyTypeId;
                    name: string;
                    created_at: Date;
                    updated_at: Date;
                    identity: PropertyIdentity;
                    cardinality: PropertyCardinality;
                    sort_order: number;
                    node_type_id: NodeTypeId | null;
                    edge_type_id: EdgeTypeId | null;
                    value_type: PropertyValueType;
                    evaluation_strategy: EvaluationStrategy;
                    enum_values: string[] | null;
                }[]>;
                createPropertyType: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        name: string;
                        valueType: PropertyValueType;
                        evaluationStrategy: EvaluationStrategy;
                        nodeTypeId?: string | undefined;
                        edgeTypeId?: string | undefined;
                        description?: string | undefined;
                        identity?: PropertyIdentity | undefined;
                        cardinality?: PropertyCardinality | undefined;
                        enumValues?: string[] | null | undefined;
                        writableBy?: EvidenceType[] | null | undefined;
                    };
                    _input_out: {
                        name: string;
                        description: string;
                        valueType: PropertyValueType;
                        identity: PropertyIdentity;
                        evaluationStrategy: EvaluationStrategy;
                        cardinality: PropertyCardinality;
                        enumValues: string[] | null;
                        writableBy: EvidenceType[] | null;
                        nodeTypeId?: string | undefined;
                        edgeTypeId?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: PropertyTypeId;
                    name: string;
                    node_type_id: NodeTypeId | null;
                    edge_type_id: EdgeTypeId | null;
                }>;
                updatePropertyType: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                        nodeTypeId?: string | undefined;
                        edgeTypeId?: string | undefined;
                        name?: string | undefined;
                        description?: string | undefined;
                        valueType?: PropertyValueType | undefined;
                        identity?: PropertyIdentity | undefined;
                        evaluationStrategy?: EvaluationStrategy | undefined;
                        cardinality?: PropertyCardinality | undefined;
                        enumValues?: string[] | null | undefined;
                        writableBy?: EvidenceType[] | null | undefined;
                    };
                    _input_out: {
                        id: string;
                        nodeTypeId?: string | undefined;
                        edgeTypeId?: string | undefined;
                        name?: string | undefined;
                        description?: string | undefined;
                        valueType?: PropertyValueType | undefined;
                        identity?: PropertyIdentity | undefined;
                        evaluationStrategy?: EvaluationStrategy | undefined;
                        cardinality?: PropertyCardinality | undefined;
                        enumValues?: string[] | null | undefined;
                        writableBy?: EvidenceType[] | null | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: PropertyTypeId;
                    name: string;
                    node_type_id: NodeTypeId | null;
                }>;
                deletePropertyType: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: PropertyTypeId;
                }>;
                reorderPropertyTypes: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        ids: string[];
                    };
                    _input_out: {
                        ids: string[];
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                }>;
                getEdgeTypes: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: typeof _trpc_server.unsetMarker;
                    _input_out: typeof _trpc_server.unsetMarker;
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    source_node_type_id: NodeTypeId;
                    description: string;
                    id: EdgeTypeId;
                    created_at: Date;
                    updated_at: Date;
                    scopes: boolean;
                    required: boolean;
                    filters: unknown;
                    sort_order: number;
                    outbound_name: string;
                    inbound_name: string;
                    target_node_type_id: NodeTypeId;
                    edge_group: string | null;
                    source_node_type_name: string | null;
                    target_node_type_name: string | null;
                }[]>;
                getEdgeType: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    source_node_type_id: NodeTypeId;
                    description: string;
                    id: EdgeTypeId;
                    created_at: Date;
                    updated_at: Date;
                    scopes: boolean;
                    required: boolean;
                    filters: unknown;
                    outbound_name: string;
                    inbound_name: string;
                    target_node_type_id: NodeTypeId;
                    edge_group: string | null;
                    source_node_type_name: string | null;
                    target_node_type_name: string | null;
                }>;
                createEdgeType: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        outboundName: string;
                        inboundName: string;
                        sourceNodeTypeId: string;
                        targetNodeTypeId: string;
                        description?: string | undefined;
                        required?: boolean | undefined;
                        scopes?: boolean | undefined;
                        filters?: {
                            side: "target" | "source";
                            property: string;
                            value: string;
                        }[] | undefined;
                        edgeGroup?: string | null | undefined;
                    };
                    _input_out: {
                        outboundName: string;
                        inboundName: string;
                        description: string;
                        sourceNodeTypeId: string;
                        targetNodeTypeId: string;
                        required: boolean;
                        scopes: boolean;
                        filters: {
                            side: "target" | "source";
                            property: string;
                            value: string;
                        }[];
                        edgeGroup?: string | null | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: EdgeTypeId;
                    outbound_name: string;
                    inbound_name: string;
                }>;
                updateEdgeType: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                        outboundName?: string | undefined;
                        inboundName?: string | undefined;
                        description?: string | undefined;
                        sourceNodeTypeId?: string | undefined;
                        targetNodeTypeId?: string | undefined;
                        required?: boolean | undefined;
                        scopes?: boolean | undefined;
                        filters?: {
                            side: "target" | "source";
                            property: string;
                            value: string;
                        }[] | undefined;
                        edgeGroup?: string | null | undefined;
                    };
                    _input_out: {
                        id: string;
                        outboundName?: string | undefined;
                        inboundName?: string | undefined;
                        description?: string | undefined;
                        sourceNodeTypeId?: string | undefined;
                        targetNodeTypeId?: string | undefined;
                        required?: boolean | undefined;
                        scopes?: boolean | undefined;
                        filters?: {
                            side: "target" | "source";
                            property: string;
                            value: string;
                        }[] | undefined;
                        edgeGroup?: string | null | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: EdgeTypeId;
                    outbound_name: string;
                    inbound_name: string;
                }>;
                deleteEdgeType: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: EdgeTypeId;
                }>;
                createEdgeGroup: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        name: string;
                        sourceNodeTypeId: string;
                        targetNodeTypeIds: string[];
                        description?: string | undefined;
                        required?: boolean | undefined;
                        scopes?: boolean | undefined;
                    };
                    _input_out: {
                        name: string;
                        description: string;
                        sourceNodeTypeId: string;
                        targetNodeTypeIds: string[];
                        required: boolean;
                        scopes: boolean;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: EdgeTypeId;
                    outbound_name: string;
                    inbound_name: string;
                }[]>;
                updateEdgeGroup: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        edgeGroup: string;
                        name?: string | undefined;
                        description?: string | undefined;
                        required?: boolean | undefined;
                        scopes?: boolean | undefined;
                        targetNodeTypeIds?: string[] | undefined;
                    };
                    _input_out: {
                        edgeGroup: string;
                        name?: string | undefined;
                        description?: string | undefined;
                        required?: boolean | undefined;
                        scopes?: boolean | undefined;
                        targetNodeTypeIds?: string[] | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    ok: boolean;
                }>;
                deleteEdgeGroup: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        edgeGroup: string;
                    };
                    _input_out: {
                        edgeGroup: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    deleted: number;
                }>;
                getOntologySummary: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: typeof _trpc_server.unsetMarker;
                    _input_out: typeof _trpc_server.unsetMarker;
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    nodeTypes: {
                        description: string;
                        id: NodeTypeId;
                        name: string;
                        category: NodeTypeCategory;
                        icon_svg: string | null;
                        display_name_template: string | null;
                        display_name_expression: unknown;
                        sort_order: number;
                        uniqueness_constraints: unknown;
                    }[];
                    edgeTypes: {
                        description: string;
                        id: EdgeTypeId;
                        scopes: boolean;
                        required: boolean;
                        filters: unknown;
                        sort_order: number;
                        outbound_name: string;
                        inbound_name: string;
                        source_node_type_id: NodeTypeId;
                        target_node_type_id: NodeTypeId;
                        edge_group: string | null;
                    }[];
                    propertyTypes: {
                        writable_by: string[] | null;
                        description: string;
                        id: PropertyTypeId;
                        name: string;
                        identity: PropertyIdentity;
                        cardinality: PropertyCardinality;
                        sort_order: number;
                        node_type_id: NodeTypeId | null;
                        edge_type_id: EdgeTypeId | null;
                        value_type: PropertyValueType;
                        evaluation_strategy: EvaluationStrategy;
                        enum_values: string[] | null;
                    }[];
                }>;
                getTemplates: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: typeof _trpc_server.unsetMarker;
                    _input_out: typeof _trpc_server.unsetMarker;
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    key: string;
                    name: string;
                    description: string;
                    preview: string[];
                }[]>;
                materializeTemplate: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        templateKey: string;
                    };
                    _input_out: {
                        templateKey: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, MaterializeResult>;
                generateNodeIcon: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeTypeId: string;
                    };
                    _input_out: {
                        nodeTypeId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    svg: string;
                }>;
            }>;
            graph: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
                ctx: {
                    authorise: () => Promise<void>;
                };
                meta: object;
                errorShape: {
                    message: string;
                    code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                    data: _trpc_server_dist_error_formatter.DefaultErrorData;
                };
                transformer: _trpc_server.DefaultDataTransformer;
            }>, {
                getNodes: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeTypeId: string;
                        search?: string | undefined;
                        limit?: number | undefined;
                        offset?: number | undefined;
                    };
                    _input_out: {
                        nodeTypeId: string;
                        limit: number;
                        offset: number;
                        search?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    nodes: {
                        display_value: string | null;
                        node_type_id: NodeTypeId;
                        id: NodeId;
                        created_at: Date;
                        updated_at: Date;
                        node_type_name: string | null;
                    }[];
                    total: number;
                }>;
                getNodesTable: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeTypeId: string;
                        search?: string | undefined;
                        filters?: unknown[] | undefined;
                        filterConjunction?: "and" | "or" | undefined;
                        limit?: number | undefined;
                        offset?: number | undefined;
                        sortBy?: string | undefined;
                        sortDirection?: "asc" | "desc" | undefined;
                    };
                    _input_out: {
                        nodeTypeId: string;
                        filterConjunction: "and" | "or";
                        limit: number;
                        offset: number;
                        sortDirection: "asc" | "desc";
                        search?: string | undefined;
                        filters?: ({
                            columnId: string;
                            operator: "in" | "contains" | "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "not_contains" | "starts_with" | "ends_with" | "is_empty" | "is_not_empty";
                            value?: string | number | boolean | null | undefined;
                            values?: string[] | undefined;
                            negated?: boolean | undefined;
                        } & {
                            group?: {
                                conjunction: "and" | "or";
                                filters: ({
                                    columnId: string;
                                    operator: "in" | "contains" | "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "not_contains" | "starts_with" | "ends_with" | "is_empty" | "is_not_empty";
                                    value?: string | number | boolean | null | undefined;
                                    values?: string[] | undefined;
                                    negated?: boolean | undefined;
                                } & any)[];
                            };
                        })[] | undefined;
                        sortBy?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    columns: {
                        id: PropertyTypeId;
                        name: string;
                        identity: PropertyIdentity;
                        value_type: PropertyValueType;
                        enum_values: string[] | null;
                    }[];
                    rows: {
                        id: NodeId;
                        createdAt: Date;
                        updatedAt: Date;
                        values: Record<string, string | number | boolean | null>;
                        scopingValues: Record<string, {
                            parentName: string;
                            parentNodeId: string;
                        }>;
                        displayName: string | null;
                    }[];
                    total: number;
                    scopingColumns: {
                        edgeTypeId: EdgeTypeId;
                        edgeTypeName: string;
                        targetNodeTypeName: string;
                    }[];
                    propertyIds: Record<string, Record<string, string>>;
                    hasDisplayName: boolean;
                }>;
                parseNaturalLanguageFilter: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        query: string;
                        columns: {
                            id: string;
                            name: string;
                            value_type: string;
                            enum_values?: string[] | null | undefined;
                        }[];
                    };
                    _input_out: {
                        query: string;
                        columns: {
                            id: string;
                            name: string;
                            value_type: string;
                            enum_values?: string[] | null | undefined;
                        }[];
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, ({
                    columnId: string;
                    operator: "in" | "contains" | "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "not_contains" | "starts_with" | "ends_with" | "is_empty" | "is_not_empty";
                    value?: string | number | boolean | null | undefined;
                    values?: string[] | undefined;
                    negated?: boolean | undefined;
                } & {
                    group?: {
                        conjunction: "and" | "or";
                        filters: ({
                            columnId: string;
                            operator: "in" | "contains" | "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "not_contains" | "starts_with" | "ends_with" | "is_empty" | "is_not_empty";
                            value?: string | number | boolean | null | undefined;
                            values?: string[] | undefined;
                            negated?: boolean | undefined;
                        } & any)[];
                    };
                })[]>;
                saveFilter: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeTypeId: string;
                        filters: unknown[];
                        conjunction?: "and" | "or" | undefined;
                    };
                    _input_out: {
                        nodeTypeId: string;
                        filters: ({
                            columnId: string;
                            operator: "in" | "contains" | "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "not_contains" | "starts_with" | "ends_with" | "is_empty" | "is_not_empty";
                            value?: string | number | boolean | null | undefined;
                            values?: string[] | undefined;
                            negated?: boolean | undefined;
                        } & {
                            group?: {
                                conjunction: "and" | "or";
                                filters: ({
                                    columnId: string;
                                    operator: "in" | "contains" | "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "not_contains" | "starts_with" | "ends_with" | "is_empty" | "is_not_empty";
                                    value?: string | number | boolean | null | undefined;
                                    values?: string[] | undefined;
                                    negated?: boolean | undefined;
                                } & any)[];
                            };
                        })[];
                        conjunction: "and" | "or";
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: SavedFilterId;
                }>;
                getFilter: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: SavedFilterId;
                    nodeTypeId: NodeTypeId;
                    filters: ({
                        columnId: string;
                        operator: "in" | "contains" | "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "not_contains" | "starts_with" | "ends_with" | "is_empty" | "is_not_empty";
                        value?: string | number | boolean | null | undefined;
                        values?: string[] | undefined;
                        negated?: boolean | undefined;
                    } & {
                        group?: {
                            conjunction: "and" | "or";
                            filters: ({
                                columnId: string;
                                operator: "in" | "contains" | "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "not_contains" | "starts_with" | "ends_with" | "is_empty" | "is_not_empty";
                                value?: string | number | boolean | null | undefined;
                                values?: string[] | undefined;
                                negated?: boolean | undefined;
                            } & any)[];
                        };
                    })[];
                    conjunction: "and" | "or";
                } | null>;
                getNode: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    display_value: string | null;
                    properties: {
                        value_text: string | null;
                        value_number: string | null;
                        value_date: Date | null;
                        value_boolean: boolean | null;
                        value_json: unknown;
                        value_type: PropertyValueType;
                        property_id: PropertyId;
                        property_type_id: PropertyTypeId;
                        property_name: string;
                    }[];
                    outgoingEdges: {
                        target_display_value: string | null;
                        target_node_type_name: string;
                        edge_type_id: EdgeTypeId;
                        edge_id: EdgeId;
                        edge_type_outbound_name: string;
                        edge_type_inbound_name: string;
                        target_node_id: NodeId;
                        target_node_type_id: NodeTypeId;
                    }[];
                    incomingEdges: {
                        source_display_value: string | null;
                        source_node_type_name: string;
                        edge_type_id: EdgeTypeId;
                        edge_id: EdgeId;
                        edge_type_outbound_name: string;
                        edge_type_inbound_name: string;
                        source_node_id: NodeId;
                        source_node_type_id: NodeTypeId;
                    }[];
                    edgeProperties: {
                        edge_id: EdgeId | null;
                        value_text: string | null;
                        value_number: string | null;
                        value_date: Date | null;
                        value_boolean: boolean | null;
                        value_json: unknown;
                        value_type: PropertyValueType;
                        property_id: PropertyId;
                        property_type_id: PropertyTypeId;
                        property_name: string;
                    }[];
                    node_type_id: NodeTypeId;
                    id: NodeId;
                    created_at: Date;
                    updated_at: Date;
                    start_date: Date;
                    end_date: Date;
                    category: NodeTypeCategory | null;
                    node_type_name: string | null;
                }>;
                getPropertyEvidence: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        propertyId: string;
                    };
                    _input_out: {
                        propertyId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    description: string;
                    id: EvidenceId;
                    type: EvidenceType;
                    created_at: Date;
                    excerpt: string | null;
                    linked_object_id: LinkedObjectId | null;
                    linked_object_field: string | null;
                    resource_id: string | null;
                }[]>;
                getNodeEvidence: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeId: string;
                    };
                    _input_out: {
                        nodeId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    target_name: string | null;
                    target_type: "edge" | "property";
                    description: string;
                    id: EvidenceId;
                    type: EvidenceType;
                    created_at: Date;
                    excerpt: string | null;
                    edge_id: EdgeId | null;
                    property_id: PropertyId | null;
                    resource_id: string | null;
                }[]>;
                getEdgeEvidence: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        edgeId: string;
                    };
                    _input_out: {
                        edgeId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    description: string;
                    id: EvidenceId;
                    type: EvidenceType;
                    created_at: Date;
                    excerpt: string | null;
                    linked_object_id: LinkedObjectId | null;
                    linked_object_field: string | null;
                    resource_id: string | null;
                }[]>;
                getEvidenceSource: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        resourceId: string;
                    };
                    _input_out: {
                        resourceId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: ResourceId;
                    name: string;
                    type: ResourceType;
                    url: string | null;
                    content: string | null;
                }>;
                getNodeChanges: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeId: string;
                        limit?: number | undefined;
                        cursor?: string | undefined;
                    };
                    _input_out: {
                        nodeId: string;
                        limit: number;
                        cursor?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    changes: {
                        created_by_name: string | null;
                        property_id: PropertyId | null;
                        id: ChangeId;
                        kind: ChangeKind;
                        created_at: Date;
                        source: ChangeSource;
                        edge_id: EdgeId | null;
                        created_by: string | null;
                        request_id: string;
                        evidence_id: EvidenceId | null;
                        old_value: unknown;
                        new_value: unknown;
                        property_name: string | null;
                    }[];
                    nextCursor: ChangeId | null;
                }>;
                getEdgeChanges: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        edgeId: string;
                        limit?: number | undefined;
                        cursor?: string | undefined;
                    };
                    _input_out: {
                        edgeId: string;
                        limit: number;
                        cursor?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    changes: {
                        created_by_name: string | null;
                        property_id: PropertyId | null;
                        id: ChangeId;
                        kind: ChangeKind;
                        created_at: Date;
                        source: ChangeSource;
                        edge_id: EdgeId | null;
                        created_by: string | null;
                        request_id: string;
                        evidence_id: EvidenceId | null;
                        old_value: unknown;
                        new_value: unknown;
                        property_name: string | null;
                    }[];
                    nextCursor: ChangeId | null;
                }>;
                getPropertyTimeline: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        propertyId: string;
                    };
                    _input_out: {
                        propertyId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, ({
                    type: "evidence";
                    id: string;
                    evidenceType: string;
                    description: string | null;
                    excerpt: string | null;
                    resourceId: string | null;
                    context: {
                        adapterLabel: string | null;
                        triggerType: string | null;
                    } | null;
                    createdAt: Date | string;
                } | {
                    type: "change";
                    id: string;
                    source: string;
                    kind: string;
                    oldValue: unknown;
                    newValue: unknown;
                    createdByName: string | null;
                    createdAt: Date | string;
                })[]>;
                createUserEdit: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        propertyId: string;
                        description: string;
                        valueText?: string | null | undefined;
                        valueNumber?: string | null | undefined;
                        valueDate?: string | null | undefined;
                        valueBoolean?: boolean | null | undefined;
                        valueJson?: unknown;
                    };
                    _input_out: {
                        propertyId: string;
                        description: string;
                        valueText?: string | null | undefined;
                        valueNumber?: string | null | undefined;
                        valueDate?: string | null | undefined;
                        valueBoolean?: boolean | null | undefined;
                        valueJson?: unknown;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: EvidenceId;
                    type: EvidenceType;
                    description: string;
                    created_at: Date;
                } | null>;
                regeneratePropertyValue: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        propertyId: string;
                    };
                    _input_out: {
                        propertyId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                }>;
                createProperty: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeId: string;
                        propertyTypeId: string;
                        valueText?: string | null | undefined;
                        valueNumber?: string | null | undefined;
                        valueDate?: string | null | undefined;
                        valueBoolean?: boolean | null | undefined;
                    };
                    _input_out: {
                        nodeId: string;
                        propertyTypeId: string;
                        valueText?: string | null | undefined;
                        valueNumber?: string | null | undefined;
                        valueDate?: string | null | undefined;
                        valueBoolean?: boolean | null | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: PropertyId;
                    property_type_id: PropertyTypeId;
                } | null>;
                createNode: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeTypeId: string;
                        properties?: {
                            propertyTypeId: string;
                            valueText?: string | null | undefined;
                            valueNumber?: string | null | undefined;
                            valueDate?: string | null | undefined;
                            valueBoolean?: boolean | null | undefined;
                            valueJson?: unknown;
                        }[] | undefined;
                    };
                    _input_out: {
                        nodeTypeId: string;
                        properties: {
                            propertyTypeId: string;
                            valueText?: string | null | undefined;
                            valueNumber?: string | null | undefined;
                            valueDate?: string | null | undefined;
                            valueBoolean?: boolean | null | undefined;
                            valueJson?: unknown;
                        }[];
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: NodeId;
                    created_at: Date;
                    updated_at: Date;
                    node_type_id: NodeTypeId;
                }>;
                deleteNode: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: NodeId;
                }>;
                createEdge: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        edgeTypeId: string;
                        sourceNodeId: string;
                        targetNodeId: string;
                    };
                    _input_out: {
                        edgeTypeId: string;
                        sourceNodeId: string;
                        targetNodeId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: EdgeId;
                    edge_type_id: EdgeTypeId;
                    source_node_id: NodeId;
                    target_node_id: NodeId;
                }>;
                deleteEdge: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: EdgeId;
                }>;
                bulkDeleteNodes: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        ids: string[];
                    };
                    _input_out: {
                        ids: string[];
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    deleted: number;
                }>;
                bulkUpdateProperty: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeIds: string[];
                        propertyTypeId: string;
                        valueText?: string | null | undefined;
                        valueNumber?: string | null | undefined;
                        valueDate?: string | null | undefined;
                        valueBoolean?: boolean | null | undefined;
                    };
                    _input_out: {
                        nodeIds: string[];
                        propertyTypeId: string;
                        valueText?: string | null | undefined;
                        valueNumber?: string | null | undefined;
                        valueDate?: string | null | undefined;
                        valueBoolean?: boolean | null | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    updated: number;
                    created: number;
                }>;
                getEdgeTypesForNode: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeTypeId: string;
                    };
                    _input_out: {
                        nodeTypeId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    outgoing: {
                        id: EdgeTypeId;
                        outbound_name: string;
                        inbound_name: string;
                        target_node_type_id: NodeTypeId;
                        target_node_type_name: string;
                    }[];
                    incoming: {
                        source_node_type_id: NodeTypeId;
                        id: EdgeTypeId;
                        outbound_name: string;
                        inbound_name: string;
                        source_node_type_name: string;
                    }[];
                }>;
                searchNodes: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeTypeId: string;
                        search: string;
                        limit?: number | undefined;
                        excludeIds?: string[] | undefined;
                    };
                    _input_out: {
                        nodeTypeId: string;
                        search: string;
                        limit: number;
                        excludeIds: string[];
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    display_value: string | null;
                    id: NodeId;
                }[]>;
                mergeNodes: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        targetNodeId: string;
                        sourceNodeId: string;
                    };
                    _input_out: {
                        targetNodeId: string;
                        sourceNodeId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    mergedNodeId: NodeId;
                }>;
                getLinkedObjects: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeId: string;
                    };
                    _input_out: {
                        nodeId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    data: unknown;
                    id: LinkedObjectId;
                    updated_at: Date;
                    source: LinkedObjectSource;
                    external_id: string;
                    adapter_type: string;
                    external_object_type: string | null;
                    fetched_at: Date | null;
                }[]>;
                createManualLinkedObject: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeId: string;
                        adapterType: string;
                        externalId: string;
                        externalObjectType?: string | undefined;
                    };
                    _input_out: {
                        nodeId: string;
                        adapterType: string;
                        externalId: string;
                        externalObjectType?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, void>;
                deleteLinkedObject: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, void>;
                getLinkedResources: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeId: string;
                    };
                    _input_out: {
                        nodeId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: ResourceId;
                    type: ResourceType;
                    name: string;
                    url: string | null;
                    created_at: Date;
                    document_id: DocumentId | null;
                    payload_data: unknown;
                    raw_text: string | null;
                }[]>;
                getEdge: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        edgeId: string;
                    };
                    _input_out: {
                        edgeId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    source_display_value: string | null;
                    target_display_value: string | null;
                    properties: {
                        value_text: string | null;
                        value_number: string | null;
                        value_date: Date | null;
                        value_boolean: boolean | null;
                        value_json: unknown;
                        value_type: PropertyValueType;
                        property_id: PropertyId;
                        property_type_id: PropertyTypeId;
                        property_name: string;
                    }[];
                    propertyTypes: {
                        id: PropertyTypeId;
                        name: string;
                        identity: PropertyIdentity;
                        value_type: PropertyValueType;
                        enum_values: string[] | null;
                    }[];
                    duplicates: {
                        id: EdgeId;
                        created_at: Date;
                    }[];
                    id: EdgeId;
                    created_at: Date;
                    outbound_name: string;
                    inbound_name: string;
                    source_node_type_name: string;
                    target_node_type_name: string;
                    edge_type_id: EdgeTypeId;
                    source_node_id: NodeId;
                    target_node_id: NodeId;
                    target_node_type_id: NodeTypeId;
                    source_node_type_id: NodeTypeId;
                }>;
                createEdgeProperty: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        edgeId: string;
                        propertyTypeId: string;
                        valueText?: string | null | undefined;
                        valueNumber?: string | null | undefined;
                        valueDate?: string | null | undefined;
                        valueBoolean?: boolean | null | undefined;
                    };
                    _input_out: {
                        edgeId: string;
                        propertyTypeId: string;
                        valueText?: string | null | undefined;
                        valueNumber?: string | null | undefined;
                        valueDate?: string | null | undefined;
                        valueBoolean?: boolean | null | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: PropertyId;
                    property_type_id: PropertyTypeId;
                } | null>;
                updateEdgeTarget: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        edgeId: string;
                        direction: "target" | "source";
                        newNodeId: string;
                    };
                    _input_out: {
                        edgeId: string;
                        direction: "target" | "source";
                        newNodeId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: EdgeId;
                }>;
                mergeEdge: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        targetEdgeId: string;
                        sourceEdgeId: string;
                    };
                    _input_out: {
                        targetEdgeId: string;
                        sourceEdgeId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    mergedEdgeId: EdgeId;
                }>;
                getNodeDisplayNames: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        nodeIds: string[];
                    };
                    _input_out: {
                        nodeIds: string[];
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: string;
                    displayName: string | null;
                }[]>;
                globalSearch: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        search: string;
                        limit?: number | undefined;
                    };
                    _input_out: {
                        search: string;
                        limit: number;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    nodeId: string;
                    nodeTypeId: string;
                    nodeTypeName: string;
                    category: string;
                    iconSvg: string | null;
                    displayValue: string | null;
                }[]>;
            }>;
            recipe: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
                ctx: {
                    authorise: () => Promise<void>;
                };
                meta: object;
                errorShape: {
                    message: string;
                    code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                    data: _trpc_server_dist_error_formatter.DefaultErrorData;
                };
                transformer: _trpc_server.DefaultDataTransformer;
            }>, {
                list: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: typeof _trpc_server.unsetMarker;
                    _input_out: typeof _trpc_server.unsetMarker;
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    description: string;
                    id: RecipeId;
                    name: string;
                    created_at: Date;
                    updated_at: Date;
                    instructions: string;
                }[]>;
                get: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    description: string;
                    id: RecipeId;
                    name: string;
                    created_at: Date;
                    updated_at: Date;
                    instructions: string;
                }>;
                create: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        name: string;
                        instructions: string;
                        description?: string | undefined;
                    };
                    _input_out: {
                        name: string;
                        description: string;
                        instructions: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    description: string;
                    id: RecipeId;
                    name: string;
                    instructions: string;
                }>;
                update: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                        name?: string | undefined;
                        description?: string | undefined;
                        instructions?: string | undefined;
                    };
                    _input_out: {
                        id: string;
                        name?: string | undefined;
                        description?: string | undefined;
                        instructions?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    description: string;
                    id: RecipeId;
                    name: string;
                    instructions: string;
                }>;
                delete: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                }>;
            }>;
            cypherAgent: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
                ctx: {
                    authorise: () => Promise<void>;
                };
                meta: object;
                errorShape: {
                    message: string;
                    code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                    data: _trpc_server_dist_error_formatter.DefaultErrorData;
                };
                transformer: _trpc_server.DefaultDataTransformer;
            }>, {
                generate: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        description: string;
                        conversationHistory?: {
                            role: "user" | "assistant";
                            content: string;
                        }[] | undefined;
                    };
                    _input_out: {
                        description: string;
                        conversationHistory?: {
                            role: "user" | "assistant";
                            content: string;
                        }[] | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    query: null;
                    explanation: string;
                    parseError?: undefined;
                } | {
                    query: string;
                    explanation: string;
                    parseError: string;
                } | {
                    query: string;
                    explanation: string;
                    parseError?: undefined;
                }>;
                getSchemaForDisplay: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: typeof _trpc_server.unsetMarker;
                    _input_out: typeof _trpc_server.unsetMarker;
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    nodeTypes: {
                        name: string;
                        properties: {
                            name: string;
                            type: string;
                            identity: string;
                            enumValues?: string[];
                        }[];
                    }[];
                    edgeTypes: {
                        name: string;
                        source: string;
                        target: string;
                        properties: {
                            name: string;
                            type: string;
                        }[];
                    }[];
                }>;
                execute: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        query: string;
                    };
                    _input_out: {
                        query: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, CypherResult>;
            }>;
        }>;
        movement: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            catalog: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, MovementCatalogResponse>;
            check: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    source: string;
                    id?: string | undefined;
                    languageVersion?: string | undefined;
                };
                _input_out: {
                    source: string;
                    id?: string | undefined;
                    languageVersion?: string | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                diagnostics: AuthoringDiagnostic[];
            }>;
            complete: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    source: string;
                    offset: number;
                    id?: string | undefined;
                    languageVersion?: string | undefined;
                };
                _input_out: {
                    source: string;
                    offset: number;
                    id?: string | undefined;
                    languageVersion?: string | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, movement_lang_index.Completions>;
            hover: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    source: string;
                    offset: number;
                    id?: string | undefined;
                    languageVersion?: string | undefined;
                };
                _input_out: {
                    source: string;
                    offset: number;
                    id?: string | undefined;
                    languageVersion?: string | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, movement_lang_index.HoverCard | null>;
            definition: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    source: string;
                    offset: number;
                    id?: string | undefined;
                    languageVersion?: string | undefined;
                };
                _input_out: {
                    source: string;
                    offset: number;
                    id?: string | undefined;
                    languageVersion?: string | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, movement_lang_index.Definition | null>;
            outline: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    source: string;
                    id: string;
                };
                _input_out: {
                    source: string;
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, MovementListenOutline>;
            catalogForSource: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    source: string;
                };
                _input_out: {
                    source: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, TeamCatalogSnapshot>;
            describeInstance: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    adapter: string;
                    credentialName?: string | undefined;
                    types?: string[] | undefined;
                    position?: string | undefined;
                    mentions?: string[] | undefined;
                    forceRefresh?: boolean | undefined;
                };
                _input_out: {
                    adapter: string;
                    credentialName?: string | undefined;
                    types?: string[] | undefined;
                    position?: string | undefined;
                    mentions?: string[] | undefined;
                    forceRefresh?: boolean | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, DescribedInstance>;
            save: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    source: string;
                    id?: string | undefined;
                    name?: string | undefined;
                    baseUpdatedAt?: string | undefined;
                    acknowledgeErrors?: boolean | undefined;
                    statements?: unknown;
                    intent?: "create" | undefined;
                };
                _input_out: {
                    source: string;
                    id?: string | undefined;
                    name?: string | undefined;
                    baseUpdatedAt?: string | undefined;
                    acknowledgeErrors?: boolean | undefined;
                    statements?: Partial<CreationStatements> | undefined;
                    intent?: "create" | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, SaveMovementResult & {
                dependentChecks: DependentCheckResult[] | null;
            }>;
            get: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                };
                _input_out: {
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, (MovementDetail & {
                facets: MovementFileFacets;
                dependents: MovementDependent[];
                languageRoute: MovementLanguageRoute;
            }) | null>;
            diagram: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                };
                _input_out: {
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, DiagramResult | null>;
            list: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, ((Omit<MovementListItem, "listeners"> & {
                locked: false;
                usedBy: number;
                listeners: (MovementListenerInfo & {
                    lastRun: MovementRunItem | null;
                })[];
                onlyYou: boolean;
            }) | {
                locked: true;
                id: string;
                name: string;
            })[]>;
            delete: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                };
                _input_out: {
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                deleted: boolean;
            }>;
            runs: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    movementId: string;
                };
                _input_out: {
                    movementId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, MovementRunItem[]>;
            events: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    movementId: string;
                };
                _input_out: {
                    movementId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, MovementEventItem[]>;
            runNow: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                    text?: string | undefined;
                    files?: {
                        filename: string;
                        contentType: string;
                        contentBase64: string;
                    }[] | undefined;
                    requestId?: string | undefined;
                };
                _input_out: {
                    id: string;
                    text?: string | undefined;
                    files?: {
                        filename: string;
                        contentType: string;
                        contentBase64: string;
                    }[] | undefined;
                    requestId?: string | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, MovementRunAsyncResult>;
            runWithEvent: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                    deliveryId: string;
                    arrivalIndex: number;
                };
                _input_out: {
                    id: string;
                    deliveryId: string;
                    arrivalIndex: number;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, MovementRunNowFailure | RunWithEventStarted>;
            runStatus: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    runId: string;
                };
                _input_out: {
                    runId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, MovementRunStatus | {
                error: string;
            }>;
        }>;
        note: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            extractNotionpPageContent: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    url: string;
                };
                _input_out: {
                    url: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, string | null>;
        }>;
        ops: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            vapidPublicKey: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, string | null>;
            registerDevice: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    endpoint: string;
                    keys: {
                        p256dh: string;
                        auth: string;
                    };
                    deviceLabel?: string | undefined;
                };
                _input_out: {
                    endpoint: string;
                    keys: {
                        p256dh: string;
                        auth: string;
                    };
                    deviceLabel?: string | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                ok: boolean;
            }>;
            summary: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                running: number;
                parked: number;
                needsAttention: number;
                teamsActive: number;
                runsToday: number;
            }>;
            listFeed: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    type?: OpsEventType | undefined;
                    severity?: OpsSeverity | undefined;
                    needsAttention?: boolean | undefined;
                    limit?: number | undefined;
                    cursor?: string | undefined;
                };
                _input_out: {
                    limit: number;
                    type?: OpsEventType | undefined;
                    severity?: OpsSeverity | undefined;
                    needsAttention?: boolean | undefined;
                    cursor?: string | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                items: {
                    team_name: string | null;
                    id: OpsEventId;
                    type: OpsEventType;
                    title: string;
                    created_at: Date;
                    updated_at: Date | null;
                    team_id: string | null;
                    status: OpsRunStatus | null;
                    severity: OpsSeverity;
                    request_id: string | null;
                    resolved_at: Date | null;
                }[];
                nextCursor: string | null;
            }>;
            listRunThread: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    runId: string;
                };
                _input_out: {
                    runId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: OpsEventId;
                type: OpsEventType;
                title: string;
                created_at: Date;
                detail: unknown;
                severity: OpsSeverity;
            }[]>;
            getEvent: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                };
                _input_out: {
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: OpsEventId;
                type: OpsEventType;
                title: string;
                created_at: Date;
                updated_at: Date | null;
                team_id: string | null;
                detail: unknown;
                status: OpsRunStatus | null;
                severity: OpsSeverity;
                request_id: string | null;
                entity_refs: unknown;
                parent_run_id: string | null;
                resolved_at: Date | null;
                team_name: string | null;
            } | undefined>;
            setResolved: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                    resolved: boolean;
                };
                _input_out: {
                    id: string;
                    resolved: boolean;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                resolved_at: Date | null;
            }>;
            translateEvent: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                };
                _input_out: {
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                goal: string;
                friction: string;
            }>;
        }>;
        plugins: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            list: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, PluginCatalogEntry[]>;
        }>;
        portfolio: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            company: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
                ctx: {
                    authorise: () => Promise<void>;
                };
                meta: object;
                errorShape: {
                    message: string;
                    code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                    data: _trpc_server_dist_error_formatter.DefaultErrorData;
                };
                transformer: _trpc_server.DefaultDataTransformer;
            }>, {
                getAllPortfolios: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: typeof _trpc_server.unsetMarker;
                    _input_out: typeof _trpc_server.unsetMarker;
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                    _meta: object;
                }, {
                    description: string | null;
                    id: string;
                    type: _prisma_client.$Enums.LegalEntityType | null;
                    teamId: string | null;
                    name: string;
                    personalWebsite: string | null;
                    createdAt: Date;
                    updatedAt: Date;
                    slug: string | null;
                    country: string | null;
                    city: string | null;
                    locations: string[];
                    stages: string[];
                    themes: string[];
                    linkedin: string | null;
                    customers: string[];
                    markets: string[];
                    email: string | null;
                    identifiers: string[];
                    sectors: string[];
                    imageUrl: string | null;
                    isPublic: boolean;
                    inferredThesis: string | null;
                    publicProfileId: string | null;
                    operatedByProfileId: string | null;
                    businessModels: string[];
                    shortDescription: string | null;
                    investmentStatus: _prisma_client.$Enums.InvestmentStatus;
                    descriptorsGeos: string[];
                    descriptorsInvestorTypes: string[];
                    descriptorsMiscTags: string[];
                    descriptorsStages: string[];
                    summaryForSimilaritySearch: string | null;
                    marketShort: string | null;
                    linkedinData: _prisma_client_runtime_library.JsonValue | null;
                    isOwnInvestingEntity: boolean | null;
                    companyMetricsId: string | null;
                    companyProfileId: string | null;
                    investingEntityId: string | null;
                    isDeprecated: boolean | null;
                    isPortfolio: boolean | null;
                    legalName: string | null;
                    alsoKnownAs: string | null;
                    acquiredByLegalEntityId: string | null;
                    underlyingCompanyId: string | null;
                    customValues: _prisma_client_runtime_library.JsonValue | null;
                    pointOfContactUserId: string | null;
                    acquiredAt: Date | null;
                    acquiredEventId: string | null;
                    legalStatus: _prisma_client.$Enums.CompanyLegalStatus;
                    otherNames: string[];
                    sentimentScore: number | null;
                    visibilityScore: number | null;
                    invitationCode: string | null;
                    experimentsActives: string[];
                    wordIdentifier: string | null;
                }[]>;
                convertTransaction: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        transactionId: string;
                        assetId: string;
                        conversionDate: string;
                        conversionPrice: string;
                        numShares: string;
                        shareClass: string;
                        currency: string;
                        interest?: string | undefined;
                    };
                    _input_out: {
                        transactionId: string;
                        assetId: string;
                        conversionDate: string;
                        conversionPrice: string;
                        numShares: string;
                        shareClass: string;
                        currency: string;
                        interest?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: string;
                    teamId: string;
                    createdAt: Date;
                    updatedAt: Date;
                    investmentId: string | null;
                    closeDate: Date;
                    eventId: string | null;
                    convertedToId: string | null;
                    dueToRightsFromAssetId: string | null;
                } & {
                    equityAssetId: string;
                    convertibleAssetId: string;
                    issuingLegalEntityId: string;
                    investorId: string;
                    transfer: _prisma_client.AssetTransfer;
                }>;
                getOverview: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        slug: string;
                        config?: {
                            currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                            valuationDate?: string | null | undefined;
                        } | null | undefined;
                    };
                    _input_out: {
                        slug: string;
                        config?: {
                            currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                            valuationDate?: string | null | undefined;
                        } | null | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    investingEntities: {
                        id: string;
                        name: string;
                    }[];
                    invested: number | null;
                    value: number;
                    realizedValue: number;
                    status: InvestmentStatus;
                    latestRound: {
                        date: Date | undefined;
                        roundType: _prisma_client.$Enums.EquityRoundType | null | undefined;
                        isConvertible: boolean;
                        valuation: {
                            valuationType: _prisma_client.$Enums.ValuationType | null | undefined;
                            value: number | null;
                        };
                    } | null;
                    totalShares: number;
                    firstInvested: string | null;
                    moic: number | null;
                    holdings: HoldingRow[];
                    acquisitions: Acquisition[];
                    id: LegalEntityId;
                    description: string | null;
                    type: LegalEntityType | null;
                    name: string;
                    slug: string | null;
                    country: string | null;
                    personal_website: string | null;
                    short_description: string | null;
                    legal_name: string | null;
                    legal_status: CompanyLegalStatus;
                    otherNames: string | null;
                    acquirer: {
                        id: LegalEntityId | null;
                        name: string | null;
                        image_url: string | null;
                        slug: string | null;
                    };
                    investments: {
                        id: InvestmentId;
                        date: string | null;
                    }[];
                } | null>;
                addDividends: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        companyId: string;
                        date: string;
                        amount: number;
                        currency: string;
                        fundId: string;
                    };
                    _input_out: {
                        companyId: string;
                        date: string;
                        amount: number;
                        currency: string;
                        fundId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, boolean>;
                addFundDistribution: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        companyId: string;
                        date: string;
                        amount: number;
                        currency: string;
                        fundId: string;
                    };
                    _input_out: {
                        companyId: string;
                        date: string;
                        amount: number;
                        currency: string;
                        fundId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, void>;
                removeMarkdown: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, boolean>;
                removePrice: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, boolean>;
                updatePrice: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                        date?: string | undefined;
                        price?: number | undefined;
                        currency?: CurrencyIsoCode | undefined;
                    };
                    _input_out: {
                        id: string;
                        date?: string | undefined;
                        price?: number | undefined;
                        currency?: CurrencyIsoCode | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, boolean>;
                addPrice: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        companyId: string;
                        price: number;
                        currency: CurrencyIsoCode;
                        assetId?: string | undefined;
                        date?: string | undefined;
                        note?: string | undefined;
                    };
                    _input_out: {
                        companyId: string;
                        price: number;
                        currency: CurrencyIsoCode;
                        assetId?: string | undefined;
                        date?: string | undefined;
                        note?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                }>;
                getPriceAssetOptions: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        companyId: string;
                    };
                    _input_out: {
                        companyId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    value: string;
                    label: string;
                }[]>;
                updateAssetTransfer: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        transferId: string;
                        assetId: string;
                        fundId?: string | undefined;
                        numAssets?: string | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        assetName?: string | undefined;
                        date?: string | undefined;
                        type?: "CONVERTIBLE" | "CURRENCY" | "EMPLOYEE_STOCK_OPTIONS" | "EQUITY" | "EQUITY_UNKNOWN_SHARES" | "LP_INTEREST_POINT" | "SPV_INTEREST_POINT" | "UNKNOWN" | "FUND_OUTSTANDING_COMMITMENT" | "ACCRUED_INCOME" | undefined;
                        convertibleAssetId?: string | undefined;
                        conversionPrice?: string | undefined;
                        interestAmount?: string | undefined;
                        interestRate?: string | undefined;
                        discountRate?: string | undefined;
                        maturityDate?: string | undefined;
                        valuationCapCurrency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationCap?: string | undefined;
                        convertibleType?: "ASA" | "BSA_AIR" | "CONVERTIBLE_NOTE" | "LOAN" | "POST_MONEY_SAFE" | "PRE_MONEY_SAFE" | "SAFT" | "SEEDFAST" | "SEEDNOTE" | "SLIP" | undefined;
                    }[];
                    _input_out: {
                        transferId: string;
                        assetId: string;
                        fundId?: string | undefined;
                        numAssets?: string | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        assetName?: string | undefined;
                        date?: string | undefined;
                        type?: "CONVERTIBLE" | "CURRENCY" | "EMPLOYEE_STOCK_OPTIONS" | "EQUITY" | "EQUITY_UNKNOWN_SHARES" | "LP_INTEREST_POINT" | "SPV_INTEREST_POINT" | "UNKNOWN" | "FUND_OUTSTANDING_COMMITMENT" | "ACCRUED_INCOME" | undefined;
                        convertibleAssetId?: string | undefined;
                        conversionPrice?: string | undefined;
                        interestAmount?: string | undefined;
                        interestRate?: string | undefined;
                        discountRate?: string | undefined;
                        maturityDate?: string | undefined;
                        valuationCapCurrency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                        valuationCap?: string | undefined;
                        convertibleType?: "ASA" | "BSA_AIR" | "CONVERTIBLE_NOTE" | "LOAN" | "POST_MONEY_SAFE" | "PRE_MONEY_SAFE" | "SAFT" | "SEEDFAST" | "SEEDNOTE" | "SLIP" | undefined;
                    }[];
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, boolean>;
                updateRoundInfo: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        companyId: string;
                        eventId: string;
                        date: string;
                        roundName?: "UNKNOWN" | "PRE_PRE_SEED" | "PRE_SEED" | "SEED" | "SEED_EXT" | "SERIES_A" | "SERIES_A_EXT" | "SERIES_A2" | "SERIES_B" | "SERIES_B_EXT" | "SERIES_C" | "SERIES_C_EXT" | "SERIES_D" | "SERIES_E" | "SERIES_F" | "SERIES_G" | "SERIES_H" | "SERIES_I" | "SERIES_J" | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | undefined;
                        amount?: number | undefined;
                        valuation?: number | undefined;
                        valuationType?: "PRE_MONEY" | "POST_MONEY" | undefined;
                        pricePerShare?: number | undefined;
                        pricePerShareCurrency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | undefined;
                        investmentRoundType?: "CONVERTIBLE" | "EQUITY" | "OTHER" | undefined;
                        coInvestors?: {
                            id: string;
                            name: string;
                            type: "FUND" | "NATURAL_PERSON";
                        }[] | undefined;
                    };
                    _input_out: {
                        companyId: string;
                        eventId: string;
                        date: string;
                        roundName?: "UNKNOWN" | "PRE_PRE_SEED" | "PRE_SEED" | "SEED" | "SEED_EXT" | "SERIES_A" | "SERIES_A_EXT" | "SERIES_A2" | "SERIES_B" | "SERIES_B_EXT" | "SERIES_C" | "SERIES_C_EXT" | "SERIES_D" | "SERIES_E" | "SERIES_F" | "SERIES_G" | "SERIES_H" | "SERIES_I" | "SERIES_J" | undefined;
                        currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | undefined;
                        amount?: number | undefined;
                        valuation?: number | undefined;
                        valuationType?: "PRE_MONEY" | "POST_MONEY" | undefined;
                        pricePerShare?: number | undefined;
                        pricePerShareCurrency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | undefined;
                        investmentRoundType?: "CONVERTIBLE" | "EQUITY" | "OTHER" | undefined;
                        coInvestors?: {
                            id: string;
                            name: string;
                            type: "FUND" | "NATURAL_PERSON";
                        }[] | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    data: _prisma_client_runtime_library.JsonValue | null;
                    id: string;
                    date: Date;
                    type: _prisma_client.$Enums.EventType;
                    teamId: string | null;
                    name: string;
                    createdAt: Date;
                    updatedAt: Date;
                    assetType: _prisma_client.$Enums.AssetType | null;
                    roundType: _prisma_client.$Enums.EquityRoundType | null;
                    valuationType: _prisma_client.$Enums.ValuationType | null;
                    legalEntityId: string;
                    acquirerId: string | null;
                    investmentRoundType: _prisma_client.$Enums.InvestmentRoundType | null;
                    publicRoundId: string | null;
                    raisedAmount: number | null;
                    raisedCurrency: _prisma_client.$Enums.CurrencyIsoCode | null;
                    urlPressRelease: string | null;
                    valuation: number | null;
                    valuationCurrency: _prisma_client.$Enums.CurrencyIsoCode | null;
                }>;
                removeEvent: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        eventId: string;
                    };
                    _input_out: {
                        eventId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, void>;
                addAcquisition: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        companyId: string;
                        date: string;
                        acquirer: {
                            id: string;
                            name: string;
                        };
                        transactions: {
                            fundId: string;
                            assetsSold: {
                                id: string;
                                amount?: number | undefined;
                            }[];
                            assetsReceived: {
                                amount: number;
                                date: string;
                                type: "EQUITY" | "CASH";
                                assetId?: string | undefined;
                                shareClass?: string | undefined;
                                currency?: string | undefined;
                            }[];
                        }[];
                        valuation?: number | undefined;
                        currency?: string | undefined;
                        pricePerShare?: number | undefined;
                    };
                    _input_out: {
                        companyId: string;
                        date: string;
                        acquirer: {
                            id: string;
                            name: string;
                        };
                        transactions: {
                            fundId: string;
                            assetsSold: {
                                id: string;
                                amount?: number | undefined;
                            }[];
                            assetsReceived: {
                                amount: number;
                                date: string;
                                type: "EQUITY" | "CASH";
                                assetId?: string | undefined;
                                shareClass?: string | undefined;
                                currency?: string | undefined;
                            }[];
                        }[];
                        valuation?: number | undefined;
                        currency?: string | undefined;
                        pricePerShare?: number | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, void>;
                getAcquisitionTransactions: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                    };
                    _input_out: {
                        id: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: TransactionId;
                    investorId: LegalEntityId;
                    investorName: string;
                    transfers_out: {
                        id: AssetTransferId;
                        assetId: AssetId;
                        date: Date;
                        numAssets: number | null;
                        currency: CurrencyIsoCode | null;
                        assetName: string;
                    }[];
                    transfers_in: {
                        id: AssetTransferId;
                        assetId: AssetId;
                        date: Date;
                        numAssets: number | null;
                        currency: CurrencyIsoCode | null;
                        assetName: string;
                    }[];
                }[]>;
                addCashflowsToTransaction: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        id: string;
                        recipientId: string;
                        sourceId: string;
                        cashflow: {
                            amount: number;
                            date: string;
                            currency: string;
                        };
                    };
                    _input_out: {
                        id: string;
                        recipientId: string;
                        sourceId: string;
                        cashflow: {
                            amount: number;
                            date: string;
                            currency: string;
                        };
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, void>;
                addSecondarySale: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        companyId: string;
                        date: string;
                        currency: string;
                        buyer: {
                            id: string;
                            name: string;
                        };
                        transactions: {
                            assetId: string;
                            numAssets: number;
                            pricePerShare: number;
                            sellerId: string;
                            currency: string;
                            id?: string | undefined;
                        }[];
                    };
                    _input_out: {
                        companyId: string;
                        date: string;
                        currency: string;
                        buyer: {
                            id: string;
                            name: string;
                        };
                        transactions: {
                            assetId: string;
                            numAssets: number;
                            pricePerShare: number;
                            sellerId: string;
                            currency: string;
                            id?: string | undefined;
                        }[];
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, void>;
                addLiquidation: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        companyId: string;
                        date: string;
                        transactions: {
                            numAssets: number;
                            currency: string;
                            investorId: string;
                        }[];
                    };
                    _input_out: {
                        companyId: string;
                        date: string;
                        transactions: {
                            numAssets: number;
                            currency: string;
                            investorId: string;
                        }[];
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    eventId: string;
                }>;
                addShareSplit: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        companyId: string;
                        date: string;
                        multiple: number;
                    };
                    _input_out: {
                        companyId: string;
                        date: string;
                        multiple: number;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, void>;
                getOutstandingCommitments: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        companyId: string;
                        date?: string | undefined;
                    };
                    _input_out: {
                        companyId: string;
                        date?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    assetId: string;
                    assetName: string;
                    investorId: string;
                    investorName: string;
                    price: number;
                    currency: CurrencyIsoCode;
                }[]>;
                addFundDrawdown: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        fundId: string;
                        drawdownAmount: number;
                        date: string;
                        outstandingCommitment: {
                            assetId: string;
                            investorId: string;
                            price: number;
                            currency: CurrencyIsoCode;
                        };
                    };
                    _input_out: {
                        fundId: string;
                        drawdownAmount: number;
                        date: string;
                        outstandingCommitment: {
                            assetId: string;
                            investorId: string;
                            price: number;
                            currency: CurrencyIsoCode;
                        };
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, void>;
                getEventHistory: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        companyId: string;
                        config: {
                            currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                            valuationDate?: string | null | undefined;
                        };
                    };
                    _input_out: {
                        companyId: string;
                        config: {
                            currency?: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK" | null | undefined;
                            valuationDate?: string | null | undefined;
                        };
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    events: {
                        prices: {
                            type: AssetType | null;
                            name: string | null;
                            asset_id: AssetId | null;
                            id: PriceId;
                            date: Date;
                            price: number;
                            event_id: EventId | null;
                            currency: CurrencyIsoCode;
                            priceType: PriceType;
                            notes: {
                                id: NoteId;
                                content: string;
                                creator: string;
                                createdAt: Date;
                                updatedAt: Date;
                            }[] | null;
                        }[];
                        transactions: ClassifiedTransactionFlow[];
                        data: unknown;
                        id: EventId;
                        date: Date;
                        type: EventType;
                        name: string;
                        valuation: number | null;
                        investment_round_type: InvestmentRoundType | null;
                        raised_amount: number | null;
                        raised_currency: CurrencyIsoCode | null;
                        valuation_currency: CurrencyIsoCode | null;
                        valuation_type: ValuationType | null;
                        acquirer: {
                            id: LegalEntityId | null;
                            name: string | null;
                            slug: string | null;
                        } | null;
                        notes: {
                            id: NoteId;
                            content: string;
                            creator: string;
                            createdAt: Date;
                            updatedAt: Date;
                        }[] | null;
                        investors: {
                            id: LegalEntityId;
                            name: string;
                            slug: string | null;
                            personalWebsite: string | null;
                        }[] | null;
                    }[];
                    investments: {
                        notes: {
                            id: NoteId;
                            content: string;
                            creator: string;
                            createdAt: Date;
                            updatedAt: Date;
                        }[];
                        transactions: ClassifiedTransactionFlow[];
                        totalInvested: number | null;
                        currentValueCurrency: "CHF" | "EUR" | "GBP" | "NOK" | "SEK" | "USD" | "DKK";
                        moic: number | null;
                        unrealizedValue: number;
                        realizedValue: number;
                        totalValue: number;
                        message: ProcessMessage[] | undefined;
                        id: InvestmentId;
                        eventType: EventType | null;
                        eventLegalEntityName: string | null;
                        eventLegalEntitySlug: string | null;
                        date: Date | null;
                    }[];
                    prices: {
                        type: AssetType | null;
                        name: string | null;
                        asset_id: AssetId | null;
                        id: PriceId;
                        date: Date;
                        price: number;
                        event_id: EventId | null;
                        currency: CurrencyIsoCode;
                        priceType: PriceType;
                        notes: {
                            id: NoteId;
                            content: string;
                            creator: string;
                            createdAt: Date;
                            updatedAt: Date;
                        }[] | null;
                    }[];
                    transactions: (TransactionFlow & {
                        date: Date;
                        eventId: string | null;
                        convertedToId: string | null;
                        dueToRightsFromAssetId: string | null;
                        investingEntityKey: InvestingEntityKey;
                        investeeEntityKey: InvesteeEntityKey;
                        classification: TransactionFlowClassification;
                    } & {
                        notes: {
                            id: string;
                            content: string;
                            creator: string;
                            createdAt: Date;
                            updatedAt: Date;
                        }[];
                    })[];
                    convertibleAssets: {
                        [k: string]: {
                            id: AssetId;
                            name: string;
                            interest: number | null;
                            convertibleType: ConvertibleType | null;
                            convertibleAmount: number | null;
                            convertibleCurrency: CurrencyIsoCode | null;
                            issuedAt: Date | null;
                            maturityDate: Date | null;
                            valuationCap: number | null;
                            discountRate: number | null;
                            annualisedInterestRate: number | null;
                            conversionDate: Date | null;
                            conversionPrice: number | null;
                        };
                    };
                }>;
                addMarkdown: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        companyId: string;
                        date: string;
                        percentage: number;
                        note?: string | undefined;
                    };
                    _input_out: {
                        companyId: string;
                        date: string;
                        percentage: number;
                        note?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    eventId: string;
                }>;
                updateCompanyInfo: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        companyId: string;
                        name?: string | undefined;
                        description?: string | undefined;
                        country?: string | undefined;
                        otherNames?: string | undefined;
                        legalName?: string | undefined;
                        website?: string | undefined;
                        status?: CompanyLegalStatus | undefined;
                    };
                    _input_out: {
                        companyId: string;
                        name?: string | undefined;
                        description?: string | undefined;
                        country?: string | undefined;
                        otherNames?: string | undefined;
                        legalName?: string | undefined;
                        website?: string | undefined;
                        status?: CompanyLegalStatus | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    description: string | null;
                    id: string;
                    type: _prisma_client.$Enums.LegalEntityType | null;
                    teamId: string | null;
                    name: string;
                    personalWebsite: string | null;
                    createdAt: Date;
                    updatedAt: Date;
                    slug: string | null;
                    country: string | null;
                    city: string | null;
                    locations: string[];
                    stages: string[];
                    themes: string[];
                    linkedin: string | null;
                    customers: string[];
                    markets: string[];
                    email: string | null;
                    identifiers: string[];
                    sectors: string[];
                    imageUrl: string | null;
                    isPublic: boolean;
                    inferredThesis: string | null;
                    publicProfileId: string | null;
                    operatedByProfileId: string | null;
                    businessModels: string[];
                    shortDescription: string | null;
                    investmentStatus: _prisma_client.$Enums.InvestmentStatus;
                    descriptorsGeos: string[];
                    descriptorsInvestorTypes: string[];
                    descriptorsMiscTags: string[];
                    descriptorsStages: string[];
                    summaryForSimilaritySearch: string | null;
                    marketShort: string | null;
                    linkedinData: _prisma_client_runtime_library.JsonValue | null;
                    isOwnInvestingEntity: boolean | null;
                    companyMetricsId: string | null;
                    companyProfileId: string | null;
                    investingEntityId: string | null;
                    isDeprecated: boolean | null;
                    isPortfolio: boolean | null;
                    legalName: string | null;
                    alsoKnownAs: string | null;
                    acquiredByLegalEntityId: string | null;
                    underlyingCompanyId: string | null;
                    customValues: _prisma_client_runtime_library.JsonValue | null;
                    pointOfContactUserId: string | null;
                    acquiredAt: Date | null;
                    acquiredEventId: string | null;
                    legalStatus: _prisma_client.$Enums.CompanyLegalStatus;
                    otherNames: string[];
                    sentimentScore: number | null;
                    visibilityScore: number | null;
                    invitationCode: string | null;
                    experimentsActives: string[];
                    wordIdentifier: string | null;
                }>;
                addInvestment: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        entity: string;
                        investingEntity: string;
                        investingEntityName: string;
                        investmentDate: string;
                        investmentAmount: string;
                        investmentCurrency: CurrencyIsoCode;
                        entityName?: string | undefined;
                        entityType?: LegalEntityType | undefined;
                        entityWebsite?: string | undefined;
                        roundName?: string | undefined;
                        investmentType?: "SPV" | "CONVERTIBLE" | "EQUITY" | "SECONDARY" | undefined;
                        committedAmount?: string | undefined;
                        committedCurrency?: CurrencyIsoCode | undefined;
                        pricePerShare?: string | undefined;
                        pricePerShareCurrency?: CurrencyIsoCode | undefined;
                        numberOfShares?: string | undefined;
                        shareClass?: string | undefined;
                        valuationAmount?: string | undefined;
                        valuationType?: ValuationType | undefined;
                        valuationCurrency?: CurrencyIsoCode | undefined;
                        totalRaisedAmount?: string | undefined;
                        totalRaisedCurrency?: CurrencyIsoCode | undefined;
                        convertibleType?: ConvertibleType | undefined;
                        convertibleName?: string | undefined;
                        convertibleValuationCap?: number | undefined;
                        convertibleMaturityDate?: string | undefined;
                        convertibleInterestRate?: number | undefined;
                        convertibleDiscountRate?: number | undefined;
                        spv?: string | undefined;
                        spvName?: string | undefined;
                        seller?: string | undefined;
                        sellerName?: string | undefined;
                        coInvestors?: {
                            id: string;
                            name: string;
                            type: "FUND" | "NATURAL_PERSON";
                        }[] | undefined;
                    };
                    _input_out: {
                        entity: string;
                        investingEntity: string;
                        investingEntityName: string;
                        investmentDate: string;
                        investmentAmount: string;
                        investmentCurrency: CurrencyIsoCode;
                        entityName?: string | undefined;
                        entityType?: LegalEntityType | undefined;
                        entityWebsite?: string | undefined;
                        roundName?: string | undefined;
                        investmentType?: "SPV" | "CONVERTIBLE" | "EQUITY" | "SECONDARY" | undefined;
                        committedAmount?: string | undefined;
                        committedCurrency?: CurrencyIsoCode | undefined;
                        pricePerShare?: string | undefined;
                        pricePerShareCurrency?: CurrencyIsoCode | undefined;
                        numberOfShares?: string | undefined;
                        shareClass?: string | undefined;
                        valuationAmount?: string | undefined;
                        valuationType?: ValuationType | undefined;
                        valuationCurrency?: CurrencyIsoCode | undefined;
                        totalRaisedAmount?: string | undefined;
                        totalRaisedCurrency?: CurrencyIsoCode | undefined;
                        convertibleType?: ConvertibleType | undefined;
                        convertibleName?: string | undefined;
                        convertibleValuationCap?: number | undefined;
                        convertibleMaturityDate?: string | undefined;
                        convertibleInterestRate?: number | undefined;
                        convertibleDiscountRate?: number | undefined;
                        spv?: string | undefined;
                        spvName?: string | undefined;
                        seller?: string | undefined;
                        sellerName?: string | undefined;
                        coInvestors?: {
                            id: string;
                            name: string;
                            type: "FUND" | "NATURAL_PERSON";
                        }[] | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                    investmentId: string;
                }>;
                addRound: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        entity: string;
                        roundName: string;
                        date: string;
                        currency?: CurrencyIsoCode | undefined;
                        pricePerShare?: string | undefined;
                        valuationAmount?: string | undefined;
                        valuationType?: ValuationType | undefined;
                        totalRaisedAmount?: string | undefined;
                        coInvestors?: {
                            id: string;
                            name: string;
                            type: "FUND" | "NATURAL_PERSON";
                        }[] | undefined;
                    };
                    _input_out: {
                        entity: string;
                        roundName: string;
                        date: string;
                        currency?: CurrencyIsoCode | undefined;
                        pricePerShare?: string | undefined;
                        valuationAmount?: string | undefined;
                        valuationType?: ValuationType | undefined;
                        totalRaisedAmount?: string | undefined;
                        coInvestors?: {
                            id: string;
                            name: string;
                            type: "FUND" | "NATURAL_PERSON";
                        }[] | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                }>;
                getRoundNamesForLegalEntity: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        legalEntityId: string;
                    };
                    _input_out: {
                        legalEntityId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    date: Date;
                    round_name: string;
                }[]>;
                getInvestorsSummary: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        legalEntityId: string;
                    };
                    _input_out: {
                        legalEntityId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    rounds: {
                        pricePerShare: {
                            id: string;
                            date: Date;
                            type: _prisma_client.$Enums.PriceType;
                            teamId: string;
                            price: number;
                            createdAt: Date;
                            updatedAt: Date;
                            eventId: string | null;
                            assetId: string | null;
                            legalEntityId: string | null;
                            currency: _prisma_client.$Enums.CurrencyIsoCode;
                        } | null;
                        investors: {
                            id: LegalEntityId;
                            type: LegalEntityType | null;
                            name: string;
                        }[];
                        data: unknown;
                        round_type: EquityRoundType | null;
                        valuation: number | null;
                        acquirer_id: LegalEntityId | null;
                        investment_round_type: InvestmentRoundType | null;
                        raised_amount: number | null;
                        raised_currency: CurrencyIsoCode | null;
                        valuation_currency: CurrencyIsoCode | null;
                        valuation_type: ValuationType | null;
                        event_id: EventId | null;
                        event_name: string | null;
                        event_type: EventType | null;
                        event_date: Date | null;
                        notes: {
                            id: string;
                            message: string;
                            date: Date;
                            creator: {
                                id: string;
                                name: string;
                                slug: string | null | undefined;
                                imageUrl: string | null | undefined;
                            };
                        }[];
                        legalEntity: {
                            id: LegalEntityId;
                            name: string;
                            image_url: string | null;
                            slug: string | null;
                        };
                        investment: {
                            id: LegalEntityId;
                            name: string;
                            iso_code: CurrencyIsoCode;
                            amount: number;
                        }[];
                        private: {
                            id: LegalEntityId;
                            type: LegalEntityType | null;
                            name: string;
                        }[];
                    }[];
                    topInvestors: {
                        id: LegalEntityId;
                        type: LegalEntityType | null;
                        name: string;
                    }[];
                }>;
                deleteNote: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        noteId: string;
                    };
                    _input_out: {
                        noteId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                }>;
                addPriceNote: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        priceId: string;
                        note: string;
                    };
                    _input_out: {
                        priceId: string;
                        note: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                }>;
                addEventNote: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        eventId: string;
                        note: string;
                    };
                    _input_out: {
                        eventId: string;
                        note: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                }>;
                addInvestmentNote: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        investmentId: string;
                        note: string;
                    };
                    _input_out: {
                        investmentId: string;
                        note: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                }>;
                addTransactionNote: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        transactionId: string;
                        note: string;
                    };
                    _input_out: {
                        transactionId: string;
                        note: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                }>;
                addInvestorToEvent: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        companyId: string;
                        eventId: string;
                        name: string;
                        type: "FUND" | "NATURAL_PERSON";
                        id?: string | null | undefined;
                    };
                    _input_out: {
                        companyId: string;
                        eventId: string;
                        name: string;
                        type: "FUND" | "NATURAL_PERSON";
                        id?: string | null | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                }>;
                removeInvestorFromEvent: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        eventId: string;
                        investorId: string;
                    };
                    _input_out: {
                        eventId: string;
                        investorId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    success: boolean;
                }>;
                findInvestableEntitiesByName: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        name: string;
                    };
                    _input_out: {
                        name: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: LegalEntityId;
                    type: LegalEntityType | null;
                    name: string;
                }[]>;
                findInvestingEntitiesByName: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        name: string;
                    };
                    _input_out: {
                        name: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: LegalEntityId;
                    name: string;
                    invested_at: Date | null;
                }[]>;
                getSPVsForEntity: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        entityId: string;
                    };
                    _input_out: {
                        entityId: string;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: LegalEntityId;
                    name: string;
                }[]>;
                getOtherInvestors: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        entityId?: string | undefined;
                        search?: string | undefined;
                    };
                    _input_out: {
                        entityId?: string | undefined;
                        search?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: LegalEntityId;
                    type: LegalEntityType | null;
                    name: string;
                }[]>;
                getLegalEntities: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        entityId?: string | undefined;
                        search?: string | undefined;
                    };
                    _input_out: {
                        entityId?: string | undefined;
                        search?: string | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    id: LegalEntityId;
                    type: LegalEntityType | null;
                    name: string;
                }[]>;
                getFundingChangelog: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        legalEntityId: string;
                        limit?: number | undefined;
                    };
                    _input_out: {
                        legalEntityId: string;
                        limit?: number | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    username: string | null;
                    description: string;
                    id: FundingChangelogId;
                    created_at: Date;
                    event_date: Date | null;
                }[]>;
                getChangelogCategories: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: typeof _trpc_server.unsetMarker;
                    _input_out: typeof _trpc_server.unsetMarker;
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                    _meta: object;
                }, string[]>;
                getChangelogList: _trpc_server.BuildProcedure<"query", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        fundIds?: string[] | undefined;
                        categories?: string[] | undefined;
                        companyName?: string | null | undefined;
                        limit?: number | undefined;
                        cursor?: string | null | undefined;
                    };
                    _input_out: {
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        fundIds?: string[] | undefined;
                        categories?: string[] | undefined;
                        companyName?: string | null | undefined;
                        limit?: number | undefined;
                        cursor?: string | null | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    items: {
                        username: string | null;
                        description: string;
                        id: FundingChangelogId;
                        created_at: Date;
                        category: string | null;
                        legal_entity_id: LegalEntityId;
                        event_date: Date | null;
                        company_name: string;
                        funds: {
                            id: LegalEntityId;
                            name: string;
                        }[];
                    }[];
                    nextCursor: string | null;
                }>;
                getChangelogCSV: _trpc_server.BuildProcedure<"mutation", {
                    _config: _trpc_server.RootConfig<{
                        ctx: {
                            authorise: () => Promise<void>;
                        };
                        meta: object;
                        errorShape: {
                            message: string;
                            code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                            data: _trpc_server_dist_error_formatter.DefaultErrorData;
                        };
                        transformer: _trpc_server.DefaultDataTransformer;
                    }>;
                    _meta: object;
                    _ctx_out: {
                        authorise: () => Promise<void>;
                    };
                    _input_in: {
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        fundIds?: string[] | undefined;
                        categories?: string[] | undefined;
                        companyName?: string | null | undefined;
                    };
                    _input_out: {
                        fromDate?: string | null | undefined;
                        toDate?: string | null | undefined;
                        fundIds?: string[] | undefined;
                        categories?: string[] | undefined;
                        companyName?: string | null | undefined;
                    };
                    _output_in: typeof _trpc_server.unsetMarker;
                    _output_out: typeof _trpc_server.unsetMarker;
                }, {
                    date: string;
                    company: string;
                    category: string;
                    description: string;
                    event_date: string;
                    funds: string;
                    user: string;
                }[]>;
            }>;
        }>;
        remoteAdapter: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            list: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, ({
                kind: "invalid";
                id: string;
                adapterType: string;
                reason: string;
                displayName?: undefined;
                description?: undefined;
                supportedTriggers?: undefined;
                methods?: undefined;
                baseUrl?: undefined;
                authStrategy?: undefined;
                credentialsId?: undefined;
                createdAt?: undefined;
                updatedAt?: undefined;
            } | {
                kind: "valid";
                id: string;
                adapterType: string;
                displayName: string | null;
                description: string | null;
                supportedTriggers: string[];
                methods: string[];
                baseUrl: string;
                authStrategy: unknown;
                credentialsId: string | null;
                createdAt: Date;
                updatedAt: Date;
                reason?: undefined;
            })[]>;
            get: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    adapterType: string;
                };
                _input_out: {
                    adapterType: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                runtimeCapabilities: {
                    traversal: {
                        incoming: boolean;
                        edgeProperties: boolean;
                    };
                    resources: boolean;
                };
                methods: string[];
                protocolVersion: 2;
                adapterType: string;
                baseUrl: string;
                authStrategy: {
                    kind: "bearer";
                } | {
                    kind: "shared_secret";
                    header?: string | undefined;
                };
                supportedTriggers: string[];
                webhookEventTypeId?: string | undefined;
                kind?: "core" | "adapter" | "plugin" | undefined;
                slot?: "models" | "files" | "store" | "judge" | "limiter" | "browser" | "wake" | "ocr" | "secrets" | "movements" | undefined;
                settings?: {
                    name: string;
                    label?: string | undefined;
                    secret?: boolean | undefined;
                    optional?: boolean | undefined;
                }[] | undefined;
                hostModels?: boolean | undefined;
                hostLimits?: boolean | undefined;
                credentials?: ({
                    name: string;
                    kind: "static";
                    fields: {
                        name: string;
                        label?: string | undefined;
                        secret?: boolean | undefined;
                        optional?: boolean | undefined;
                    }[];
                } | {
                    name: string;
                    kind: "oauth2";
                    fields: {
                        name: string;
                        label?: string | undefined;
                        secret?: boolean | undefined;
                        optional?: boolean | undefined;
                    }[];
                    oauth2: {
                        authorizeUrl: string;
                        tokenUrl: string;
                        scopes?: string[] | undefined;
                        clientAuth?: "body" | "basic" | undefined;
                        pkce?: boolean | undefined;
                        authorizeParams?: Record<string, string> | undefined;
                    };
                })[] | undefined;
                inbound?: {
                    providerKey: string;
                    scheme: "hmac_sha256_hex" | "airtable_mac" | "attio" | "affinity_hex_or_b64" | "slack_v0" | "telegram_secret_token" | "remote";
                    signatureHeaders: string[];
                    intercepts?: "slack_url_verification"[] | undefined;
                    secretIssuedBy?: "provider" | "installer" | undefined;
                    deliveryId?: {
                        header: string;
                    } | undefined;
                    captureHeaders?: string[] | undefined;
                    redactFields?: string[] | undefined;
                } | {
                    providerKey: string;
                    scheme: "module";
                    secretIssuedBy?: "provider" | "installer" | undefined;
                    captureHeaders?: string[] | undefined;
                    redactFields?: string[] | undefined;
                } | undefined;
                poll?: {
                    intervalSeconds: number;
                } | undefined;
                periodic?: {
                    name: string;
                    intervalSeconds: number;
                }[] | undefined;
                plugins?: {
                    package: string;
                    plugins: {
                        name: string;
                        spec: {
                            args: string[];
                            priced: boolean;
                            argTypes: Record<string, unknown>;
                            requiredArgs?: string[] | undefined;
                            effects?: Record<string, unknown> | undefined;
                            fedArgs?: {
                                name: string;
                                required?: true | undefined;
                            }[] | undefined;
                            fedByExtraction?: true | undefined;
                            output?: Record<string, unknown> | undefined;
                            description?: string | undefined;
                            pure?: boolean | undefined;
                            maxAgeSeconds?: number | undefined;
                        };
                    }[];
                } | undefined;
                limits?: {
                    scope: "team" | "module" | "credential" | "install";
                    calls?: number | undefined;
                    per?: string | undefined;
                    concurrent?: number | undefined;
                }[] | undefined;
                listenSettingsBecome?: {
                    path: string[];
                    aliases: string[];
                    keys: Record<string, {
                        hop: number;
                        op: "in" | "type" | "contains" | "eq" | "neq";
                        field?: string | undefined;
                        values?: Record<string, string | boolean | null> | undefined;
                        absent?: string | string[] | undefined;
                        absentField?: string | undefined;
                        lowercase?: boolean | undefined;
                    }>;
                    paramFrom?: string | undefined;
                    fieldChange?: {
                        hop: number;
                        field: string;
                        becomes: string;
                        current: string;
                        previous: string;
                    } | undefined;
                    changed?: string | undefined;
                    alsoArrivesOn?: string[][] | undefined;
                    byEvent?: Record<string, {
                        path: string[];
                        aliases: string[];
                        keys: Record<string, {
                            hop: number;
                            op: "in" | "type" | "contains" | "eq" | "neq";
                            field?: string | undefined;
                            values?: Record<string, string | boolean | null> | undefined;
                            absent?: string | string[] | undefined;
                            absentField?: string | undefined;
                            lowercase?: boolean | undefined;
                        }>;
                        paramFrom?: string | undefined;
                        fieldChange?: {
                            hop: number;
                            field: string;
                            becomes: string;
                            current: string;
                            previous: string;
                        } | undefined;
                        changed?: string | undefined;
                        alsoArrivesOn?: string[][] | undefined;
                    }> | undefined;
                } | undefined;
                listensLimitedBefore?: string | undefined;
                retiredSettings?: {
                    name: string;
                    instead: string;
                }[] | undefined;
                displayName?: string | undefined;
                description?: string | undefined;
                handbookSection?: {
                    title: string;
                    content: string;
                    engineClaims?: ({
                        construct: string;
                        status: "runs";
                        probe: string;
                    } | {
                        construct: string;
                        status: "pending";
                        probe: string;
                        flag: string;
                    })[] | undefined;
                } | undefined;
                vocabulary?: {
                    icon?: {
                        d: string;
                        fill?: boolean | undefined;
                        viewBox?: string | undefined;
                    } | undefined;
                    eventPhrase?: Record<string, {
                        template: string;
                    }[]> | undefined;
                } | undefined;
                credentialsId?: string | undefined;
            } | null>;
            upsertFromManifest: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    runtimeCapabilities: {
                        traversal: {
                            incoming: boolean;
                            edgeProperties: boolean;
                        };
                        resources: boolean;
                    };
                    methods: string[];
                    adapterType: string;
                    baseUrl: string;
                    authStrategy: {
                        kind: "bearer";
                    } | {
                        kind: "shared_secret";
                        header?: string | undefined;
                    };
                    supportedTriggers: string[];
                    webhookEventTypeId?: string | undefined;
                    kind?: "core" | "adapter" | "plugin" | undefined;
                    slot?: "models" | "files" | "store" | "judge" | "limiter" | "browser" | "wake" | "ocr" | "secrets" | "movements" | undefined;
                    settings?: {
                        name: string;
                        label?: string | undefined;
                        secret?: boolean | undefined;
                        optional?: boolean | undefined;
                    }[] | undefined;
                    hostModels?: boolean | undefined;
                    hostLimits?: boolean | undefined;
                    credentials?: ({
                        name: string;
                        kind: "static";
                        fields: {
                            name: string;
                            label?: string | undefined;
                            secret?: boolean | undefined;
                            optional?: boolean | undefined;
                        }[];
                    } | {
                        name: string;
                        kind: "oauth2";
                        fields: {
                            name: string;
                            label?: string | undefined;
                            secret?: boolean | undefined;
                            optional?: boolean | undefined;
                        }[];
                        oauth2: {
                            authorizeUrl: string;
                            tokenUrl: string;
                            scopes?: string[] | undefined;
                            clientAuth?: "body" | "basic" | undefined;
                            pkce?: boolean | undefined;
                            authorizeParams?: Record<string, string> | undefined;
                        };
                    })[] | undefined;
                    inbound?: {
                        providerKey: string;
                        scheme: "hmac_sha256_hex" | "airtable_mac" | "attio" | "affinity_hex_or_b64" | "slack_v0" | "telegram_secret_token" | "remote";
                        signatureHeaders: string[];
                        intercepts?: "slack_url_verification"[] | undefined;
                        secretIssuedBy?: "provider" | "installer" | undefined;
                        deliveryId?: {
                            header: string;
                        } | undefined;
                        captureHeaders?: string[] | undefined;
                        redactFields?: string[] | undefined;
                    } | {
                        providerKey: string;
                        scheme: "module";
                        secretIssuedBy?: "provider" | "installer" | undefined;
                        captureHeaders?: string[] | undefined;
                        redactFields?: string[] | undefined;
                    } | undefined;
                    poll?: {
                        intervalSeconds: number;
                    } | undefined;
                    periodic?: {
                        name: string;
                        intervalSeconds: number;
                    }[] | undefined;
                    plugins?: {
                        package: string;
                        plugins: {
                            name: string;
                            spec: {
                                args: string[];
                                priced: boolean;
                                argTypes: Record<string, unknown>;
                                requiredArgs?: string[] | undefined;
                                effects?: Record<string, unknown> | undefined;
                                fedArgs?: {
                                    name: string;
                                    required?: true | undefined;
                                }[] | undefined;
                                fedByExtraction?: true | undefined;
                                output?: Record<string, unknown> | undefined;
                                description?: string | undefined;
                                pure?: boolean | undefined;
                                maxAgeSeconds?: number | undefined;
                            };
                        }[];
                    } | undefined;
                    limits?: {
                        scope: "team" | "module" | "credential" | "install";
                        calls?: number | undefined;
                        per?: string | undefined;
                        concurrent?: number | undefined;
                    }[] | undefined;
                    listenSettingsBecome?: {
                        path: string[];
                        aliases: string[];
                        keys: Record<string, {
                            hop: number;
                            op: "in" | "type" | "contains" | "eq" | "neq";
                            field?: string | undefined;
                            values?: Record<string, string | boolean | null> | undefined;
                            absent?: string | string[] | undefined;
                            absentField?: string | undefined;
                            lowercase?: boolean | undefined;
                        }>;
                        paramFrom?: string | undefined;
                        fieldChange?: {
                            hop: number;
                            field: string;
                            becomes: string;
                            current: string;
                            previous: string;
                        } | undefined;
                        changed?: string | undefined;
                        alsoArrivesOn?: string[][] | undefined;
                        byEvent?: Record<string, {
                            path: string[];
                            aliases: string[];
                            keys: Record<string, {
                                hop: number;
                                op: "in" | "type" | "contains" | "eq" | "neq";
                                field?: string | undefined;
                                values?: Record<string, string | boolean | null> | undefined;
                                absent?: string | string[] | undefined;
                                absentField?: string | undefined;
                                lowercase?: boolean | undefined;
                            }>;
                            paramFrom?: string | undefined;
                            fieldChange?: {
                                hop: number;
                                field: string;
                                becomes: string;
                                current: string;
                                previous: string;
                            } | undefined;
                            changed?: string | undefined;
                            alsoArrivesOn?: string[][] | undefined;
                        }> | undefined;
                    } | undefined;
                    listensLimitedBefore?: string | undefined;
                    retiredSettings?: {
                        name: string;
                        instead: string;
                    }[] | undefined;
                    displayName?: string | undefined;
                    description?: string | undefined;
                    handbookSection?: {
                        title: string;
                        content: string;
                        engineClaims?: ({
                            construct: string;
                            status: "runs";
                            probe: string;
                        } | {
                            construct: string;
                            status: "pending";
                            probe: string;
                            flag: string;
                        })[] | undefined;
                    } | undefined;
                    vocabulary?: {
                        icon?: {
                            d: string;
                            fill?: boolean | undefined;
                            viewBox?: string | undefined;
                        } | undefined;
                        eventPhrase?: Record<string, {
                            template: string;
                        }[]> | undefined;
                    } | undefined;
                    credentialsId?: string | undefined;
                    protocolVersion?: 2 | undefined;
                    secret?: string | undefined;
                    use?: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[] | undefined;
                };
                _input_out: {
                    runtimeCapabilities: {
                        traversal: {
                            incoming: boolean;
                            edgeProperties: boolean;
                        };
                        resources: boolean;
                    };
                    methods: string[];
                    adapterType: string;
                    baseUrl: string;
                    authStrategy: {
                        kind: "bearer";
                    } | {
                        kind: "shared_secret";
                        header?: string | undefined;
                    };
                    supportedTriggers: string[];
                    webhookEventTypeId?: string | undefined;
                    kind?: "core" | "adapter" | "plugin" | undefined;
                    slot?: "models" | "files" | "store" | "judge" | "limiter" | "browser" | "wake" | "ocr" | "secrets" | "movements" | undefined;
                    settings?: {
                        name: string;
                        label?: string | undefined;
                        secret?: boolean | undefined;
                        optional?: boolean | undefined;
                    }[] | undefined;
                    hostModels?: boolean | undefined;
                    hostLimits?: boolean | undefined;
                    credentials?: ({
                        name: string;
                        kind: "static";
                        fields: {
                            name: string;
                            label?: string | undefined;
                            secret?: boolean | undefined;
                            optional?: boolean | undefined;
                        }[];
                    } | {
                        name: string;
                        kind: "oauth2";
                        fields: {
                            name: string;
                            label?: string | undefined;
                            secret?: boolean | undefined;
                            optional?: boolean | undefined;
                        }[];
                        oauth2: {
                            authorizeUrl: string;
                            tokenUrl: string;
                            scopes?: string[] | undefined;
                            clientAuth?: "body" | "basic" | undefined;
                            pkce?: boolean | undefined;
                            authorizeParams?: Record<string, string> | undefined;
                        };
                    })[] | undefined;
                    inbound?: {
                        providerKey: string;
                        scheme: "hmac_sha256_hex" | "airtable_mac" | "attio" | "affinity_hex_or_b64" | "slack_v0" | "telegram_secret_token" | "remote";
                        signatureHeaders: string[];
                        intercepts?: "slack_url_verification"[] | undefined;
                        secretIssuedBy?: "provider" | "installer" | undefined;
                        deliveryId?: {
                            header: string;
                        } | undefined;
                        captureHeaders?: string[] | undefined;
                        redactFields?: string[] | undefined;
                    } | {
                        providerKey: string;
                        scheme: "module";
                        secretIssuedBy?: "provider" | "installer" | undefined;
                        captureHeaders?: string[] | undefined;
                        redactFields?: string[] | undefined;
                    } | undefined;
                    poll?: {
                        intervalSeconds: number;
                    } | undefined;
                    periodic?: {
                        name: string;
                        intervalSeconds: number;
                    }[] | undefined;
                    plugins?: {
                        package: string;
                        plugins: {
                            name: string;
                            spec: {
                                args: string[];
                                priced: boolean;
                                argTypes: Record<string, unknown>;
                                requiredArgs?: string[] | undefined;
                                effects?: Record<string, unknown> | undefined;
                                fedArgs?: {
                                    name: string;
                                    required?: true | undefined;
                                }[] | undefined;
                                fedByExtraction?: true | undefined;
                                output?: Record<string, unknown> | undefined;
                                description?: string | undefined;
                                pure?: boolean | undefined;
                                maxAgeSeconds?: number | undefined;
                            };
                        }[];
                    } | undefined;
                    limits?: {
                        scope: "team" | "module" | "credential" | "install";
                        calls?: number | undefined;
                        per?: string | undefined;
                        concurrent?: number | undefined;
                    }[] | undefined;
                    listenSettingsBecome?: {
                        path: string[];
                        aliases: string[];
                        keys: Record<string, {
                            hop: number;
                            op: "in" | "type" | "contains" | "eq" | "neq";
                            field?: string | undefined;
                            values?: Record<string, string | boolean | null> | undefined;
                            absent?: string | string[] | undefined;
                            absentField?: string | undefined;
                            lowercase?: boolean | undefined;
                        }>;
                        paramFrom?: string | undefined;
                        fieldChange?: {
                            hop: number;
                            field: string;
                            becomes: string;
                            current: string;
                            previous: string;
                        } | undefined;
                        changed?: string | undefined;
                        alsoArrivesOn?: string[][] | undefined;
                        byEvent?: Record<string, {
                            path: string[];
                            aliases: string[];
                            keys: Record<string, {
                                hop: number;
                                op: "in" | "type" | "contains" | "eq" | "neq";
                                field?: string | undefined;
                                values?: Record<string, string | boolean | null> | undefined;
                                absent?: string | string[] | undefined;
                                absentField?: string | undefined;
                                lowercase?: boolean | undefined;
                            }>;
                            paramFrom?: string | undefined;
                            fieldChange?: {
                                hop: number;
                                field: string;
                                becomes: string;
                                current: string;
                                previous: string;
                            } | undefined;
                            changed?: string | undefined;
                            alsoArrivesOn?: string[][] | undefined;
                        }> | undefined;
                    } | undefined;
                    listensLimitedBefore?: string | undefined;
                    retiredSettings?: {
                        name: string;
                        instead: string;
                    }[] | undefined;
                    displayName?: string | undefined;
                    description?: string | undefined;
                    handbookSection?: {
                        title: string;
                        content: string;
                        engineClaims?: ({
                            construct: string;
                            status: "runs";
                            probe: string;
                        } | {
                            construct: string;
                            status: "pending";
                            probe: string;
                            flag: string;
                        })[] | undefined;
                    } | undefined;
                    vocabulary?: {
                        icon?: {
                            d: string;
                            fill?: boolean | undefined;
                            viewBox?: string | undefined;
                        } | undefined;
                        eventPhrase?: Record<string, {
                            template: string;
                        }[]> | undefined;
                    } | undefined;
                    credentialsId?: string | undefined;
                    protocolVersion?: 2 | undefined;
                    secret?: string | undefined;
                    use?: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[] | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: string;
                credentialsId: string | null;
            }>;
            credentials: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    adapterType: string;
                };
                _input_out: {
                    adapterType: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                declarations: ({
                    credentials: {
                        id: string;
                        name: string;
                    }[];
                    kind: "oauth2";
                    signInAvailable: boolean;
                    name: string;
                    fields: {
                        name: string;
                        label: string;
                        secret: boolean;
                        optional: boolean;
                    }[];
                } | {
                    credentials: {
                        id: string;
                        name: string;
                    }[];
                    kind: "static";
                    name: string;
                    fields: {
                        name: string;
                        label: string;
                        secret: boolean;
                        optional: boolean;
                    }[];
                })[];
                adapterType: string;
                redirectUri: string;
            }>;
            createStaticCredential: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    adapterType: string;
                    declaredCredential: string;
                    name: string;
                    fields: Record<string, string>;
                    use?: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[] | undefined;
                };
                _input_out: {
                    adapterType: string;
                    declaredCredential: string;
                    name: string;
                    fields: Record<string, string>;
                    use?: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[] | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                credentialsId: string;
            }>;
            beginOAuthCredential: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    adapterType: string;
                    declaredCredential: string;
                    name: string;
                    fields?: Record<string, string> | undefined;
                    use?: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[] | undefined;
                };
                _input_out: {
                    adapterType: string;
                    declaredCredential: string;
                    name: string;
                    fields?: Record<string, string> | undefined;
                    use?: ({
                        kind: "team";
                    } | {
                        kind: "user";
                        userId: string;
                    })[] | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                url: string;
            }>;
            delete: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    adapterType: string;
                };
                _input_out: {
                    adapterType: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                success: boolean;
            }>;
        }>;
        triggers: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            teamHasContent: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                hasContent: boolean;
            }>;
            list: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, TriggerListItem[]>;
            get: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                };
                _input_out: {
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, TriggerDetail>;
            getAutomationDetail: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                };
                _input_out: {
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, AutomationDetail>;
            onRunActivity: _trpc_server.BuildProcedure<"subscription", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
                _meta: object;
            }, _trpc_server_observable.Observable<{
                teamId: string;
                runId: string;
                triggerId: string;
                phase: "started" | "finished";
            }, unknown>>;
            onRecentActivity: _trpc_server.BuildProcedure<"subscription", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    triggerId: string;
                };
                _input_out: {
                    triggerId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, _trpc_server_observable.Observable<AutomationRecentEvent, unknown>>;
            renameTrigger: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    triggerId: string;
                    name: string;
                };
                _input_out: {
                    triggerId: string;
                    name: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: string;
                name: string;
            }>;
            deleteTrigger: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    triggerId: string;
                };
                _input_out: {
                    triggerId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: string;
            }>;
            dryRunTrigger: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    triggerId: string;
                    seed?: string | undefined;
                };
                _input_out: {
                    triggerId: string;
                    seed?: string | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, MovementTestRunResult>;
            resumeGuardPaused: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    triggerId: string;
                };
                _input_out: {
                    triggerId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                resumed: boolean;
            }>;
            setTriggerCredential: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    triggerId: string;
                    credentialsId: string | null;
                };
                _input_out: {
                    triggerId: string;
                    credentialsId: string | null;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: string;
                credentialsId: string | null;
            }>;
            listCreatableSources: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, CreatableSource[]>;
            createAutomation: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    name: string;
                    sourceKind: string;
                };
                _input_out: {
                    name: string;
                    sourceKind: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: string;
            }>;
            submitWebEvent: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    triggerId: string;
                    text?: string | undefined;
                    files?: {
                        filename: string;
                        contentType: string;
                        contentBase64: string;
                    }[] | undefined;
                };
                _input_out: {
                    triggerId: string;
                    text?: string | undefined;
                    files?: {
                        filename: string;
                        contentType: string;
                        contentBase64: string;
                    }[] | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, MovementRunAsyncResult>;
            replayDelivery: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    triggerId: string;
                    deliveryId: string;
                    force?: boolean | undefined;
                };
                _input_out: {
                    triggerId: string;
                    deliveryId: string;
                    force?: boolean | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, ReplayOutcome>;
            showDeliveryRequest: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    deliveryId: string;
                };
                _input_out: {
                    deliveryId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, ShownRequest>;
            explainArrival: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    deliveryId: string;
                    arrivalIndex: number;
                };
                _input_out: {
                    deliveryId: string;
                    arrivalIndex: number;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, ExplainArrivalResult>;
        }>;
        stepValues: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            get: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                keep: boolean;
                days: 7 | 30 | 90;
                changedAt: string | null;
                changedBy: string | null;
            }>;
            set: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    keep: boolean;
                    days: number;
                };
                _input_out: {
                    keep: boolean;
                    days: 7 | 30 | 90;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                keep: boolean;
                days: 7 | 30 | 90;
            }>;
        }>;
        teamEngine: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            get: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                engine: "platform" | "lf";
                changedAt: string | null;
                changedBy: string | null;
            }>;
            set: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    engine: "platform" | "lf";
                };
                _input_out: {
                    engine: "platform" | "lf";
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, TeamEngineSwitch>;
        }>;
        teamMembers: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            overview: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                viewer: {
                    userId: UserId;
                    access: "read" | "write" | "admin";
                };
                members: {
                    userId: UserId;
                    username: string;
                    email: string | null;
                    emails: {
                        email: string;
                        isPrimary: boolean;
                    }[];
                    phoneNumber: string | null;
                    access: "read" | "write" | "admin";
                    isServiceAccount: boolean;
                    soleTeam: boolean;
                    platformAdmin: boolean;
                    joinedAt: Date;
                }[];
                invites: {
                    id: TeamInviteId;
                    email: string;
                    createdAt: Date;
                }[];
            }>;
            invite: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    email: string;
                };
                _input_out: {
                    email: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, any>;
            revokeInvite: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    inviteId: string;
                };
                _input_out: {
                    inviteId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                revoked: true;
            }>;
            remove: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    userId: string;
                };
                _input_out: {
                    userId: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, any>;
            addMember: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    email: string;
                    username: string;
                    access: "read" | "write" | "admin";
                };
                _input_out: {
                    email: string;
                    username: string;
                    access: "read" | "write" | "admin";
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: UserId;
                email: string;
            }>;
            createServiceAccount: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    email: string;
                    access: "read" | "write" | "admin";
                };
                _input_out: {
                    email: string;
                    access: "read" | "write" | "admin";
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, CreatedMember>;
            setAccess: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    userId: string;
                    access: "read" | "write" | "admin";
                };
                _input_out: {
                    userId: string;
                    access: "read" | "write" | "admin";
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                access: zod.infer<zod.ZodEnum<{
                    read: "read";
                    write: "write";
                    admin: "admin";
                }>>;
            }>;
            rename: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    userId: string;
                    username: string;
                };
                _input_out: {
                    userId: string;
                    username: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                username: string;
            }>;
            addEmail: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    userId: string;
                    email: string;
                    isPrimary?: boolean | undefined;
                };
                _input_out: {
                    userId: string;
                    email: string;
                    isPrimary: boolean;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                email: string;
            }>;
            addPhone: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    userId: string;
                    phoneNumber: string;
                };
                _input_out: {
                    userId: string;
                    phoneNumber: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                phoneNumber: string;
            }>;
        }>;
        usage: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            getUsageSummary: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                queryInputs: UsageStatus;
                alertThresholdPct: number;
                weekStartsOn: number;
            } | null>;
            getBillingContacts: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: UserEmailId;
                email: string;
                isBillingContact: boolean;
                userId: UserId;
            }[]>;
            setBillingContact: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    userEmailId: string;
                    isBillingContact: boolean;
                };
                _input_out: {
                    userEmailId: string;
                    isBillingContact: boolean;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                success: boolean;
            }>;
        }>;
        valuations: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            query: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    currency: CurrencyIsoCode;
                    investments?: {
                        ids?: string[] | undefined;
                        investedFrom?: unknown;
                        investedTo?: unknown;
                        roundId?: string | undefined;
                        investingEntityIds?: string[] | undefined;
                        investeeEntityIds?: string[] | undefined;
                    } | undefined;
                    degree?: {
                        eq: number;
                    } | {
                        min?: number | undefined;
                        max?: number | undefined;
                    } | undefined;
                    leafType?: "cash" | "held" | undefined;
                    cashSign?: "paid" | "received" | undefined;
                    factWindow?: {
                        from?: unknown;
                        to?: unknown;
                    } | undefined;
                    asOfDate?: unknown;
                    groupBy?: ("asset" | "investment" | "company" | "degree" | "round" | "investingEntity" | "trackedEntity")[] | undefined;
                    strategy?: "FIFO" | "LIFO" | undefined;
                };
                _input_out: {
                    currency: CurrencyIsoCode;
                    investments?: {
                        ids?: string[] | undefined;
                        investedFrom?: Date | undefined;
                        investedTo?: Date | undefined;
                        roundId?: string | undefined;
                        investingEntityIds?: string[] | undefined;
                        investeeEntityIds?: string[] | undefined;
                    } | undefined;
                    degree?: {
                        eq: number;
                    } | {
                        min?: number | undefined;
                        max?: number | undefined;
                    } | undefined;
                    leafType?: "cash" | "held" | undefined;
                    cashSign?: "paid" | "received" | undefined;
                    factWindow?: {
                        from?: Date | undefined;
                        to?: Date | undefined;
                    } | undefined;
                    asOfDate?: Date | undefined;
                    groupBy?: ("asset" | "investment" | "company" | "degree" | "round" | "investingEntity" | "trackedEntity")[] | undefined;
                    strategy?: "FIFO" | "LIFO" | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, ValuationQueryResult>;
        }>;
        userSettings: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            getDeployment: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                version: string;
                whatsappNumber: string | null;
                whatsappLinkVerification: "otp" | "trust";
            }>;
            getPhoneNumber: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: string;
                userId: string | null;
                name: string | null;
                phoneNumber: string;
                createdAt: Date;
                updatedAt: Date;
                wordIdentifier: string | null;
                isTestNumber: boolean;
                emojiCode: string | null;
                verifiedAt: Date | null;
            } | null>;
            updatePhoneNumber: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: string;
                _input_out: string;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: string;
                userId: string | null;
                name: string | null;
                phoneNumber: string;
                createdAt: Date;
                updatedAt: Date;
                wordIdentifier: string | null;
                isTestNumber: boolean;
                emojiCode: string | null;
                verifiedAt: Date | null;
            }>;
            startPhoneVerification: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    phoneNumber: string;
                };
                _input_out: {
                    phoneNumber: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, StartOutcome>;
            confirmPhoneVerification: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    phoneNumber: string;
                    code: string;
                };
                _input_out: {
                    phoneNumber: string;
                    code: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, ConfirmOutcome>;
            getEmails: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: string;
                email: string;
                isPrimary: boolean;
            }[]>;
            updateUsername: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    username: string;
                };
                _input_out: {
                    username: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                success: boolean;
            }>;
        }>;
        webhookSubscriptions: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            listProviders: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                provider: string;
                canRegisterViaApi: boolean;
                defaultEventTypes: string[];
                setupInstructions: string | null;
            }[]>;
            list: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: WebhookSubscriptionId;
                provider: string;
                credentials_id: ExternalServiceCredentialsId | null;
                external_webhook_id: string | null;
                webhook_secret: string | null;
                status: string;
                subscriptions: unknown;
                created_at: Date;
                targetUrl: string;
                canRegisterViaApi: boolean;
                setupInstructions: string | null;
            }[]>;
            create: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    credentialsId: string;
                    provider: string;
                    eventTypes?: string[] | undefined;
                };
                _input_out: {
                    credentialsId: string;
                    provider: string;
                    eventTypes?: string[] | undefined;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                id: WebhookSubscriptionId;
                targetUrl: string;
                status: string;
                canRegisterViaApi: boolean;
                webhookSecret: string | null;
                setupInstructions: string | null;
            }>;
            delete: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    id: string;
                };
                _input_out: {
                    id: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, void>;
        }>;
        testHarness: _trpc_server.CreateRouterInner<_trpc_server.RootConfig<{
            ctx: {
                authorise: () => Promise<void>;
            };
            meta: object;
            errorShape: {
                message: string;
                code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                data: _trpc_server_dist_error_formatter.DefaultErrorData;
            };
            transformer: _trpc_server.DefaultDataTransformer;
        }>, {
            getStats: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                configured: false;
                teamId?: undefined;
            } | {
                configured: true;
                teamId: string;
            }>;
            listCorpusFiles: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                dir: string;
                files: {
                    name: string;
                    size: number;
                    modifiedAt: string;
                }[];
            }>;
            readCorpusFile: _trpc_server.BuildProcedure<"query", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: {
                    filename: string;
                };
                _input_out: {
                    filename: string;
                };
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                filename: string;
                content: string;
            }>;
            seedFakeCredentials: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                created: string[];
                alreadyExisted: ExternalServiceType[];
            }>;
            resetKnowledgeGraph: _trpc_server.BuildProcedure<"mutation", {
                _config: _trpc_server.RootConfig<{
                    ctx: {
                        authorise: () => Promise<void>;
                    };
                    meta: object;
                    errorShape: {
                        message: string;
                        code: _trpc_server_rpc.TRPC_ERROR_CODE_NUMBER;
                        data: _trpc_server_dist_error_formatter.DefaultErrorData;
                    };
                    transformer: _trpc_server.DefaultDataTransformer;
                }>;
                _meta: object;
                _ctx_out: {
                    authorise: () => Promise<void>;
                };
                _input_in: typeof _trpc_server.unsetMarker;
                _input_out: typeof _trpc_server.unsetMarker;
                _output_in: typeof _trpc_server.unsetMarker;
                _output_out: typeof _trpc_server.unsetMarker;
            }, {
                success: boolean;
            }>;
        }>;
    }>;
}>;
declare function linkTrpcWsServer(wss: WebSocketServer): void;
export type TRPCRouter = typeof trpcRouter;

export { linkTrpcWsServer, trpcRouter };
