// One behavior suite, run against every JobRepository implementation (Liskov: any
// backend must be substitutable). Only behavior that holds for every backend is
// asserted here.
import { describe, expect, it } from "vitest";
import { AmbiguousJobError } from "@/lib/job-ops";
import type { JobRepository } from "@/lib/job-repository";
import type { JobsData } from "@/lib/jobs";

export interface ContractSubject {
  repo: JobRepository;
  /** Puts a board into the backend's storage before the repository is used. */
  seed(board: Partial<JobsData>): Promise<void>;
}

const EMPTY: JobsData = { applied: [], prospect: [], local: [], staffing: [], passed: [], pending: [] };
type Job = Record<string, unknown>;
const prospect = (role: string, extra: Job = {}): Job => ({ company: "Acme", role, fit: "good", salary: "", notes: "", url: "", ...extra });
const ref = (role: string, section: "prospect" | "passed" | "pending" = "prospect") => ({ section, company: "Acme", role });
const roles = (jobs: unknown[]) => (jobs as Job[]).map((j) => j.role);

export function describeJobRepositoryContract(name: string, make: () => ContractSubject): void {
  describe(`JobRepository contract: ${name}`, () => {
    // Z — Zero
    it("reads an empty board with every section present", async () => {
      expect(await make().repo.readBoard()).toEqual(EMPTY);
    });

    it("finds nothing in an empty board", async () => {
      const { repo } = make();

      expect(await repo.get(ref("A"))).toBeUndefined();
      expect(await repo.save(ref("A"), { section: "prospect", job: prospect("A") })).toBe(false);
      expect(await repo.archive(ref("A"))).toBe(false);
    });

    // O — One
    it("adds a job to the front of its section", async () => {
      const { repo, seed } = make();
      await seed({ prospect: [prospect("Old")] as never });

      await repo.add("prospect", prospect("New"));

      expect(roles((await repo.readBoard()).prospect)).toEqual(["New", "Old"]);
    });

    it("gets a job by section, company and role", async () => {
      const { repo, seed } = make();
      await seed({ prospect: [prospect("A"), prospect("B")] as never });

      const found = await repo.get(ref("B"));

      expect(found?.section).toBe("prospect");
      expect(found?.job.role).toBe("B");
    });

    // M — Many
    it("adds many jobs at once, last added first, like adding them one at a time", async () => {
      const { repo } = make();

      await repo.addMany("pending", [prospect("A"), prospect("B"), prospect("C")]);

      expect(roles((await repo.readBoard()).pending)).toEqual(["C", "B", "A"]);
    });

    it("patches each job with its own updates", async () => {
      const { repo, seed } = make();
      await seed({ prospect: [prospect("A"), prospect("B")] as never });

      const result = await repo.patch([
        { target: ref("A"), updates: { notes: "one" } },
        { target: ref("B"), updates: { notes: "two" } },
      ]);

      expect(result.updated).toBe(2);
      expect(((await repo.readBoard()).prospect as unknown as Job[]).map((j) => j.notes)).toEqual(["one", "two"]);
    });

    // B — Boundary
    it("saves a job in place without disturbing its neighbours", async () => {
      const { repo, seed } = make();
      await seed({ prospect: [prospect("A"), prospect("B"), prospect("C")] as never });

      await repo.save(ref("B"), { section: "prospect", job: prospect("B", { notes: "edited" }) });

      const board = (await repo.readBoard()).prospect as unknown as Job[];
      expect(board.map((j) => [j.role, j.notes])).toEqual([["A", ""], ["B", "edited"], ["C", ""]]);
    });

    it("moves a job to the front of another section", async () => {
      const { repo, seed } = make();
      await seed({ prospect: [prospect("Mover")] as never, passed: [prospect("Already")] as never });

      await repo.save(ref("Mover"), { section: "passed", job: prospect("Mover") });

      const board = await repo.readBoard();
      expect(board.prospect).toEqual([]);
      expect(roles(board.passed)).toEqual(["Mover", "Already"]);
    });

    it("keeps fields the schema does not know through save and patch", async () => {
      const { repo, seed } = make();
      await seed({ prospect: [prospect("A", { custom: { nested: true } })] as never });

      await repo.patch([{ target: ref("A"), updates: { notes: "n" } }]);

      expect(((await repo.readBoard()).prospect as unknown as Job[])[0]).toMatchObject({ custom: { nested: true }, notes: "n" });
    });

    it("removes an archived job from the board and leaves the others", async () => {
      const { repo, seed } = make();
      await seed({ prospect: [prospect("Keep"), prospect("Drop")] as never });

      expect(await repo.archive(ref("Drop"))).toBe(true);

      expect(roles((await repo.readBoard()).prospect)).toEqual(["Keep"]);
      expect(await repo.get(ref("Drop"))).toBeUndefined();
    });

    // B — Boundary: an agent must not add what is already tracked
    it("finds an existing job by URL", async () => {
      const { repo, seed } = make();
      await seed({ prospect: [prospect("A", { url: "https://x.test/1" })] as never });

      const found = await repo.findExisting({ url: "https://x.test/1", company: "Other", role: "Other" });

      expect(found?.section).toBe("prospect");
    });

    it("finds an existing job by company and role in any section", async () => {
      const { repo, seed } = make();
      await seed({ passed: [prospect("A")] as never });

      expect((await repo.findExisting({ url: "", company: "Acme", role: "A" }))?.section).toBe("passed");
    });

    it("finds nothing for a new job", async () => {
      const { repo, seed } = make();
      await seed({ prospect: [prospect("A", { url: "https://x.test/1" })] as never });

      expect(await repo.findExisting({ url: "https://x.test/2", company: "Acme", role: "B" })).toBeUndefined();
    });

    it("does not treat two jobs with no URL as the same job", async () => {
      const { repo, seed } = make();
      await seed({ prospect: [prospect("A", { url: "" })] as never });

      expect(await repo.findExisting({ url: "", company: "Other", role: "Other" })).toBeUndefined();
    });

    // M — Many: what duplicate checking compares against
    it("lists every job's names and link for matching, and nothing else", async () => {
      const { repo, seed } = make();
      await seed({ prospect: [prospect("A", { url: "https://x.test/1", notes: "secret" })] as never, passed: [prospect("B")] as never });

      const listed = await repo.listForMatching();

      expect(listed.map(({ id: _id, ...rest }) => rest).sort((a, b) => a.role.localeCompare(b.role))).toEqual([
        { section: "prospect", company: "Acme", role: "A", url: "https://x.test/1", archived: false },
        { section: "passed", company: "Acme", role: "B", url: "", archived: false },
      ]);
      expect(listed.every((j) => j.id)).toBe(true);
    });

    // I — Interface: patch reports what it could not find and still applies the rest
    it("reports unknown patch targets and still updates the others", async () => {
      const { repo, seed } = make();
      await seed({ prospect: [prospect("A")] as never });

      const result = await repo.patch([
        { target: ref("A"), updates: { notes: "x" } },
        { target: ref("Missing"), updates: { notes: "y" } },
      ]);

      expect(result).toEqual({ updated: 1, notFound: [ref("Missing")], ambiguous: [] });
    });

    // E — Exception: unknown jobs change nothing
    it("leaves the board untouched when the job is unknown", async () => {
      const { repo, seed } = make();
      await seed({ prospect: [prospect("A")] as never });
      const before = await repo.readBoard();

      await repo.save(ref("Nope"), { section: "passed", job: prospect("Nope") });
      await repo.archive(ref("Nope"));
      await repo.patch([{ target: ref("Nope"), updates: { notes: "x" } }]);
      await repo.addMany("pending", []);

      expect(await repo.readBoard()).toEqual(before);
    });
  
    // Issue #3: two jobs can share a company and role
    describe("when two jobs share a company and role", () => {
      const twins = async () => {
        const subject = make();
        await subject.seed({ prospect: [prospect("Twin", { notes: "first" }), prospect("Twin", { notes: "second" })] as never });
        const jobs = (await subject.repo.readBoard()).prospect as unknown as Job[];
        return { repo: subject.repo, ids: jobs.map((j) => j.id as string) };
      };
      const notes = async (repo: JobRepository, section: "prospect" | "passed" = "prospect") =>
        ((await repo.readBoard())[section] as unknown as Job[]).map((j) => j.notes);

      it("gives each its own id", async () => {
        const { ids } = await twins();

        expect(ids.every(Boolean)).toBe(true);
        expect(new Set(ids).size).toBe(2);
      });

      it("gets the second one by id", async () => {
        const { repo, ids } = await twins();

        expect((await repo.get({ id: ids[1] }))?.job.notes).toBe("second");
      });

      it("moves only the second one by id, keeping its id", async () => {
        const { repo, ids } = await twins();

        await repo.save({ id: ids[1] }, { section: "passed", job: prospect("Twin", { notes: "second" }) });

        expect(await notes(repo)).toEqual(["first"]);
        expect((await repo.get({ id: ids[1] }))?.section).toBe("passed");
      });

      it("patches only the second one by id", async () => {
        const { repo, ids } = await twins();

        await repo.patch([{ target: { id: ids[1] }, updates: { notes: "changed", id: "hijack" } }]);

        expect(await notes(repo)).toEqual(["first", "changed"]);
        expect((await repo.get({ id: ids[1] }))?.job.notes).toBe("changed");
      });

      it("archives only the second one by id", async () => {
        const { repo, ids } = await twins();

        await repo.archive({ id: ids[1] });

        expect(await notes(repo)).toEqual(["first"]);
      });

      it("refuses to get, save or archive by name, and changes nothing", async () => {
        const { repo } = await twins();

        await expect(repo.get(ref("Twin"))).rejects.toThrow(AmbiguousJobError);
        await expect(repo.save(ref("Twin"), { section: "passed", job: prospect("Twin") })).rejects.toThrow(AmbiguousJobError);
        await expect(repo.archive(ref("Twin"))).rejects.toThrow(AmbiguousJobError);
        expect(await notes(repo)).toEqual(["first", "second"]);
      });

      it("reports an ambiguous patch target and still applies the others", async () => {
        const { repo } = await twins();
        await repo.add("prospect", prospect("Solo"));

        const result = await repo.patch([
          { target: ref("Twin"), updates: { notes: "x" } },
          { target: ref("Solo"), updates: { notes: "y" } },
        ]);

        expect(result).toMatchObject({ updated: 1, notFound: [], ambiguous: [ref("Twin")] });
        expect(await notes(repo)).toEqual(["y", "first", "second"]);
      });

      it("names the candidates in the error, so a caller can pick one by id", async () => {
        const { repo, ids } = await twins();

        const error = await repo.get(ref("Twin")).catch((e: unknown) => e);

        expect((error as AmbiguousJobError).matches.map((m) => m.id)).toEqual(ids);
      });

      it("hands back the candidates with an ambiguous patch target, so no second read is needed", async () => {
        const { repo, ids } = await twins();

        const { ambiguous } = await repo.patch([{ target: ref("Twin"), updates: { notes: "x" } }]);

        expect(ambiguous[0].matches.map((m) => m.id)).toEqual(ids);
      });

      it("requires section to match when both id and section are given", async () => {
        const { repo, ids } = await twins();
        const wrongSection = { id: ids[1], section: "passed" as const };

        expect(await repo.get(wrongSection)).toBeUndefined();
        expect(await repo.save(wrongSection, { section: "passed", job: prospect("Twin") })).toBe(false);
        expect(await repo.archive(wrongSection)).toBe(false);
        expect(await repo.patch([{ target: wrongSection, updates: { notes: "wrong" } }])).toEqual({
          updated: 0, notFound: [wrongSection], ambiguous: [],
        });
        expect(await notes(repo)).toEqual(["first", "second"]);
      });
    });

    it("returns the new job's id from add, and finds the job by it", async () => {
      const { repo } = make();

      const id = await repo.add("prospect", prospect("A"));

      expect(id).toEqual(expect.any(String));
      expect((await repo.get({ id: id! }))?.job.role).toBe("A");
    });

    it("gives added jobs fresh ids even when the caller sends an id already in use", async () => {
      const { repo } = make();
      const taken = (await repo.add("prospect", prospect("Existing")))!;

      const added = await repo.add("prospect", prospect("Single", { id: taken }));
      await repo.addMany("prospect", [prospect("Batch", { id: taken })]);

      const ids = ((await repo.readBoard()).prospect as unknown as Job[]).map((j) => j.id);
      expect(added).not.toBe(taken);
      expect(new Set(ids).size).toBe(3);
    });
  });
}
