import axios from "axios";
const API = "http://localhost:3001";
export const registerPlayer = (commitment, proof, publicSignals, name, email) =>
  axios.post(`${API}/register`, { commitment, proof, publicSignals, name, email });
export const drawPlayers = () =>
  axios.post(`${API}/draw`);
export const getReceiver = (commitment, proof, publicSignals) =>
  axios.post(`${API}/getReceiver`, { commitment, proof, publicSignals });

