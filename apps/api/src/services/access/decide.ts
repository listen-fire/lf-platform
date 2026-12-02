// The one decision about an automation or a connection: may this principal
// read it, write it, or use it.
//
// A statement sits beside team membership, never in place of it. The database
// pool already holds a read member to reads, so membership caps every answer
// and a statement only ever narrows what membership allows.
//
// A team's admins see that every thing on it exists and may change any of its
// lists, but reading a file or using a connection still takes a list that
// admits them: an admin who wants in adds themselves, where the list shows it.

import { logger } from 'movement-engine/public/log';
import { neverAsAny } from 'movement-engine/public/types';

import { meets, narrower, type Access, type Principal } from 'principal';

import { StatementStore, type Grantee, type RecordedStanding, type StatedVerb, type Target, type Thing, type Verb } from './statement';

type StatementRefusal =
  | 'empty'
  | 'needs_use_on_names'
  | 'not_a_library'
  | 'not_found'
  | 'not_allowed'
  | 'not_a_member'
  | 'not_a_writer'
  | 'malformed'
  | 'already_stated';

class StatementRefusedError extends Error {
  readonly refusal: StatementRefusal;

  constructor(refusal: StatementRefusal, message: string) {
    super(message);
    this.name = 'StatementRefusedError';
    this.refusal = refusal;
  }
}

/** Who the principal is on one team: its access there, and the user a grant may name. */
type Standing = { access: Access; userId: string | undefined };

/**
 * The principal's standing on each of these teams it may act in at all. A user
 * stands on a team by membership there; a principal with no user stands only
 * on its own team, as its own access. A credential pinned to one team stands
 * nowhere else.
 */
async function standingsIn(principal: Principal, teamIds: readonly string[]): Promise<Map<string, Standing>> {
  const reachable = [...new Set(teamIds)].filter(
    (teamId) => principal.pinnedTeamId === null || principal.pinnedTeamId === teamId,
  );
  // Stored user ids are lowercase (`normalised`); compare like with like.
  const userId = principal.userId?.toLowerCase();
  if (userId === undefined) {
    return new Map(
      reachable
        .filter((teamId) => teamId === principal.teamId)
        .map((teamId) => [teamId, { access: principal.access, userId: undefined }]),
    );
  }
  const memberships = await StatementStore.membershipsOf(userId, reachable);
  // On its own team a principal never exceeds the access it arrived with: the
  // request's database pool was chosen by that, and this must not disagree.
  return new Map(
    [...memberships].map(([teamId, access]) => [
      teamId,
      { access: teamId === principal.teamId ? narrower(access, principal.access) : access, userId },
    ]),
  );
}

/** The team access someone needs to hold a verb through a statement: a read member never writes. */
function holderNeeds(verb: Verb): Access {
  switch (verb) {
    case 'write':
      return 'write';
    case 'read':
    case 'use':
      return 'read';
    default:
      return neverAsAny(verb);
  }
}

/** The lists whose holders may do `verb`: whoever may write an automation may also read it. */
function grantedBy(verb: Verb): Verb[] {
  switch (verb) {
    case 'read':
      return ['read', 'write'];
    case 'write':
      return ['write'];
    case 'use':
      return ['use'];
    default:
      return neverAsAny(verb);
  }
}

function admits(grantee: Grantee, standing: Standing): boolean {
  switch (grantee.kind) {
    case 'team':
      return true;
    case 'user':
      return standing.userId !== undefined && grantee.userId === standing.userId;
    default:
      return neverAsAny(grantee);
  }
}

async function accessTo<T extends Thing>(
  principal: Principal,
  asked: { target: Target<T>; verb: StatedVerb<T> },
): Promise<boolean> {
  const { target, verb } = asked;
  const lists = grantedBy(verb);
  const teamId = await StatementStore.teamOf(target);
  if (teamId === undefined) return false;
  const standing = (await standingsIn(principal, [teamId])).get(teamId);
  if (standing === undefined || !meets(standing.access, holderNeeds(verb))) return false;
  for (const list of lists) {
    if (!meets(standing.access, holderNeeds(list))) continue;
    const grantees = await StatementStore.grantsOf(target, { teamId, verb: list });
    if (grantees.some((grantee) => admits(grantee, standing))) return true;
  }
  return false;
}

