import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

// Seals small secrets (an AI provider key) before they go into the database, so a
// database export or backup on its own never shows them. The key is derived from the
// Supabase server key, which already lives only in the server's environment.
const VERSION = "v1";
const ALGORITHM = "aes-256-gcm";

export function secretBoxKey(serverKey: string): Buffer {
  return createHmac("sha256", serverKey).update("deckhand-secret-box").digest();
}

export function sealSecret(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const sealed = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const parts = [iv, cipher.getAuthTag(), sealed].map((b) => b.toString("base64url"));
  return [VERSION, ...parts].join(".");
}

/** Returns null for anything it can't open: the wrong key, changed text or not a sealed secret. */
export function openSecret(box: string, key: Buffer): string | null {
  const [version, iv, tag, sealed] = box.split(".");
  if (version !== VERSION || !iv || !tag || !sealed) return null;
  try {
    // A fixed tag length stops a shortened tag from weakening the check.
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, "base64url"), { authTagLength: 16 });
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(sealed, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
