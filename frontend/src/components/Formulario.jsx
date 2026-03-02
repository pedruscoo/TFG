import { useState } from "react";
import { registerPlayer, drawPlayers, getReceiver } from "../api.js";

export default function Formulario() {
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const [receiver, setReceiver] = useState("");
  const [loading, setLoading] = useState(false);
  const [commitment, setCommitment] = useState(null);
  const [secret, setSecret] = useState(null);

  // Convierte un nombre a array de 32 bytes
  const nameToBytes = (name) => {
    const bytes = new TextEncoder().encode(name);
    const result = new Array(32).fill(0);
    for (let i = 0; i < Math.min(bytes.length, 32); i++) {
      result[i] = bytes[i];
    }
    return result;
  };

  // Genera un secreto aleatorio de 32 bytes
  const generateSecret = () => {
    const arr = new Uint8Array(32);
    crypto.getRandomValues(arr);
    return Array.from(arr);
  };

  const handleRegister = async () => {
    if (!name) return setStatus("Escribe tu nombre primero");
    setLoading(true);
    setStatus("Generando prueba ZK...");
    try {
      const snarkjs = await import("snarkjs");
      const nameBytes = nameToBytes(name);
      const secretBytes = generateSecret();

      const input = { name: nameBytes, secret: secretBytes };

      const { proof, publicSignals } = await snarkjs.groth16.fullProve(
        input,
        "/commitment.wasm",
        "/commitment_final.zkey"
      );

      setCommitment(publicSignals);
      setSecret(secretBytes);

      await registerPlayer(publicSignals.join(","), proof, publicSignals);
      setStatus("Registrado correctamente con prueba ZK");
    } catch (e) {
      console.error(e);
      setStatus("Error al generar la prueba: " + e.message);
    }
    setLoading(false);
  };

  const handleDraw = async () => {
    await drawPlayers();
    setStatus("Sorteo realizado");
  };

  const handleGetReceiver = async () => {
    if (!commitment) return setStatus("Primero regístrate");
    setLoading(true);
    setStatus("Generando prueba de identidad...");
    try {
      const snarkjs = await import("snarkjs");
      const nameBytes = nameToBytes(name);

      const { proof, publicSignals } = await snarkjs.groth16.fullProve(
        { name: nameBytes, secret: secret },
        "/commitment.wasm",
        "/commitment_final.zkey"
      );

      const res = await getReceiver(commitment.join(","), proof, publicSignals);
      setReceiver(res.data.receiverCommitment);
      setStatus("Tu amigo invisible ha sido revelado");
    } catch (e) {
      console.error(e);
      setStatus("Error: " + e.message);
    }
    setLoading(false);
  };

  return (
    <div style={{ padding: "2rem", maxWidth: "500px", margin: "0 auto" }}>
      <h1>🎁 Amigo Invisible ZK</h1>
      <input
        type="text"
        placeholder="Tu nombre"
        value={name}
        onChange={(e) => setName(e.target.value)}
        style={{ width: "100%", padding: "8px", marginBottom: "1rem" }}
      />
      <div style={{ marginBottom: "1rem" }}>
        <button onClick={handleRegister} disabled={loading}>
          {loading ? "Procesando..." : "Registrarse"}
        </button>
        <button onClick={handleDraw} disabled={loading} style={{ marginLeft: "1rem" }}>
          Hacer sorteo
        </button>
      </div>
      <button onClick={handleGetReceiver} disabled={loading}>
        Ver tu amigo invisible
      </button>
      {status && <p style={{ marginTop: "1rem", color: loading ? "orange" : "green" }}>{status}</p>}
      {receiver && (
        <div style={{ marginTop: "1rem", padding: "1rem", background: "#f0f0f0", borderRadius: "8px" }}>
          <p><strong>Tu amigo invisible tiene el commitment:</strong></p>
          <p style={{ fontSize: "12px", wordBreak: "break-all" }}>{receiver}</p>
        </div>
      )}
    </div>
  );
}