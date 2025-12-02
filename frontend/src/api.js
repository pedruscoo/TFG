import axios from "axios";

const API = "http://localhost:3001";

export const registerPlayer = (name) =>
  axios.post(`${API}/register`, { name });

export const drawPlayers = () =>
  axios.post(`${API}/draw`);

export const getReceiver = (name) =>
  axios.post(`${API}/getReceiver`, { name });

