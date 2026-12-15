const enc = new TextEncoder();
async function key(secret?: string) {
  if (!secret || secret.length < 32) throw Error("Signing unavailable");
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}
export async function sign(body: string, secret?: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.sign("HMAC", await key(secret), enc.encode(body)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function verify(
  body: Uint8Array<ArrayBuffer>,
  sig: string,
  secret?: string,
) {
  if (!/^[a-f0-9]{64}$/.test(sig) || body.length > 4096)
    throw Error("Invalid message");
  const bytes = Uint8Array.from(sig.match(/../g)!, (s) => parseInt(s, 16));
  if (!(await crypto.subtle.verify("HMAC", await key(secret), bytes, body)))
    throw Error("Invalid message");
  const data = JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(body),
  );
  if (
    !Number.isSafeInteger(data.ts) ||
    Math.abs(Date.now() - data.ts) > 300000 ||
    typeof data.nonce !== "string" ||
    !/^[-\w]{16,80}$/.test(data.nonce)
  )
    throw Error("Expired or malformed");
  return data;
}
