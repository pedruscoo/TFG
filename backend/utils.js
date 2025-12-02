import SHA256 from "crypto-js/sha256.js";

export function hashName(name) {
  return SHA256(name).toString();
}