/** The verb that lets a thing be seen in a list. */
function seenBy(thing: Thing): StatedVerb<Thing> {
  switch (thing) {
    case 'automation':
      return 'read';
    case 'connection':
      return 'use';
    default:
      return neverAsAny(thing);
  }
}

/** The ids of the things of one kind, across these teams, that the principal may see. For lists. */
async function readableIds(
  principal: Principal,
  asked: { thing: Thing; teamIds: readonly string[] },
): Promise<Set<string>> {
  const { thing } = asked;
  const standings = [...(await standingsIn(principal, asked.teamIds))];
  const ids = new Set<string>();
  for (const list of grantedBy(seenBy(thing))) {
    const teamIds = standings
      .filter(([, standing]) => meets(standing.access, holderNeeds(list)))
      .map(([teamId]) => teamId);
    const userId = principal.userId?.toLowerCase();
    for (const id of await StatementStore.grantedIds({ thing, verb: list, teamIds, userId })) {
      ids.add(id);
    }
  }
  return ids;
}

/** The verb whose holders may change a thing's statement. */
function changedBy(thing: Thing): StatedVerb<Thing> {
  switch (thing) {
    case 'automation':
      return 'write';
    case 'connection':
      return 'use';
    default:
      return neverAsAny(thing);
  }
}

/** How the principal may change a thing's statement: through a list that admits them, or as an admin of its team. */
type ChangeRight = 'listed' | 'admin';

/**
 * How the principal may change this thing's statement, or undefined when they
 * may not: whoever may write the automation or use the connection, and only
 * while they may write on the team, since changing a statement is a write; and
 * a team admin, any thing's on their team. A thing with nothing stated about it
 * at all is being created, so any write member may state it.
 */
async function changeRight(principal: Principal, target: Target, teamId: string): Promise<ChangeRight | undefined> {
  const standing = (await standingsIn(principal, [teamId])).get(teamId);
  if (standing === undefined || !meets(standing.access, 'write')) return undefined;
  if (!(await StatementStore.hasAnyStatement(target))) return 'listed';
  if (await accessTo<Thing>(principal, { target, verb: changedBy(target.thing) })) return 'listed';
  return standing.access === 'admin' ? 'admin' : undefined;
}

async function mayChange(principal: Principal, target: Target, teamId: string): Promise<boolean> {
  return (await changeRight(principal, target, teamId)) !== undefined;
}

/** Whether the principal may change this thing's statement; never for a thing that does not exist. */
async function mayChangeStatement(principal: Principal, target: Target): Promise<boolean> {
  const teamId = await StatementStore.teamOf(target);
  return teamId !== undefined && mayChange(principal, target, teamId);
}

/** Of these teams, the ones the principal is an admin of: there they see that every thing exists. */
async function administered(principal: Principal, teamIds: readonly string[]): Promise<Set<string>> {
  const standings = await standingsIn(principal, teamIds);
  return new Set([...standings].filter(([, standing]) => standing.access === 'admin').map(([teamId]) => teamId));
}

/** Whether the principal is an admin of the team this thing belongs to; never for a thing that does not exist. */
async function adminOf(principal: Principal, target: Target): Promise<boolean> {
  const teamId = await StatementStore.teamOf(target);
  return teamId !== undefined && (await administered(principal, [teamId])).has(teamId);
}

/**
 * Whether the principal may see who may reach this thing: whoever may see the
 * thing itself, and an admin of its team, who sees every thing's lists there
 * though not its content. Never for a thing that does not exist.
 */
async function maySeeStatement(principal: Principal, target: Target): Promise<boolean> {
  return (await accessTo<Thing>(principal, { target, verb: seenBy(target.thing) })) || adminOf(principal, target);
}

