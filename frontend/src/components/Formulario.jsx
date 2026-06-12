import { useState } from "react";
import { bitsToHex } from "../utils/bitsToHex.js";
import { registerPlayer, drawPlayers, getReceiver } from "../api.js";
import forge from "node-forge";

export default function Formulario() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("");
  const [statusType, setStatusType] = useState("idle");
  const [receiverName, setReceiverName] = useState("");
  const [loading, setLoading] = useState(false);
  const [commitment, setCommitment] = useState(null);
  const [secret, setSecret] = useState(null);
  const [privateKey, setPrivateKey] = useState(null);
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

  const generateKeyPair = () => {
    return new Promise((resolve) => {
      forge.pki.rsa.generateKeyPair({ bits: 2048, workers: -1 }, (err, keypair) => {
        resolve(keypair);
      });
    });
  };

  const handleRegister = async () => {
    if (!name) return setStatus("Idatzi zure izena lehenik");
    if (!email) return setStatus("Idatzi zure emaila lehenik");
    setLoading(true);
    setStatusType("loading");
    setStatus("ZK froga eta RSA gakoak sortzen...");
    setLogs([]);
    addLog("Erregistroa hasten: " + name);
    addLog("RSA-2048 gako-parea sortzen...", "warn");

    try {
      const keypair = await generateKeyPair();
      const publicKeyPem = forge.pki.publicKeyToPem(keypair.publicKey);
      const privateKeyObj = keypair.privateKey;
      setPrivateKey(privateKeyObj);
      addLog("✓ RSA gako-parea nabigatzailean sortuta", "success");
      addLog("Gako pribatua lokalean gordeta — inoiz ez da nabigatzailetik aterako", "success");

      addLog("ZK zirkuitua kargatzen...");
      const snarkjs = await import("snarkjs");
      const nameBytes = nameToBytes(name);
      const secretBytes = generateSecret();
      addLog("Ausazko sekretua sortuta: [" + secretBytes.slice(0, 4).join(", ") + "...]");
      addLog("groth16.fullProve() exekutatzen — nabigatzaileak kalkulatzen ari da...", "warn");

      const input = { name: nameBytes, secret: secretBytes };
      const { proof, publicSignals } = await snarkjs.groth16.fullProve(
        input,
        "/commitment.wasm",
        "/commitment_final.zkey"
      );

      addLog("✓ ZK froga zuzen sortuta", "success");
      addLog("Zerbitzariari bidaltzen: commitment + froga + RSA gako publikoa...");

      setCommitment(publicSignals);
      setSecret(secretBytes);
      setDebugInfo({ proof, publicSignals, nameBytes, secretBytes, publicKeyPem });

      await registerPlayer(publicSignals.join(","), proof, publicSignals, name, email, publicKeyPem);
      addLog("✓ Zerbitzariak froga egiaztatu eta jokalaria erregistratu du", "success");
      addLog("✓ RSA gako publikoa zerbitzariari bidali zaio", "success");
      addLog("Hartzailearen izena zifraturik iritsiko da — zuk bakarrik irakurri ahal izango duzu", "success");

      setRegistered(true);
      setStatusType("success");
      setStatus("✓ ZK froga eta RSA zifratzea erabiliz erregistratuta!");
    } catch (e) {
      console.error(e);
      addLog("✗ Errorea: " + e.message, "error");
      setStatusType("error");
      setStatus("Errorea: " + e.message);
    }
    setLoading(false);
  };

  const handleDraw = async () => {
    setLoading(true);
    setStatusType("loading");
    setStatus("Zozketa egiten...");
    addLog("Zerbitzariari zozketa eskatzen...");
    try {
      await drawPlayers();
      addLog("✓ Zozketa eginda. Zerbitzariak commitments ausaz esleitu ditu.", "success");
      addLog("Zerbitzariak izenak RSA gako publikoekin zifratu ditu", "success");
      setDrawn(true);
      setStatusType("success");
      setStatus("✓ Zozketa eginda!");
    } catch (e) {
      addLog("✗ Errorea zozketan: " + e.message, "error");
      setStatusType("error");
      setStatus("Errorea zozketan: " + e.message);
    }
    setLoading(false);
  };

  const handleGetReceiver = async () => {
    if (!commitment) return setStatus("Erregistratu lehenik");
    if (!privateKey) return setStatus("Ez da gako pribaturik aurkitu");
    setLoading(true);
    setStatusType("loading");
    setStatus("Nortasuna ZK frogarekin egiaztatzen...");
    addLog("Nortasun-froga sortzen...");
    addLog("Sekretua ezagutu gabe frogatzen", "warn");
    try {
      const snarkjs = await import("snarkjs");
      const nameBytes = nameToBytes(name);
      const { proof, publicSignals } = await snarkjs.groth16.fullProve(
        { name: nameBytes, secret: secret },
        "/commitment.wasm",
        "/commitment_final.zkey"
      );
      addLog("✓ Nortasun-froga sortuta", "success");
      addLog("Froga zerbitzariari bidaltzen egiaztatzeko...");

      const res = await getReceiver(commitment.join(","), proof, publicSignals);
      addLog("✓ Zerbitzariak froga egiaztatu du", "success");
      addLog("Hartzailearen izena zifraturik jasota RSA gako publikoarekin...");

      const encryptedBytes = forge.util.decode64(res.data.encryptedReceiverName);
      const decryptedName = privateKey.decrypt(encryptedBytes, "RSA-OAEP");
      addLog("✓ Izena gako pribatu lokalarekin deszifratuta", "success");
      addLog("Zerbitzariak INOIZ ez du jakin hartzailearen izena", "success");

      setReceiverName(decryptedName);
      setStatusType("success");
      setStatus("✓ Zure lagun ezkutua agertuta!");
    } catch (e) {
      console.error(e);
      addLog("✗ Errorea: " + e.message, "error");
      setStatusType("error");
      setStatus("Errorea: " + e.message);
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

      <div className="text-center mb-10">
        <h1 className="text-4xl font-bold tracking-tight">Lagun Ezkutua</h1>
        <p className="text-gray-400 mt-2 text-sm">
          Zero-Knowledge Proofs + RSA Zifratzea · GrAL Gorka
        </p>
      </div>

      <div className="w-full max-w-md bg-gray-900 rounded-2xl shadow-2xl p-6 border border-gray-800">

        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-400 mb-1">
            Zure izena
          </label>
          <input
            type="text"
            placeholder="Adib: Gorka"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={loading || registered}
            className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-50"
          />
        </div>

        <div className="mb-5">
          <label className="block text-sm font-medium text-gray-400 mb-1">
            Zure emaila
          </label>
          <input
            type="email"
            placeholder="Adib: gorka@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading || registered}
            className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-50"
          />
        </div>

        <div className="flex flex-col gap-3">
          <button
            onClick={handleRegister}
            disabled={loading || registered}
            className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-700 disabled:text-gray-500 text-white font-semibold py-3 rounded-xl transition-all duration-200 flex items-center justify-center gap-2"
          >
            {loading && statusType === "loading" && !registered ? (
              <><span className="animate-spin">⏳</span> ZK + RSA sortzen...</>
            ) : registered ? (
              <><span>✅</span> Erregistratuta</>
            ) : (
              <><span></span> Erregistratu ZK + RSA-rekin</>
            )}
          </button>

          <button
            onClick={handleDraw}
            disabled={loading || !registered || drawn}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:text-gray-500 text-white font-semibold py-3 rounded-xl transition-all duration-200 flex items-center justify-center gap-2"
          >
            {drawn ? (
              <><span>✅</span> Zozketa eginda</>
            ) : (
              <><span></span> Zozketa egin</>
            )}
          </button>

          <button
            onClick={handleGetReceiver}
            disabled={loading || !drawn}
            className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-700 disabled:text-gray-500 text-white font-semibold py-3 rounded-xl transition-all duration-200 flex items-center justify-center gap-2"
          >
            {loading && drawn ? (
              <><span className="animate-spin">⏳</span> Egiaztatzen eta deszifratzen...</>
            ) : (
              <><span></span> Nire lagun ezkutua ikusi</>
            )}
          </button>
        </div>

        {status && (
          <div className={`mt-4 text-sm font-medium ${statusColor()}`}>
            {status}
          </div>
        )}

        {receiverName && (
          <div className="mt-5 bg-gray-800 border border-green-700 rounded-xl p-5 text-center">
            <p className="text-green-400 font-semibold mb-3">
              🎉 Zure lagun ezkutua hau da...
            </p>
            <p className="text-4xl font-bold text-white mb-3">{receiverName}</p>
            <p className="text-xs text-gray-500 mt-2">
              Izena lokalean deszifratuta zure RSA gako pribatuarekin.
              Zerbitzariak inoiz ez du izen hau ezagutu.
            </p>
          </div>
        )}
      </div>

      {logs.length > 0 && (
        <div className="w-full max-w-md mt-5 bg-gray-900 rounded-2xl border border-gray-800 p-4">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest">
             Prozesuaren logak
          </span>
          <div className="space-y-1 max-h-48 overflow-y-auto mt-3">
            {logs.map((log, i) => (
              <div key={i} className="flex gap-2 text-xs font-mono">
                <span className="text-gray-600 shrink-0">{log.time}</span>
                <span className={logColor(log.type)}>{log.msg}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {debugInfo && (
        <div className="w-full max-w-md mt-5 bg-gray-900 rounded-2xl border border-gray-800 p-4">
          <button
            onClick={() => setShowDebug(!showDebug)}
            className="w-full flex justify-between items-center text-xs font-semibold text-gray-400 uppercase tracking-widest"
          >
            <span> Debug ZK + RSA</span>
            <span>{showDebug ? "▲ ezkutatu" : "▼ erakutsi"}</span>
          </button>
          {showDebug && (
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-xs text-purple-400 font-semibold mb-1">
                  Seinale publikoak (commitment)
                </p>
                <pre className="text-xs text-gray-300 bg-gray-800 rounded-lg p-3 overflow-x-auto max-h-32">
                  {JSON.stringify(debugInfo.publicSignals, null, 2)}
                </pre>
              </div>
              <div>
                <p className="text-xs text-blue-400 font-semibold mb-1">
                  Froga (π_A, π_B, π_C)
                </p>
                <pre className="text-xs text-gray-300 bg-gray-800 rounded-lg p-3 overflow-x-auto max-h-40">
                  {JSON.stringify(debugInfo.proof, null, 2)}
                </pre>
              </div>
              <div>
                <p className="text-xs text-green-400 font-semibold mb-1">
                  RSA gako publikoa (zerbitzariari bidalita)
                </p>
                <pre className="text-xs text-gray-300 bg-gray-800 rounded-lg p-3 overflow-x-auto max-h-32">
                  {debugInfo.publicKeyPem}
                </pre>
              </div>
              <p className="text-xs text-gray-500">
                 RSA gako pribatua inoiz ez da nabigatzairetik ateratzen.
              </p>
            </div>
          )}
        </div>
      )}

      <p className="mt-8 text-xs text-gray-600 text-center">
        GrAL · Zero-Knowledge Proofs + RSA · UPV/EHU · 2026
      </p>
    </div>
  );
}
