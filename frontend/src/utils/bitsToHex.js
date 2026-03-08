export function bitsToHex(bits) {
  // bits es array de 256 strings "0"/"1" o números 0/1
  const bytes = [];
  for (let i = 0; i < 256; i += 8) {
    const byte = bits.slice(i, i + 8).join("");
    bytes.push(parseInt(byte, 2));
  }
  return bytes.map(b => b.toString(16).padStart(2, "0")).join("");
}