/**
 * Of these things of one team, the ones only the principal's user may see:
 * every list that lets someone see one names people alone, and of the team as
 * it stands now it admits only them. A team grant is never "only you", however
 * small the team: whoever joins it next sees the thing.
 */
async function seenOnlyBy(
  principal: Principal,
  asked: { thing: Thing; teamId: string; ids: readonly string[] },
): Promise<Set<string>> {
  const userId = principal.userId?.toLowerCase();
  if (userId === undefined) return new Set();
  const lists = await StatementStore.grantsAmong({ ...asked, verbs: grantedBy(seenBy(asked.thing)) });
  const named = (grantee: Grantee): string | undefined => {
    switch (grantee.kind) {
      case 'user':
        return grantee.userId;
      case 'team':
        return undefined;
      default:
        return neverAsAny(grantee);
    }
  };
  const people = [...lists.values()].flatMap((list) => list.flatMap(({ grantee }) => named(grantee) ?? []));
  const memberships = await StatementStore.membershipsAmong(asked.teamId, [...new Set(people)]);
  const only = new Set<string>();
  for (const [id, list] of lists) {
    if (list.some(({ grantee }) => named(grantee) === undefined)) continue;
    const holders = new Set(
      list.flatMap(({ verb, grantee }) => {
        const holder = named(grantee);
        const access = holder === undefined ? undefined : memberships.get(holder);
        return holder !== undefined && access !== undefined && meets(access, holderNeeds(verb)) ? [holder] : [];
      }),
    );
    if (holders.size === 1 && holders.has(userId)) only.add(id);
  }
  return only;
}

/** A grantee as it is stored: user ids lowercased, so a stored value compares exactly. A user naming nobody is refused. */
function normalised(grantee: Grantee, verb: Verb): Grantee {
  switch (grantee.kind) {
    case 'team':
      return grantee;
    case 'user': {
      const userId = grantee.userId.trim().toLowerCase();
      if (userId === '') {
        throw new StatementRefusedError('malformed', `${JSON.stringify(grantee.userId)} on the ${verb} list is not a user: name which one.`);
      }
      return { kind: 'user', userId };
    }
    default:
      return neverAsAny(grantee);
  }
}

function keyOf(grantee: Grantee): string {
  switch (grantee.kind) {
    case 'team':
      return grantee.kind;
    case 'user':
      return `user:${grantee.userId}`;
    default:
      return neverAsAny(grantee);
  }
}

function listFor(verb: Verb, grantees: readonly Grantee[]): Grantee[] {
  const list = new Map<string, Grantee>();
  for (const given of grantees) {
    const grantee = normalised(given, verb);
    list.set(keyOf(grantee), grantee);
  }
  return [...list.values()];
}

/**
 * Replace one verb's whole list on one thing. A list is never emptied, every
 * user it names must be able to hold it (on the thing's team, and a write
 * member for the write list), and only someone who may change the statement
 * may replace it. A change an admin makes by their power alone, on a thing no
 * list let them change, is logged with who made it.
 */
async function setStatement<T extends Thing>(
  principal: Principal,
  stated: { target: Target<T>; verb: StatedVerb<T>; grantees: readonly Grantee[] },
): Promise<void> {
  const { target, verb, grantees } = stated;
  const teamId = await StatementStore.teamOf(target);
  if (teamId === undefined) {
    throw new StatementRefusedError('not_found', `There is no such ${target.thing}.`);
  }
  const right = await changeRight(principal, target, teamId);
  if (right === undefined) {
    throw new StatementRefusedError(
      'not_allowed',
      `Only someone who may ${changedBy(target.thing)} this ${target.thing}, or a team admin, can change who may ${verb} it.`,
    );
  }
  const list = await checkedList(teamId, { verb, grantees });
  if (target.thing === 'automation' && verb === 'use') {
    const library: Target<'automation'> = { thing: 'automation', id: target.id };
    if (!(await StatementStore.exportsSomething(library))) {
      throw new StatementRefusedError('not_a_library', 'Only a file that exports something has a use list: it is what lets others import and call it.');
    }
    await requireUseOnWhatItNames(principal, { library: { thing: 'automation', id: target.id }, teamId });
  }
  await StatementStore.replaceGrants(target, { teamId, verb, grantees: list });
  await recomputeAfterListChange({ teamId, target, verb });
  switch (right) {
    case 'listed':
      return;
    case 'admin':
      logger.info('[access] a team admin changed a list on a thing no list let them change', {
        teamId,
        actor: principal.userId?.toLowerCase(),
        thing: target.thing,
        thingId: target.id,
        verb,
      });
      return;
    default:
      return neverAsAny(right);
  }
}

