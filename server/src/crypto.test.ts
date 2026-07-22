import { beforeEach, describe, expect, it } from "vitest";
import { decrypt, encrypt, hashPassword, verifyPassword } from "./crypto";

beforeEach(() => {
  process.env.ENCRYPTION_KEY = "0".repeat(64);
});

describe("encrypt/decrypt", () => {
  it("round-trips a plaintext string", () => {
    const plaintext = "access-sandbox-1234-abcd";
    const ciphertext = encrypt(plaintext);
    expect(ciphertext).not.toBe(plaintext);
    expect(decrypt(ciphertext)).toBe(plaintext);
  });

  it("produces a different ciphertext each call (random IV)", () => {
    const a = encrypt("same-input");
    const b = encrypt("same-input");
    expect(a).not.toBe(b);
  });

  it("throws when the ciphertext has been tampered with", () => {
    const ciphertext = encrypt("access-sandbox-1234-abcd");
    const [iv, authTag, body] = ciphertext.split(":");
    const tamperedByte = body.slice(0, 2) === "00" ? "ff" : "00";
    const tampered = [iv, authTag, tamperedByte + body.slice(2)].join(":");
    expect(() => decrypt(tampered)).toThrow();
  });

  it("throws when ENCRYPTION_KEY is missing", () => {
    delete process.env.ENCRYPTION_KEY;
    expect(() => encrypt("x")).toThrow("ENCRYPTION_KEY is not set");
  });

  it("throws when ENCRYPTION_KEY is the wrong length", () => {
    process.env.ENCRYPTION_KEY = "abcd";
    expect(() => encrypt("x")).toThrow("ENCRYPTION_KEY must be 32 bytes");
  });
});

describe("hashPassword/verifyPassword", () => {
  it("verifies the correct password", () => {
    const hash = hashPassword("correct horse battery staple");
    expect(verifyPassword("correct horse battery staple", hash)).toBe(true);
  });

  it("rejects an incorrect password", () => {
    const hash = hashPassword("correct horse battery staple");
    expect(verifyPassword("wrong password", hash)).toBe(false);
  });

  it("produces a different hash each call (random salt)", () => {
    const a = hashPassword("same-password");
    const b = hashPassword("same-password");
    expect(a).not.toBe(b);
    expect(verifyPassword("same-password", a)).toBe(true);
    expect(verifyPassword("same-password", b)).toBe(true);
  });

  it("rejects a malformed stored hash", () => {
    expect(verifyPassword("anything", "not-a-valid-stored-hash")).toBe(false);
    expect(verifyPassword("anything", "")).toBe(false);
  });
});
