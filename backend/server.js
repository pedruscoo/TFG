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
    await transporter1.sendMail({
      from: process.env.EMAIL_USER_1, to, subject, html
    });
    console.log("Emaila bidalita (1. kontua):", to);
  } catch (err) {
    try {
      await transporter2.sendMail({
        from: process.env.EMAIL_USER_2, to, subject, html
      });
      console.log("Emaila bidalita (2. kontua):", to);
    } catch (err2) {
      console.error("Errorea bi kontuetan:", err2.message);
    }
  }
}

app.post("/register", async (req, res) => {
  try {
    const { commitment, proof, publicSignals, name, email, publicKeyPem } = req.body;

    if (!commitment || !proof || !publicSignals || !name || !email || !publicKeyPem) {
      return res.status(400).json({ error: "Datu batzuk falta dira" });
    }

    const valid = await snarkjs.groth16.verify(verificationKey, publicSignals, proof);
    if (!valid) {
      return res.status(400).json({ error: "ZK froga baliogabea" });
    }

    players.push({ commitment, name, email, publicKeyPem });
    console.log("Jokalaria erregistratuta:", name);
    res.json({ status: "ok" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.post("/draw", async (req, res) => {
  if (players.length < 2) {
    return res.status(400).json({ error: "Ez dago jokalari nahikorik" });
  }

  const shuffled = [...players].sort(() => Math.random() - 0.5);
  pairs = shuffled.map((p, i) => ({
    giver: p,
    receiver: shuffled[(i + 1) % shuffled.length],
  }));

  console.log("Zozketa eginda");

  for (const pair of pairs) {
    try {
      const publicKey = forge.pki.publicKeyFromPem(pair.giver.publicKeyPem);
      const encryptedBytes = publicKey.encrypt(pair.receiver.name, "RSA-OAEP");
      const encryptedB64 = forge.util.encode64(encryptedBytes);

      await sendEmail(
        pair.giver.email,
        "🎁 Zure lagun ezkutua",
        `
        <div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:2rem;background:#1a1a2e;color:white;border-radius:12px;">
          <h1 style="color:#a855f7;">🎁 Lagun Ezkutua</h1>
          <p>Kaixo <strong>${pair.giver.name}</strong>,</p>
          <p>Zozketa egin da. Zure lagun ezkutuaren izena mezu honetan zifraturik dago.</p>
          <p style="color:#888;font-size:0.8rem;">
            Izen hau zure RSA gako publikoarekin zifratu da.<br>
            Zure nabigatzaileak bakarrik deszifratu dezake zure gako pribatuarekin.<br>
            Izen zifratura (Base64):
            <code style="font-size:0.7rem;word-break:break-all;">
              ${encryptedB64.slice(0, 60)}...
            </code>
          </p>
          <p style="color:#4ade80;">
            Ireki aplikazioa zure lagun ezkutua ikusteko.
          </p>
          <hr style="border-color:#333;margin:1.5rem 0;">
          <p style="color:#555;font-size:0.75rem;text-align:center;">
            GrAL · Zero-Knowledge Proofs + RSA · UPV/EHU · 2026
          </p>
        </div>
        `
      );
    } catch (e) {
      console.error("Errorea zifratzean:", pair.giver.name, e.message);
    }
  }

  res.json({ status: "draw_done" });
});

app.post("/getReceiver", async (req, res) => {
  try {
    const { commitment, proof, publicSignals } = req.body;

    if (!commitment || !proof || !publicSignals) {
      return res.status(400).json({ error: "Datu batzuk falta dira" });
    }

    const valid = await snarkjs.groth16.verify(verificationKey, publicSignals, proof);
    if (!valid) {
      return res.status(400).json({ error: "ZK froga baliogabea" });
    }

    const pair = pairs.find(p => p.giver.commitment === commitment);
    if (!pair) {
      return res.status(404).json({ error: "Ez da aurkitu" });
    }

    const publicKey = forge.pki.publicKeyFromPem(pair.giver.publicKeyPem);
    const encryptedBytes = publicKey.encrypt(pair.receiver.name, "RSA-OAEP");
    const encryptedB64 = forge.util.encode64(encryptedBytes);

    console.log("Hartzailea zifraturik agertuta:", pair.giver.name);
    res.json({ encryptedReceiverName: encryptedB64 });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.listen(3001, () => console.log("✅ Backend martxan: http://localhost:3001"));