/**
 * Changing a library's use list needs use on every connection and library it
 * names directly, an admin's change included: an admin first adds themselves
 * to those lists, where their holders see it. The refusal names what is
 * missing only to someone who may read the library, since naming a connection
 * a file reaches shows what the file reads through.
 */
async function requireUseOnWhatItNames(
  principal: Principal,
  asked: { library: Target<'automation'>; teamId: string },
): Promise<void> {
  const names = await StatementStore.namedBy(asked.library);
  const lacking: Target[] = [];
  for (const named of [...names.connections, ...names.libraries]) {
    if (!(await accessTo<Thing>(principal, { target: named, verb: 'use' }))) lacking.push(named);
  }
  if (lacking.length === 0) return;
  const mayRead = await accessTo(principal, { target: asked.library, verb: 'read' });
  const which = mayRead
    ? `: ${(await Promise.all(lacking.map((target) => StatementStore.nameOf(target)))).join(', ')}`
    : '';
  throw new StatementRefusedError(
    'needs_use_on_names',
    `To set who may use a library you need use on every connection and library it names${which}. A team admin adds themselves to those lists first.`,
  );
}

/**
 * One verb's list as it would be stored on a thing of this team: never empty,
 * every grantee well formed, and every user it names on the team with the
 * access the verb needs.
 */
async function checkedList(teamId: string, stated: { verb: Verb; grantees: readonly Grantee[] }): Promise<Grantee[]> {
  const { verb, grantees } = stated;
  if (grantees.length === 0) {
    throw new StatementRefusedError('empty', `The ${verb} list can't be emptied: name the team, or someone on it.`);
  }
  const list = listFor(verb, grantees);
  const named = list.flatMap((grantee) => (grantee.kind === 'user' ? [grantee.userId] : []));
  const memberships = await StatementStore.membershipsAmong(teamId, named);
  const strangers = named.filter((userId) => !memberships.has(userId));
  if (strangers.length > 0) {
    throw new StatementRefusedError(
      'not_a_member',
      `Only people on the team can be named on the ${verb} list; not: ${strangers.join(', ')}.`,
    );
  }
  const needs = holderNeeds(verb);
  const readers = named.filter((userId) => !meets(memberships.get(userId) ?? 'read', needs));
  if (readers.length > 0) {
    throw new StatementRefusedError(
      'not_a_writer',
      `Only members with write access on the team can be named on the ${verb} list; not: ${readers.join(', ')}.`,
    );
  }
  return list;
}

/** The read and write lists a new automation is created with, and its use list when it exports. */
type CreationStatements = Readonly<Record<'read' | 'write', readonly Grantee[]>> & { readonly use?: readonly Grantee[] };

/**
 * Whether the principal may create an automation on this team with these
 * statements, checked before anything is stored so a refusal leaves nothing
 * behind. Creating is a write on the team, and the creator must be on the
 * write list they state: the read list is stated after it, by someone who
 * may write, and nobody creates what they could not change.
 */
