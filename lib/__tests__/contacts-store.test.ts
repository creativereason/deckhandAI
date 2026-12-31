// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ContactsNotSetUpError, fileContactStore, memoryContactStore, supabaseContactStore } from "@/lib/contacts-store";
import { contactStoreContract, newContact } from "./helpers/contact-store-contract";
import { fakeContactsClient } from "./helpers/fake-contacts-client";

describe("file contact store", () => {
  contactStoreContract(memoryContactStore);

  const io = (read: () => Promise<string>) => {
    const written: string[] = [];
    return { written, store: fileContactStore({ read, write: async (next) => void written.push(next) }) };
  };

  it("counts a missing file as no contacts", async () => {
    const { store } = io(async () => { throw new Error("GitHub read failed: 404 Not Found"); });
    expect(await store.list("harborline")).toEqual([]);
  });

  it("never overwrites a file it couldn't read", async () => {
    const { store, written } = io(async () => { throw new Error("GitHub read failed: 500"); });
    await expect(store.add(newContact())).rejects.toThrow("500");
    expect(written).toEqual([]);
  });

  it("writes one change at a time, so none is lost", async () => {
    const store = memoryContactStore();
    await Promise.all([store.add(newContact()), store.add(newContact({ name: "Jonah Feld" }))]);
    expect(await store.list("harborline")).toHaveLength(2);
  });
});

describe("Supabase contact store", () => {
  contactStoreContract(() => supabaseContactStore(fakeContactsClient().client));

  it.each(["PGRST205", "42P01"])("says contacts aren't set up when the table is missing (%s)", async (code) => {
    const store = supabaseContactStore(fakeContactsClient({ code, message: "missing" }).client);
    await expect(store.list("harborline")).rejects.toBeInstanceOf(ContactsNotSetUpError);
    await expect(store.add(newContact())).rejects.toBeInstanceOf(ContactsNotSetUpError);
  });

  it("passes on any other failure", async () => {
    const store = supabaseContactStore(fakeContactsClient({ code: "XX000", message: "boom" }).client);
    await expect(store.list("harborline")).rejects.toThrow("boom");
  });

  it("stores a job id only when it is a uuid", async () => {
    const fake = fakeContactsClient();
    await supabaseContactStore(fake.client).add(newContact({ jobId: "not-a-uuid" }));
    expect(fake.rows[0].job_id).toBeNull();
  });
});
