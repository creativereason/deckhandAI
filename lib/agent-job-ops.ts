// The agent operations, once. The HTTP routes and the MCP tools both call these, so the
// rules (pending-only adds, limited editable fields, no delete, duplicate check) cannot drift
// between the two doors. Each returns a status and a JSON body; callers decide how to send it.
import { AgentCheckJobs, AgentCreateJob, AgentEditJob, AgentListQuery, AgentMoveJob, JobId } from "@/lib/agent-job-schemas";
import { checkClaims } from "@/lib/agent-claim-guard";
import { agentJobView } from "@/lib/agent-job-response";
import type { WorkCaller } from "@/lib/agent-work";
import type { JobRepository } from "@/lib/job-repository";
import { normalizeForSection } from "@/lib/job-normalize";
import { SECTIONS } from "@/lib/jobs-mapping";
import { bestMatch, cleanJobUrl, listingKeys, type Match, type MatchableListing } from "@/lib/listing-match";
import { checkValue } from "@/lib/parse-body";
import type { TrackedJob } from "@/lib/supabase-jobs";

export interface OpResult {
  status: number;
  body: Record<string, unknown>;
}

type Job = Record<string, unknown>;
const ok = (body: Record<string, unknown>, status = 200): OpResult => ({ status, body });
const notFound = (): OpResult => ({ status: 404, body: { error: "Job not found" } });

export async function listJobsOp(repo: JobRepository, input: unknown): Promise<OpResult> {
  const query = checkValue(input, AgentListQuery);
  if (!("value" in query)) return query;
  const { section, limit, offset } = query.value;
  const board = await repo.readBoard();
  const all = (section ? [section] : SECTIONS).flatMap((name) =>
    (board[name] as unknown as Job[]).map((job) => ({ ...job, section: name })),
  );
  return ok({ jobs: all.slice(offset, offset + limit), total: all.length, limit, offset });
}

export async function getJobOp(repo: JobRepository, rawId: unknown): Promise<OpResult> {
  const id = JobId.safeParse(rawId);
  const found = id.success ? await repo.get({ id: id.data }) : undefined;
  return found ? ok({ job: agentJobView(found) }) : notFound();
}

const keyed = <T extends MatchableListing>(items: T[]) => items.map((item) => ({ ...item, keys: listingKeys(item) }));

/** Every job, archived ones included, so a bot cannot re-add something that was removed. */
const trackedJobs = async (repo: JobRepository) => keyed(await repo.listForMatching());

/** The shape a 409 has always had. */
const existingRef = ({ id, section, archived }: TrackedJob) => ({ id, section, deleted: archived });

/** What an agent learns about a match: never notes. */
const matchView = ({ id, section, archived, company, role, url }: TrackedJob) => ({ id, section, archived, company, role, url });

const LOOKS_THE_SAME =
  "This looks like a job already tracked under another link. If the two postings show they are separate openings, send differentOpening: true to add it.";

/**
 * Why an add is refused, or undefined to go ahead. The same title under another link is
 * nearly always the same job seen on a second site; only word order is weak enough to add.
 */
function refusal(hit: Match<TrackedJob> | undefined, differentOpening: boolean): OpResult | undefined {
  if (!hit) return undefined;
  const existing = existingRef(hit.found);
  if (hit.match === "same") return { status: 409, body: { error: "This job is already tracked", existing } };
  if (hit.reason !== "names" || differentOpening) return undefined;
  return { status: 409, body: { error: LOOKS_THE_SAME, existing, possibleDuplicate: matchView(hit.found) } };
}