async function checkCreation(
  principal: Principal,
  asked: { teamId: string; statements: CreationStatements },
): Promise<void> {
  const { teamId, statements } = asked;
  const standing = (await standingsIn(principal, [teamId])).get(teamId);
  if (standing === undefined || !meets(standing.access, 'write')) {
    throw new StatementRefusedError('not_allowed', 'Only someone with write access on the team can create an automation.');
  }
  const write = await checkedList(teamId, { verb: 'write', grantees: statements.write });
  await checkedList(teamId, { verb: 'read', grantees: statements.read });
  if (statements.use !== undefined) await checkedList(teamId, { verb: 'use', grantees: statements.use });
  if (!write.some((grantee) => admits(grantee, standing))) {
    throw new StatementRefusedError(
      'not_allowed',
      "You can't create an automation you could not change: put yourself, or the team, on its write list.",
    );
  }
}

/**
 * State a just-created automation's lists: write first, while nothing is
 * stated about it, then read, as someone the write list now admits.
 * `checkCreation` has passed for the same lists.
 */
async function stateCreation(
  principal: Principal,
  created: { target: Target<'automation'>; statements: CreationStatements },
): Promise<void> {
  const { target, statements } = created;
  for (const verb of ['write', 'read'] as const) {
    await setStatement(principal, { target, verb, grantees: statements[verb] });
  }
  if (statements.use !== undefined) await setStatement(principal, { target, verb: 'use', grantees: statements.use });
}

/**
 * Whether the principal may create a connection on this team that these
 * people may use, checked before anything is stored. As with an automation,
 * creating is a write on the team, and the creator must be on the use list:
 * only someone who may use a connection may change who else may.
 */
async function checkConnectionCreation(
  principal: Principal,
  asked: { teamId: string; use: readonly Grantee[] },
): Promise<void> {
  const standing = (await standingsIn(principal, [asked.teamId])).get(asked.teamId);
  if (standing === undefined || !meets(standing.access, 'write')) {
    throw new StatementRefusedError('not_allowed', 'Only someone with write access on the team can create a connection.');
  }
  const use = await checkedList(asked.teamId, { verb: 'use', grantees: asked.use });
  if (!use.some((grantee) => admits(grantee, standing))) {
    throw new StatementRefusedError(
      'not_allowed',
      "You can't create a connection you could not use: put yourself, or the team, on its use list.",
    );
  }
}

/** One verb's list, as a thing is created with it. */
type StatedList<T extends Thing> = { verb: StatedVerb<T>; grantees: readonly Grantee[] };

/**
 * State a just-created thing's lists, in the order given, with no person
 * deciding: whoever created it was decided before it was stored (a person by
 * `checkCreation` or `checkConnectionCreation`, at the request or when its
 * connect link was minted), or nobody was in the request and the lists are
 * the ones `statementsWithNoPerson` gives. Allowed only while nothing at all
 * is stated about the thing, which is what being created means.
 */
async function stateAtCreation<T extends Thing>(
  target: Target<T>,
  created: { teamId: string; lists: readonly StatedList<T>[] },
): Promise<void> {
  const { teamId, lists } = created;
  if (await StatementStore.hasAnyStatement(target)) {
    throw new StatementRefusedError('already_stated', `This ${target.thing} already says who may reach it.`);
  }
  const checked: { verb: StatedVerb<T>; grantees: Grantee[] }[] = [];
  for (const list of lists) checked.push({ verb: list.verb, grantees: await checkedList(teamId, list) });
  for (const list of checked) await StatementStore.replaceGrants(target, { teamId, ...list });
  // A new connection may be the one a library's name was waiting for.
  if (target.thing === 'connection') await recomputeLibraryStanding(teamId);
}

/** The team's members these lists admit, as the team stands now: the people who hold any of them. */
async function membersAdmitted(
  teamId: string,
  lists: readonly { verb: Verb; grantees: readonly Grantee[] }[],
): Promise<Set<string>> {
  return admittedAmong(await StatementStore.membersOf(teamId), lists);
}

function admittedAmong(
  members: ReadonlyMap<string, Access>,
  lists: readonly { verb: Verb; grantees: readonly Grantee[] }[],
): Set<string> {
  const admitted = new Set<string>();
  for (const list of lists) {
    for (const [userId, access] of members) {
      if (!meets(access, holderNeeds(list.verb))) continue;
      if (list.grantees.some((grantee) => admits(grantee, { access, userId }))) admitted.add(userId);
    }
  }
  return admitted;
}

