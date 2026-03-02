import express from "express";
import cors from "cors";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import * as snarkjs from "snarkjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json());

const verificationKey = JSON.parse(
  readFileSync(join(__dirname, "verification_key.json"), "utf8")
);

let players = []; // { nameHash, originalName } - solo el cliente sabe su nombre
let pairs = [];

app.post("/register", async (req, res) => {
  try {
    const { commitment, proof, publicSignals } = req.body;
    console.log("Datos recibidos:", { commitment: !!commitment, proof: !!proof, publicSignals: !!publicSignals });
    if (!commitment || !proof || !publicSignals) {
      return res.status(400).json({ error: "Faltan datos" });
    }
    const valid = await snarkjs.groth16.verify(verificationKey, publicSignals, proof);
    if (!valid) {
      console.log("Prueba ZK inválida - registro rechazado");
      return res.status(400).json({ error: "Prueba ZK inválida" });
    }
    players.push({ commitment });
    console.log("Jugador registrado con prueba ZK válida.");
    res.json({ status: "ok" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.post("/draw", (req, res) => {
  if (players.length < 2) return res.status(400).json({ error: "Faltan jugadores" });

  // Mezclamos los jugadores aleatoriamente
  const shuffled = [...players].sort(() => Math.random() - 0.5);

  // Creamos los emparejamientos (en círculo)
  pairs = shuffled.map((p, i) => ({
    giver: p.commitment,
    receiver: shuffled[(i + 1) % shuffled.length].commitment
  }));

  console.log("Sorteo realizado:", pairs);
  res.json({ status: "draw_done" });
});

app.post("/getReceiver", async (req, res) => {
  try {
    const { commitment, proof, publicSignals } = req.body;
    if (!commitment || !proof || !publicSignals) {
      return res.status(400).json({ error: "Faltan datos" });
    }
    const valid = await snarkjs.groth16.verify(verificationKey, publicSignals, proof);
    if (!valid) {
      console.log("Prueba ZK inválida - consulta rechazada");
      return res.status(400).json({ error: "Prueba ZK inválida" });
    }
    const pair = pairs.find(p => p.giver === commitment);
    if (!pair) return res.status(404).json({ error: "No encontrado o sorteo no hecho" });
    console.log("Receiver revelado con prueba ZK válida");
    res.json({ receiverCommitment: pair.receiver });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.listen(3001, () => console.log("✅ Backend en http://localhost:3001"));