/** Counting a repeat is bookkeeping: it never changes the answer. */
async function countRepeat(caller: WorkCaller | undefined): Promise<void> {
  try {
    await caller?.work.recordRefusal(caller.agentId);
  } catch (error) {
    console.warn(`Counting a refused add failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Agents add to the inbox (pending) and nowhere else; a human triages from there. */
export async function addJobOp(repo: JobRepository, input: unknown, caller?: WorkCaller): Promise<OpResult> {
  const body = checkValue(input, AgentCreateJob);
  if (!("value" in body)) return body;
  const { company, role, differentOpening = false, ...rest } = body.value;
  const candidate = { company: company.trim(), role: role.trim(), url: rest.url };
  const hit = bestMatch(candidate, await trackedJobs(repo));
  const refused = refusal(hit, differentOpening);
  if (refused) {
    await countRepeat(caller);
    return refused;
  }
  const job = normalizeForSection({ ...rest, ...candidate }, "pending");
  const id = await repo.add("pending", job);
  const added = { job: agentJobView({ id: id ?? "", section: "pending", job }) };
  return ok(hit ? { ...added, possibleDuplicate: matchView(hit.found) } : added, 201);
}

type Tracked = Awaited<ReturnType<typeof trackedJobs>>;
type Keyed = MatchableListing & { keys: ReturnType<typeof listingKeys> };

function checkOne(listing: Keyed, index: number, earlier: Keyed[], tracked: Tracked) {
  const hit = bestMatch(listing, tracked);
  const repeat = bestMatch(listing, earlier);
  const { company, role, url } = listing;
  const status = !hit ? "new" : hit.match === "same" ? "tracked" : "possible";
  const { id, section, archived } = hit?.found ?? {};
  const match = hit && { ...(hit.match === "same" ? { id, section, archived } : matchView(hit.found)), reason: hit.reason };
  return {
    index, company, role, url, status,
    ...(match && { match }),
    ...(repeat && { repeatOf: { index: earlier.indexOf(repeat.found), match: repeat.match, reason: repeat.reason } }),
  };
}

/** Which of these are already tracked? Reads the jobs once and writes nothing. */
export async function checkDuplicatesOp(repo: JobRepository, input: unknown): Promise<OpResult> {
  const body = checkValue(input, AgentCheckJobs);
  if (!("value" in body)) return body;
  const listings = keyed(body.value.listings.map((l) => ({ ...l, url: cleanJobUrl(l.url.trim()) })));
  const tracked = await trackedJobs(repo);
  return ok({ results: listings.map((listing, i) => checkOne(listing, i, listings.slice(0, i), tracked)) });
}

/** Another job that already has this URL (archived ones included), or undefined. */
async function urlTakenElsewhere(repo: JobRepository, id: string, url: string) {
  if (!url) return undefined;
  const others = (await trackedJobs(repo)).filter((job) => job.id !== id);
  // Blank names never match, so only the URL can collide.
  const hit = bestMatch({ company: "", role: "", url }, others);
  return hit && existingRef(hit.found);
}

/** Only url, notes, summary, score rationale and fit; the schema rejects every other field. */
export async function editJobOp(repo: JobRepository, rawId: unknown, input: unknown, caller?: WorkCaller): Promise<OpResult> {
  const id = JobId.safeParse(rawId);
  if (!id.success) return notFound();
  const edit = checkValue(input, AgentEditJob);
  if (!("value" in edit)) return edit;
  const found = await repo.get({ id: id.data });
  if (!found) return notFound();
  const claims = caller && (await checkClaims(caller, found, edit.value));
  if (claims && "refused" in claims) return claims.refused;
  const url = edit.value.url && cleanJobUrl(edit.value.url);
  const taken = url && url !== found.job.url ? await urlTakenElsewhere(repo, id.data, url) : undefined;
  if (taken) return { status: 409, body: { error: "Another job already has this URL", existing: taken } };
  const job = { ...found.job, ...edit.value, ...(url !== undefined && { url }) };
  await repo.save({ id: id.data }, { section: found.section, job });
  await claims?.finish();
  return ok({ job: agentJobView({ ...found, job }) });
}

/** Triage: move a job between sections, including out of the inbox. */
export async function moveJobOp(repo: JobRepository, rawId: unknown, input: unknown): Promise<OpResult> {
  const id = JobId.safeParse(rawId);
  if (!id.success) return notFound();
  const move = checkValue(input, AgentMoveJob);
  if (!("value" in move)) return move;
  const found = await repo.get({ id: id.data });
  if (!found) return notFound();
  if (found.section === move.value.to) return { status: 400, body: { error: `The job is already in ${found.section}` } };
  const { isNew: _dropped, ...rest } = found.job;
  const job = normalizeForSection(rest, move.value.to);
  await repo.save({ id: id.data }, { section: move.value.to, job });
  return ok({ job: agentJobView({ id: found.id, section: move.value.to, job }) });
}

/**
 * Soft-delete: the job leaves the board but its row stays, and the event log records who did it.
 * There is deliberately no hard delete and no restore; restoring stays with the signed-in user.
 */
export async function archiveJobOp(repo: JobRepository, rawId: unknown): Promise<OpResult> {
  const id = JobId.safeParse(rawId);
  const archived = id.success && (await repo.archive({ id: id.data }));
  return archived ? ok({ ok: true }) : notFound();
}
