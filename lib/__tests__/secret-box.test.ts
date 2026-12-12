import { describe, expect, it } from "vitest";
import { openSecret, sealSecret, secretBoxKey } from "@/lib/secret-box";

const key = secretBoxKey("server-key");

describe("secretBoxKey", () => {
  // O — One: the same server key always gives the same 32-byte key, so a stored secret stays readable
  it("derives a stable 32-byte key from the server key", () => {
    expect(secretBoxKey("server-key").equals(key)).toBe(true);
    expect(key.length).toBe(32);
  });

  // M — Many: a different server key gives a different key
  it("gives a different key for a different server key", () => {
    expect(secretBoxKey("other-key").equals(key)).toBe(false);
  });
});

describe("sealSecret and openSecret", () => {
  // O — One
  it("opens what it sealed", () => {
    expect(openSecret(sealSecret("sk-ant-123", key), key)).toBe("sk-ant-123");
  });

  // M — Many: a fresh IV each time, so the same secret never seals to the same text
  it("seals the same secret differently each time", () => {
    expect(sealSecret("sk-ant-123", key)).not.toBe(sealSecret("sk-ant-123", key));
  });

  // I — Interface: the sealed text never contains the secret itself
  it("does not keep the secret in readable form", () => {
    expect(sealSecret("sk-ant-123", key)).not.toContain("sk-ant-123");
  });

  // E — Exceptions: the wrong key, tampering and garbage all read as nothing
  it("returns null when opened with the wrong key", () => {
    expect(openSecret(sealSecret("sk-ant-123", key), secretBoxKey("other-key"))).toBeNull();
  });

  it("returns null when the sealed text was changed", () => {
    const parts = sealSecret("sk-ant-123", key).split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(openSecret(parts.join("."), key)).toBeNull();
  });

  it("returns null when the tag was shortened", () => {
    const parts = sealSecret("sk-ant-123", key).split(".");
    parts[2] = Buffer.from(parts[2], "base64url").subarray(0, 4).toString("base64url");
    expect(openSecret(parts.join("."), key)).toBeNull();
  });

  it("returns null for text that is not a sealed secret", () => {
    expect(openSecret("not-a-box", key)).toBeNull();
    expect(openSecret("v9.a.b.c", key)).toBeNull();
    expect(openSecret("", key)).toBeNull();
  });
});