/**
 * Who may read an automation, as its lists say. `team` is the least team
 * access a team grant on them asks for, when there is one: such a grant also
 * admits whoever joins the team next, and a principal with no user.
 */
type Readers = { team: Access | undefined; people: Set<string> };

function readersOf(stated: readonly { verb: Verb; grantee: Grantee }[], members: ReadonlyMap<string, Access>): Readers {
  const lists = grantedBy('read').map((verb) => ({
    verb,
    grantees: stated.filter((entry) => entry.verb === verb).map((entry) => entry.grantee),
  }));
  let team: Access | undefined;
  for (const { verb, grantees } of lists) {
    const needs = holderNeeds(verb);
    const teamGranted = grantees.some((grantee) => {
      switch (grantee.kind) {
        case 'team':
          return true;
        case 'user':
          return false;
        default:
          return neverAsAny(grantee);
      }
    });
    if (teamGranted && (team === undefined || meets(team, needs))) team = needs;
  }
  return { team, people: admittedAmong(members, lists) };
}

function covers(file: Readers, reader: Readers): boolean {
  const teamCovered = reader.team === undefined || (file.team !== undefined && meets(reader.team, file.team));
  return teamCovered && [...reader.people].every((userId) => file.people.has(userId));
}

/**
 * Of these automations of one team, the ones everyone who may read `of` may
 * read too: whatever is shown to `of`'s readers may show them these. Ruled on
 * the lists, never on one person, so every reader, and a link with no person,
 * gets the same answer. The people the lists name are compared as the team
 * stands now; a team grant is matched only by a team grant that reaches at
 * least as far, since it also admits whoever joins next. An `of` with nothing
 * stated about it has readers nobody can name, so nothing is read by all of
 * them.
 */
async function readByEveryReaderOf(of: { teamId: string; id: string }, ids: readonly string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { teamId } = of;
  const [stated, members] = await Promise.all([
    StatementStore.grantsAmong({ thing: 'automation', teamId, ids: [of.id, ...ids], verbs: grantedBy('read') }),
    StatementStore.membersOf(teamId),
  ]);
  const ofStated = stated.get(of.id);
  if (ofStated === undefined) return new Set();
  const readers = readersOf(ofStated, members);
  return new Set(ids.filter((id) => covers(readersOf(stated.get(id) ?? [], members), readers)));
}

/**
 * Whether a verb's list still admits someone as the team stands now. A user
 * grant holds only while its user is on the team with the access the verb
 * needs; a team grant holds regardless of who is.
 */
async function stillHeld(teamId: string, list: { verb: Verb; grantees: readonly Grantee[] }): Promise<boolean> {
  const named: string[] = [];
  for (const grantee of list.grantees) {
    switch (grantee.kind) {
      case 'team':
        return true;
      case 'user':
        named.push(grantee.userId);
        break;
      default:
        return neverAsAny(grantee);
    }
  }
  const needs = holderNeeds(list.verb);
  const memberships = await StatementStore.membershipsAmong(teamId, named);
  return [...memberships.values()].some((access) => meets(access, needs));
}

/** Why a member's standing on a team just changed. */
type StandingChange = 'left' | 'lost_write';

function reasonOf(because: StandingChange): string {
  switch (because) {
    case 'left':
      return 'left the team';
    case 'lost_write':
      return 'lost write access on the team';
    default:
      return neverAsAny(because);
  }
}

/**
 * Called once a member has left a team or lost write access on it, with their
 * membership already changed. Every list that names them and now admits nobody
 * passes to the team's admins, by name, so nothing is left that nobody on the
 * team can reach; to the whole team when it has no admin left. Each hand on is
 * logged.
 */
