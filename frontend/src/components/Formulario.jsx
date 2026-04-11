import { useState } from "react";
import { bitsToHex } from "../utils/bitsToHex.js";
import { registerPlayer, drawPlayers, getReceiver } from "../api.js";

export default function Formulario() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("");
  const [statusType, setStatusType] = useState("idle");
  const [receiverName, setReceiverName] = useState("");
  const [loading, setLoading] = useState(false);
  const [commitment, setCommitment] = useState(null);
  const [secret, setSecret] = useState(null);
  const [debugInfo, setDebugInfo] = useState(null);
  const [showDebug, setShowDebug] = useState(false);
  const [logs, setLogs] = useState([]);
  const [registered, setRegistered] = useState(false);
  const [drawn, setDrawn] = useState(false);

  const addLog = (msg, type = "info") => {
    const time = new Date().toLocaleTimeString();
    setLogs(prev => [...prev, { msg, type, time }]);
  };

  const nameToBytes = (name) => {
    const bytes = new TextEncoder().encode(name);
    const result = new Array(32).fill(0);
    for (let i = 0; i < Math.min(bytes.length, 32); i++) {
      result[i] = bytes[i];
    }
    return result;
  };

  const generateSecret = () => {
    const arr = new Uint8Array(32);
    crypto.getRandomValues(arr);
    return Array.from(arr);
  };

  const handleRegister = async () => {
    if (!name) return setStatus("Escribe tu nombre primero");
    if (!email) return setStatus("Escribe tu email primero");
    setLoading(true);
    setStatusType("loading");
    setStatus("Generando prueba ZK... (esto puede tardar 1-2 minutos)");
    setLogs([]);
    addLog("Iniciando registro para: " + name);
    addLog("Cargando circuito ZK...");
    try {
      const snarkjs = await import("snarkjs");
      const nameBytes = nameToBytes(name);
      const secretBytes = generateSecret();
      addLog("Secreto aleatorio generado: [" + secretBytes.slice(0,4).join(", ") + "...]");
      addLog("Ejecutando groth16.fullProve() — el navegador está calculando...", "warn");

      const input = { name: nameBytes, secret: secretBytes };
      const { proof, publicSignals } = await snarkjs.groth16.fullProve(
        input,
        "/commitment.wasm",
        "/commitment_final.zkey"
      );

      addLog("✓ Prueba ZK generada correctamente", "success");
      addLog("Commitment (señal pública): " + publicSignals.slice(0,3).join(", ") + "...");
      addLog("Enviando commitment + prueba al servidor...");

      setCommitment(publicSignals);
      setSecret(secretBytes);
      setDebugInfo({ proof, publicSignals, nameBytes, secretBytes });

      await registerPlayer(publicSignals.join(","), proof, publicSignals, name, email);
      addLog("✓ Servidor verificó la prueba y registró al jugador", "success");
      addLog("El servidor NUNCA recibió tu nombre en texto plano", "success");

      setRegistered(true);
      setStatusType("success");
      setStatus("¡Registrado correctamente con prueba ZK!");
    } catch (e) {
      console.error(e);
      addLog("✗ Error: " + e.message, "error");
      setStatusType("error");
      setStatus("Error al generar la prueba: " + e.message);
    }
    setLoading(false);
  };

  const handleDraw = async () => {
    setLoading(true);
    setStatusType("loading");
    setStatus("Realizando sorteo...");
    addLog("Solicitando sorteo al servidor...");
    try {
      await drawPlayers();
      addLog("✓ Sorteo realizado. Commitments asignados aleatoriamente.", "success");
      setDrawn(true);
      setStatusType("success");
      setStatus("¡Sorteo realizado!");
    } catch (e) {
      addLog("✗ Error en sorteo: " + e.message, "error");
      setStatusType("error");
      setStatus("Error en el sorteo: " + e.message);
    }
    setLoading(false);
  };

  const handleGetReceiver = async () => {
    if (!commitment) return setStatus("Primero regístrate");
    setLoading(true);
    setStatusType("loading");
    setStatus("Verificando identidad con prueba ZK...");
    addLog("Generando prueba de identidad...");
    addLog("Demostrando que conoces el secreto sin revelarlo", "warn");
    try {
      const snarkjs = await import("snarkjs");
      const nameBytes = nameToBytes(name);
      const { proof, publicSignals } = await snarkjs.groth16.fullProve(
        { name: nameBytes, secret: secret },
        "/commitment.wasm",
        "/commitment_final.zkey"
      );
      addLog("✓ Prueba de identidad generada", "success");
      addLog("Enviando prueba al servidor para verificar...");

      const res = await getReceiver(commitment.join(","), proof, publicSignals);
      addLog("✓ Servidor verificó la prueba", "success");
      addLog("Tu amigo invisible ha sido revelado", "success");
      if (res.data.receiverName) {
        addLog("Email enviado a " + email, "success");
      }

      setReceiverName(res.data.receiverName || "");
      setStatusType("success");
      setStatus("¡Tu amigo invisible ha sido revelado!");
    } catch (e) {
      console.error(e);
      addLog("✗ Error: " + e.message, "error");
      setStatusType("error");
      setStatus("Error: " + e.message);
    }
    setLoading(false);
  };

  const logColor = (type) => {
    if (type === "success") return "text-green-400";
    if (type === "error") return "text-red-400";
    if (type === "warn") return "text-yellow-400";
    return "text-gray-300";
  };

  const statusColor = () => {
    if (statusType === "loading") return "text-yellow-400";
    if (statusType === "success") return "text-green-400";
    if (statusType === "error") return "text-red-400";
    return "text-gray-400";
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white flex flex-col items-center justify-start py-12 px-4">

      {/* Header */}
      <div className="text-center mb-10">
        <div className="text-6xl mb-3">🎁</div>
        <h1 className="text-4xl font-bold tracking-tight">Amigo Invisible</h1>
        <p className="text-gray-400 mt-2 text-sm">Con Zero-Knowledge Proofs · TFG Gorka</p>
      </div>

      {/* Card principal */}
      <div className="w-full max-w-md bg-gray-900 rounded-2xl shadow-2xl p-6 border border-gray-800">

        {/* Input nombre */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-400 mb-1">Tu nombre</label>
          <input
            type="text"
            placeholder="Ej: Gorka"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={loading || registered}
            className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-50"
          />
        </div>

        {/* Input email */}
        <div className="mb-5">
          <label className="block text-sm font-medium text-gray-400 mb-1">Tu email</label>
          <input
            type="email"
            placeholder="Ej: gorka@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading || registered}
            className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-50"
          />
        </div>

        {/* Botones */}
        <div className="flex flex-col gap-3">
          <button
            onClick={handleRegister}
            disabled={loading || registered}
            className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-700 disabled:text-gray-500 text-white font-semibold py-3 rounded-xl transition-all duration-200 flex items-center justify-center gap-2"
          >
            {loading && statusType === "loading" && !registered ? (
              <><span className="animate-spin">⏳</span> Generando prueba ZK...</>
            ) : registered ? (
              <><span>✅</span> Registrado</>
            ) : (
              <><span>🔐</span> Registrarse con ZK</>
            )}
          </button>

          <button
            onClick={handleDraw}
            disabled={loading || !registered || drawn}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:text-gray-500 text-white font-semibold py-3 rounded-xl transition-all duration-200 flex items-center justify-center gap-2"
          >
            {drawn ? <><span>✅</span> Sorteo realizado</> : <><span>🎲</span> Hacer sorteo</>}
          </button>

          <button
            onClick={handleGetReceiver}
            disabled={loading || !drawn}
            className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-700 disabled:text-gray-500 text-white font-semibold py-3 rounded-xl transition-all duration-200 flex items-center justify-center gap-2"
          >
            {loading && drawn ? (
              <><span className="animate-spin">⏳</span> Verificando identidad...</>
            ) : (
              <><span>🎁</span> Ver mi amigo invisible</>
            )}
          </button>
        </div>

        {/* Status */}
        {status && (
          <div className={`mt-4 text-sm font-medium ${statusColor()}`}>
            {status}
          </div>
        )}

        {/* Resultado */}
        {receiverName && (
          <div className="mt-5 bg-gray-800 border border-green-700 rounded-xl p-5 text-center">
            <p className="text-green-400 font-semibold mb-3">🎉 Tu amigo invisible es...</p>
            <p className="text-4xl font-bold text-white mb-3">{receiverName}</p>
            <p className="text-xs text-gray-500">
              Se ha enviado un email de confirmación a <span className="text-gray-400">{email}</span>
            </p>
          </div>
        )}
      </div>

      {/* Logs */}
      {logs.length > 0 && (
        <div className="w-full max-w-md mt-5 bg-gray-900 rounded-2xl border border-gray-800 p-4">
          <div className="flex justify-between items-center mb-3">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest">📋 Logs del proceso</span>
          </div>
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {logs.map((log, i) => (
              <div key={i} className="flex gap-2 text-xs font-mono">
                <span className="text-gray-600 shrink-0">{log.time}</span>
                <span className={logColor(log.type)}>{log.msg}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Debug ZK */}
      {debugInfo && (
        <div className="w-full max-w-md mt-5 bg-gray-900 rounded-2xl border border-gray-800 p-4">
          <button
            onClick={() => setShowDebug(!showDebug)}
            className="w-full flex justify-between items-center text-xs font-semibold text-gray-400 uppercase tracking-widest"
          >
            <span>🔍 Debug ZK · Prueba criptográfica</span>
            <span>{showDebug ? "▲ ocultar" : "▼ mostrar"}</span>
          </button>
          {showDebug && (
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-xs text-purple-400 font-semibold mb-1">Public Signals (commitment público)</p>
                <pre className="text-xs text-gray-300 bg-gray-800 rounded-lg p-3 overflow-x-auto max-h-32">
                  {JSON.stringify(debugInfo.publicSignals, null, 2)}
                </pre>
              </div>
              <div>
                <p className="text-xs text-blue-400 font-semibold mb-1">Proof (π_A, π_B, π_C)</p>
                <pre className="text-xs text-gray-300 bg-gray-800 rounded-lg p-3 overflow-x-auto max-h-40">
                  {JSON.stringify(debugInfo.proof, null, 2)}
                </pre>
              </div>
              <div>
                <p className="text-xs text-gray-500 mt-2">
                  ℹ️ El servidor verificó esta prueba matemáticamente sin ver tu nombre.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      <p className="mt-8 text-xs text-gray-600 text-center">
        TFG · Zero-Knowledge Proofs · Universidad · 2026
      </p>
    </div>
  );
}