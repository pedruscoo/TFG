# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Lagun Ezkutua** — a privacy-preserving Secret Santa app that is a Final Degree Project (GrAL) for UPV/EHU, 2026. The UI and log messages are in Basque (Euskera). It combines ZK-SNARKs (Groth16 via snarkjs + Circom) with RSA-2048 encryption so the server never learns who is assigned to whom.

## Development Commands

### Frontend (React + Vite, port 5173)
```bash
cd frontend
npm install
npm run dev       # dev server with HMR
npm run build     # production build
npm run lint      # ESLint
```

### Backend (Express, port 3001)
```bash
cd backend
npm install
node server.js
```

The backend needs a `.env` file with Gmail credentials for nodemailer:
```
EMAIL_USER_1=...
EMAIL_PASS_1=...   # Gmail app password
EMAIL_USER_2=...   # fallback account
EMAIL_PASS_2=...
```

### ZK Circuit (Circom)
The compiled artifacts (`commitment.wasm`, `commitment_final.zkey`) are served from `frontend/public/`. The `.zkey` file is large (~32 MB) and gitignored. The `verification_key.json` lives in both `backend/` and `frontend/public/`.

To recompile from scratch (requires `circom` CLI and `snarkjs` installed globally):
```bash
cd zk
circom commitment.circom --r1cs --wasm --sym
snarkjs groth16 setup commitment.r1cs pot12_final.ptau commitment_0000.zkey
snarkjs zkey contribute commitment_0000.zkey commitment_final.zkey
snarkjs zkey export verificationkey commitment_final.zkey verification_key.json
# Copy artifacts to frontend/public/
```

## Architecture

Three-phase flow, all state held in-memory on the backend (no database):

**1. Register** (`POST /register`)
- Browser generates RSA-2048 keypair (private key stays in memory, never sent)
- Browser generates a random 32-byte secret and computes a ZK commitment: `SHA256(name_bytes || secret_bytes)` using `commitment.wasm` + `commitment_final.zkey`
- Sends to backend: ZK proof, public signals (commitment), name, email, RSA public key PEM
- Backend verifies Groth16 proof with `verification_key.json`, then pushes to `players[]`

**2. Draw** (`POST /draw`)
- Backend shuffles `players[]` and builds `pairs[]` (circular: player i gifts to player i+1)
- For each pair, RSA-encrypts the receiver's name with the giver's stored public key
- Sends each giver an email containing the encrypted receiver name (Base64)

**3. Reveal** (`POST /getReceiver`)
- Browser re-generates a ZK proof of identity (same name + secret → same commitment)
- Backend verifies proof, matches commitment to a pair, RSA-encrypts receiver name, returns ciphertext
- Browser decrypts locally with the in-memory private key — server never sees plaintext

## Key Files

| Path | Purpose |
|------|---------|
| `backend/server.js` | Express server: all three API endpoints |
| `backend/verification_key.json` | Groth16 verifying key used server-side |
| `frontend/src/components/Formulario.jsx` | Entire UI — all three phases in one component |
| `frontend/src/api.js` | Axios wrappers for the three endpoints |
| `frontend/public/commitment.wasm` | Compiled Circom circuit |
| `frontend/public/commitment_final.zkey` | Groth16 proving key (gitignored, must be present locally) |
| `zk/commitment.circom` | Circom circuit: SHA256(name[32] \|\| secret[32]) |

## Important Constraints

- **`commitment_final.zkey` is gitignored** (too large). It must exist in `frontend/public/` for proof generation to work. Without it, `snarkjs.groth16.fullProve()` will fail.
- **State is volatile**: `players[]` and `pairs[]` live only in the running backend process. Restarting the server resets everything.
- **The name field is capped at 32 bytes** (UTF-8). `nameToBytes()` in `Formulario.jsx` silently truncates longer names.
- **Email uses two Gmail accounts** with app passwords as a failover — if `transporter1` fails, `transporter2` is tried.