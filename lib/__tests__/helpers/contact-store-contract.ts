import { describe, expect, it } from "vitest";
import { DuplicateContactError, type ContactStore } from "@/lib/contacts-store";
import type { NewContact } from "@/lib/contacts";

export const newContact = (over: Partial<NewContact> = {}): NewContact => ({
  companyKey: "harborline", company: "Harborline", name: "Priya Raman", title: "Senior Recruiter", link: "",
  note: "", reason: "", sourceUrl: "", sourceLabel: "", origin: "you", jobId: null, messagedOn: null, ...over,
});

export function contactStoreContract(makeStore: () => ContactStore): void {
  describe("ContactStore contract", () => {
    it("lists nothing for a company with no contacts", async () => {
      expect(await makeStore().list("harborline")).toEqual([]);
    });

    it("returns an added contact with an id and a time", async () => {
      const store = makeStore();
      const added = await store.add(newContact({ jobId: "00000000-0000-4000-8000-000000000001", messagedOn: "2026-12-29" }));
      expect(added.id).toBeTruthy();
      expect(added.createdAt).toBeTruthy();
      expect(await store.list("harborline")).toEqual([added]);
      expect(await store.get(added.id)).toEqual(added);
    });

    it("keeps each company's contacts apart, oldest first", async () => {
      const store = makeStore();
      await store.add(newContact({ name: "Jonah Feld", createdAt: "2026-12-02T00:00:00.000Z" }));
      await store.add(newContact({ createdAt: "2026-12-01T00:00:00.000Z" }));
      await store.add(newContact({ companyKey: "tidewell", company: "Tidewell" }));
      expect((await store.list("harborline")).map((c) => c.name)).toEqual(["Priya Raman", "Jonah Feld"]);
    });

    it("lists everyone at every company, oldest first", async () => {
      const store = makeStore();
      expect(await store.listAll()).toEqual([]);
      await store.add(newContact({ createdAt: "2026-12-02T00:00:00.000Z" }));
      await store.add(newContact({ companyKey: "tidewell", company: "Tidewell", name: "Jonah Feld", createdAt: "2026-12-01T00:00:00.000Z" }));
      expect((await store.listAll()).map((c) => c.name)).toEqual(["Jonah Feld", "Priya Raman"]);
    });

    it("lists more than one page of rows", async () => {
      const store = makeStore();
      for (let i = 0; i < 1002; i++) await store.add(newContact({ name: `Person ${i}` }));
      expect(await store.list("harborline")).toHaveLength(1002);
      expect(await store.listAll()).toHaveLength(1002);
    });

    it("refuses an exact repeat, whatever the case, spacing or link form", async () => {
      const store = makeStore();
      await store.add(newContact({ link: "https://www.linkedin.com/in/priya-example/" }));
      const repeat = newContact({ name: " priya  RAMAN", link: "linkedin.com/in/priya-example" });
      await expect(store.add(repeat)).rejects.toBeInstanceOf(DuplicateContactError);
    });

    it("changes only the fields given", async () => {
      const store = makeStore();
      const added = await store.add(newContact());
      const changed = await store.update(added, { messagedOn: "2026-12-30" });
      expect(changed).toEqual({ ...added, messagedOn: "2026-12-30" });
      expect(await store.update(changed!, { messagedOn: null })).toEqual(added);
    });

    it("refuses a change that would repeat another contact", async () => {
      const store = makeStore();
      await store.add(newContact());
      const other = await store.add(newContact({ name: "Jonah Feld" }));
      await expect(store.update(other, { name: "Priya Raman" })).rejects.toBeInstanceOf(DuplicateContactError);
    });

    it("removes a contact for good", async () => {
      const store = makeStore();
      const added = await store.add(newContact());
      expect(await store.remove(added.id)).toBe(true);
      expect(await store.remove(added.id)).toBe(false);
      expect(await store.get(added.id)).toBeUndefined();
    });
  });
}
