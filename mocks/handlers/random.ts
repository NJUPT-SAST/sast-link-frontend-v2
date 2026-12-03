const CLIENT_ID_ALPHABET = "0123456789abcdef";
const CLIENT_SECRET_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

// Mock credentials are display data, but Math.random is a CodeQL finding. Draw
// from crypto.getRandomValues so the generated shapes match what the real token
// endpoint produces without relying on an insecure source.
function randomMockValue(length: number, alphabet: string): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

export function generateClientId(): string {
  return randomMockValue(32, CLIENT_ID_ALPHABET);
}

export function generateClientSecret(): string {
  return randomMockValue(32, CLIENT_SECRET_ALPHABET);
}
