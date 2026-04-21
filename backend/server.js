import express from "express";
import cors from "cors";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import * as snarkjs from "snarkjs";
import nodemailer from "nodemailer";
import dotenv from "dotenv";
import { createRequire } from "module";

dotenv.config();

const require = createRequire(import.meta.url);
const forge = require("node-forge");

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));

const verificationKey = JSON.parse(
  readFileSync(join(__dirname, "verification_key.json"), "utf8")
);

let players = [];
let pairs = [];

const transporter1 = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER_1,
    pass: process.env.EMAIL_PASS_1,
  },
});

const transporter2 = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER_2,
    pass: process.env.EMAIL_PASS_2,
  },
});

async function sendEmail(to, subject, html) {
  try {
    await transporter1.sendMail({ from: process.env.EMAIL_USER_1, to, subject, html });
    console.log("Email enviado con cuenta 1 a:", to);
  } catch (err) {
    try {
      await transporter2.sendMail({ from: process.env.EMAIL_USER_2, to, subject, html });
      console.log("Email enviado con cuenta 2 a:", to);
    } catch (err2) {
      console.error("Error en ambas cuentas:", err2.message);
    }
  }
}

app.post("/register", async (req, res) => {
  try {
    const { commitment, proof, publicSignals, name, email, publicKeyPem } = req.body;

    if (!commitment || !proof || !publicSignals || !name || !email || !publicKeyPem) {
      return res.status(400).json({ error: "Faltan datos" });
    }

    const valid = await snarkjs.groth16.verify(verificationKey, publicSignals, proof);
    if (!valid) {
      return res.status(400).json({ error: "Prueba ZK inválida" });
    }

    players.push({ commitment, name, email, publicKeyPem });
    console.log("Jugador registrado:", name);
    res.json({ status: "ok" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.post("/draw", async (req, res) => {
  if (players.length < 2) {
    return res.status(400).json({ error: "Faltan jugadores" });
  }

  const shuffled = [...players].sort(() => Math.random() - 0.5);
  pairs = shuffled.map((p, i) => ({
    giver: p,
    receiver: shuffled[(i + 1) % shuffled.length],
  }));

  console.log("Sorteo realizado");

  // Enviar email con nombre cifrado
  for (const pair of pairs) {
    try {
      const publicKey = forge.pki.publicKeyFromPem(pair.giver.publicKeyPem);
      const encryptedBytes = publicKey.encrypt(pair.receiver.name, "RSA-OAEP");
      const encryptedB64 = forge.util.encode64(encryptedBytes);

      await sendEmail(
        pair.giver.email,
        "🎁 Tu amigo invisible",
        `
        <div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:2rem;background:#1a1a2e;color:white;border-radius:12px;">
          <h1 style="color:#a855f7;">🎁 Amigo Invisible</h1>
          <p>Hola <strong>${pair.giver.name}</strong>,</p>
          <p>El sorteo ha sido realizado. Tu amigo invisible está cifrado en este mensaje.</p>
          <p style="color:#888;font-size:0.8rem;">
            Este nombre ha sido cifrado con tu clave pública RSA.<br>
            Solo tu navegador puede descifrarlo con tu clave privada.<br>
            Nombre cifrado (Base64): <code style="font-size:0.7rem;word-break:break-all;">${encryptedB64.slice(0, 60)}...</code>
          </p>
          <p style="color:#4ade80;">Abre la app para ver tu amigo invisible descifrado.</p>
        </div>
        `
      );
    } catch (e) {
      console.error("Error cifrando para", pair.giver.name, e.message);
    }
  }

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
      return res.status(400).json({ error: "Prueba ZK inválida" });
    }

    const pair = pairs.find(p => p.giver.commitment === commitment);
    if (!pair) {
      return res.status(404).json({ error: "No encontrado" });
    }

    // Cifrar el nombre del receptor con la clave pública del emisor
    const publicKey = forge.pki.publicKeyFromPem(pair.giver.publicKeyPem);
    const encryptedBytes = publicKey.encrypt(pair.receiver.name, "RSA-OAEP");
    const encryptedB64 = forge.util.encode64(encryptedBytes);

    console.log("Receiver revelado cifrado para:", pair.giver.name);
    res.json({ encryptedReceiverName: encryptedB64 });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.listen(3001, () => console.log("✅ Backend en http://localhost:3001"));