async function passOnWhatTheyHeld(input: {
  teamId: string;
  userId: string;
  because: StandingChange;
}): Promise<void> {
  const { teamId, because } = input;
  const userId = input.userId.toLowerCase();
  let admins: string[] | undefined;
  for (const { target, verb } of await StatementStore.listsNaming({ teamId, userId })) {
    const grantees = await StatementStore.grantsOf(target, { teamId, verb });
    if (await stillHeld(teamId, { verb, grantees })) continue;
    admins ??= (await StatementStore.adminsOf(teamId)).filter((admin) => admin !== userId);
    const heirs: Grantee[] =
      admins.length > 0 ? admins.map((admin) => ({ kind: 'user', userId: admin })) : [{ kind: 'team' }];
    await StatementStore.replaceGrants(target, { teamId, verb, grantees: heirs });
    logger.info(`[access] a list’s last holder ${reasonOf(because)}; it passes to the team’s admins`, {
      teamId,
      userId,
      because,
      thing: target.thing,
      thingId: target.id,
      verb,
      to: admins.length > 0 ? admins : 'team',
    });
  }
  await recomputeLibraryStanding(teamId);
}

/**
 * Whether a library stands: every connection name it makes directly resolves
 * to a connection, and for each of those at least one of its writers holds use
 * on it, as the team stands now. Names the first that fails, or neither when
 * it stands. A library with no writer stands on nothing.
 */
async function standingOf(library: Target<'automation'>, teamId: string): Promise<RecordedStanding> {
  const { connections, unresolvedConnections } = await StatementStore.namedBy(library);
  const [unresolvedName = null] = unresolvedConnections;
  if (unresolvedName !== null) return { lostConnectionId: null, unresolvedName };
  if (connections.length === 0) return { lostConnectionId: null, unresolvedName: null };
  const writers = await membersAdmitted(teamId, [
    { verb: 'write', grantees: await StatementStore.grantsOf(library, { teamId, verb: 'write' }) },
  ]);
  for (const connection of connections) {
    const users = await membersAdmitted(teamId, [
      { verb: 'use', grantees: await StatementStore.grantsOf(connection, { teamId, verb: 'use' }) },
    ]);
    if (![...writers].some((writer) => users.has(writer))) return { lostConnectionId: connection.id, unresolvedName: null };
  }
  return { lostConnectionId: null, unresolvedName: null };
}

/**
 * Work out again whether libraries stand and keep the answer, for the given
 * files of the team or, with none given, every file with a use list. Called
 * when a list changes, a membership changes, a connection is created, renamed,
 * reconnected or deleted (which changes what a library's names resolve to), or
 * a library is saved; a run start reads the answer and never works it out for
 * a run already going.
 */
async function recomputeLibraryStanding(teamId: string, movementIds?: readonly string[]): Promise<void> {
  const ids = movementIds ?? (await StatementStore.librariesOf(teamId));
  for (const id of ids) {
    const library: Target<'automation'> = { thing: 'automation', id };
    if ((await StatementStore.teamOf(library)) !== teamId) continue;
    await StatementStore.setStanding(library, { teamId, ...(await standingOf(library, teamId)) });
  }
}

/** A list changed: the libraries whose standing it can move are worked out again. */
async function recomputeAfterListChange(changed: { teamId: string; target: Target; verb: Verb }): Promise<void> {
  const { teamId, target, verb } = changed;
  switch (target.thing) {
    case 'connection':
      // Any library of the team may name it.
      return recomputeLibraryStanding(teamId);
    case 'automation':
      // Only a library's writers matter to its standing; its use list is who may import it.
      if (verb === 'write') await recomputeLibraryStanding(teamId, [target.id]);
      return;
    default:
      return neverAsAny(target.thing);
  }
}

export {
  accessTo,
  readableIds,
  setStatement,
  mayChangeStatement,
  maySeeStatement,
  adminOf,
  administered,
  seenOnlyBy,
  checkCreation,
  stateCreation,
  checkConnectionCreation,
  stateAtCreation,
  membersAdmitted,
  readByEveryReaderOf,
  checkedList,
  passOnWhatTheyHeld,
  recomputeLibraryStanding,
  StatementRefusedError,
  type CreationStatements,
  type StatedList,
  type StatementRefusal,
  type StandingChange,
};
