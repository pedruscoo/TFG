import express from "express";
import cors from "cors";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import * as snarkjs from "snarkjs";
import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json());

const verificationKey = JSON.parse(
  readFileSync(join(__dirname, "verification_key.json"), "utf8")
);


let players = []; // { commitment, name, email }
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

//  Función envío con fallback
async function sendEmail(to, subject, text) {
  try {
    console.log("Intentando enviar con cuenta 1...");
    await transporter1.sendMail({
      from: process.env.EMAIL_USER_1,
      to,
      subject,
      text,
    });
    console.log("Email enviado con cuenta 1");
  } catch (err) {
    console.log("Fallo cuenta 1, usando cuenta 2...");
    try {
      await transporter2.sendMail({
        from: process.env.EMAIL_USER_2,
        to,
        subject,
        text,
      });
      console.log("Email enviado con cuenta 2");
    } catch (err2) {
      console.error("Error en ambas cuentas:", err2);
    }
  }
}

app.post("/register", async (req, res) => {
  try {
    const { commitment, proof, publicSignals, name, email } = req.body;

    if (!commitment || !proof || !publicSignals || !name || !email) {
      return res.status(400).json({ error: "Faltan datos" });
    }

    const valid = await snarkjs.groth16.verify(
      verificationKey,
      publicSignals,
      proof
    );

    if (!valid) {
      return res.status(400).json({ error: "Prueba ZK inválida" });
    }

    players.push({ commitment, name, email });

    console.log("Jugador registrado:", name);
    res.json({ status: "ok" });

  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// SORTEO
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

  //  Enviar emails
  for (const pair of pairs) {
    await sendEmail(
      pair.giver.email,
      "🎁 Tu amigo invisible",
      `Hola ${pair.giver.name}, te ha tocado regalar a: ${pair.receiver.name}`
    );
  }

  res.json({ status: "draw_done" });
});

//  CONSULTAR RESULTADO (ZK)
app.post("/getReceiver", async (req, res) => {
  try {
    const { commitment, proof, publicSignals } = req.body;

    if (!commitment || !proof || !publicSignals) {
      return res.status(400).json({ error: "Faltan datos" });
    }

    const valid = await snarkjs.groth16.verify(
      verificationKey,
      publicSignals,
      proof
    );

    if (!valid) {
      return res.status(400).json({ error: "Prueba ZK inválida" });
    }

    const pair = pairs.find(p => p.giver.commitment === commitment);

    if (!pair) {
      return res.status(404).json({ error: "No encontrado" });
    }

    res.json({
      receiverName: pair.receiver.name,
      receiverEmail: pair.receiver.email,
    });

  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.listen(3001, () => console.log("✅ Backend en http://localhost:3001"));