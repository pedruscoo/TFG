import { useState } from "react";
import { registerPlayer, drawPlayers, getReceiver } from "../api.js";

export default function Formulario() {
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const [receiver, setReceiver] = useState("");

  const handleRegister = async () => {
    await registerPlayer(name);
    setStatus("Registrado correctamente");
  };

  const handleDraw = async () => {
    await drawPlayers();
    setStatus("Sorteo realizado");
  };

  const handleGetReceiver = async () => {
    const res = await getReceiver(name);
    setReceiver(res.data.receiverHash);
  };

  return (
    <div style={{ padding: "2rem" }}>
      <h1>🎁 Amigo Invisible ZK</h1>

      <input
        type="text"
        placeholder="Tu nombre"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />

      <div>
        <button onClick={handleRegister}>Registrarse</button>
        <button onClick={handleDraw}>Hacer sorteo</button>
      </div>

      <button onClick={handleGetReceiver}>Ver tu amigo</button>

      {status && <p>{status}</p>}
      {receiver && <p>Te ha tocado el hash: {receiver}</p>}
    </div>
  );
}
