import express from "express";
import cors from "cors";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import * as snarkjs from "snarkjs";
import nodemailer from "nodemailer";

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json());

const verificationKey = JSON.parse(
  readFileSync(join(__dirname, "verification_key.json"), "utf8")
);

// Configura aquí tu cuenta de Gmail
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "enriqueandoni954@gmail.com",
    pass: "ykmzfqsvaraoutlg",
  },
});

let players = []; // { commitment, name, email }
let pairs = [];

app.post("/register", async (req, res) => {
  try {
    const { commitment, proof, publicSignals, name, email } = req.body;

    if (!commitment || !proof || !publicSignals || !name || !email) {
      return res.status(400).json({ error: "Faltan datos" });
    }

    const valid = await snarkjs.groth16.verify(verificationKey, publicSignals, proof);
    if (!valid) {
      console.log("Prueba ZK inválida - registro rechazado");
      return res.status(400).json({ error: "Prueba ZK inválida" });
    }

    players.push({ commitment, name, email });
    console.log(`Jugador registrado: ${name} (${email}) con prueba ZK válida.`);
    res.json({ status: "ok" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.post("/draw", (req, res) => {
  if (players.length < 2) return res.status(400).json({ error: "Faltan jugadores" });

  const shuffled = [...players].sort(() => Math.random() - 0.5);
  pairs = shuffled.map((p, i) => ({
    giver: p.commitment,
    giverName: p.name,
    giverEmail: p.email,
    receiver: shuffled[(i + 1) % shuffled.length].commitment,
    receiverName: shuffled[(i + 1) % shuffled.length].name,
  }));

  console.log("Sorteo realizado:", pairs.map(p => `${p.giverName} → ${p.receiverName}`));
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

    // Enviar email
    try {
      await transporter.sendMail({
        from: '"Amigo Invisible ZK" <enriqueandoni954@gmail.com>',
        to: pair.giverEmail,
        subject: "🎁 ¡Tu amigo invisible ha sido asignado!",
        html: `
          <div style="font-family: sans-serif; max-width: 500px; margin: 0 auto; padding: 2rem; background: #1a1a2e; color: white; border-radius: 12px;">
            <h1 style="color: #a855f7;">🎁 Amigo Invisible</h1>
            <p>Hola <strong>${pair.giverName}</strong>,</p>
            <p>El sorteo ha sido realizado. Tu amigo invisible es:</p>
            <div style="background: #2d2d44; padding: 1rem; border-radius: 8px; margin: 1rem 0; text-align: center;">
              <h2 style="color: #4ade80; font-size: 2rem; margin: 0;">${pair.receiverName}</h2>
            </div>
            <p style="color: #888; font-size: 0.8rem;">
              Este resultado fue verificado con Zero-Knowledge Proofs.<br>
              El servidor confirmó tu identidad sin conocer tu nombre.
            </p>
          </div>
        `,
      });
      console.log(`Email enviado a ${pair.giverEmail}`);
    } catch (emailError) {
      console.error("Error enviando email:", emailError.message);
      // No bloqueamos la respuesta si el email falla
    }

    console.log(`Receiver revelado: ${pair.giverName} → ${pair.receiverName}`);
    res.json({ receiverCommitment: pair.receiver, receiverName: pair.receiverName });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.listen(3001, () => console.log("✅ Backend en http://localhost:3001"));