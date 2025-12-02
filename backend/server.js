import express from "express";
import cors from "cors";
import { hashName } from "./utils.js";

const app = express();
app.use(cors());
app.use(express.json());

let players = []; // { nameHash, originalName } - solo el cliente sabe su nombre
let pairs = [];

app.post("/register", (req, res) => {
  const { name } = req.body;
  const nameHash = hashName(name);
  players.push({ nameHash });
  console.log(`Jugador registrado: ${nameHash}`);
  res.json({ status: "ok", nameHash });
});

app.post("/draw", (req, res) => {
  if (players.length < 2) return res.status(400).json({ error: "Faltan jugadores" });

  // Mezclamos los jugadores aleatoriamente
  const shuffled = [...players].sort(() => Math.random() - 0.5);

  // Creamos los emparejamientos (en círculo)
  pairs = shuffled.map((p, i) => ({
    giver: p.nameHash,
    receiver: shuffled[(i + 1) % shuffled.length].nameHash
  }));

  console.log("Sorteo realizado:", pairs);
  res.json({ status: "draw_done" });
});

app.post("/getReceiver", (req, res) => {
  const { name } = req.body;
  const nameHash = hashName(name);
  const pair = pairs.find(p => p.giver === nameHash);
  if (!pair) return res.status(404).json({ error: "No encontrado o sorteo no hecho" });
  res.json({ receiverHash: pair.receiver });
});

app.listen(3001, () => console.log("✅ Backend en http://localhost:3001"));
