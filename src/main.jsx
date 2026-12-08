import React from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";
import { initMetaPixel } from "../shared/meta-pixel.js";
import { initClarity } from "../shared/clarity.js";

// Microsoft Clarity (heatmaps/gravações): só após consentimento de
// analytics; sem VITE_CLARITY_PROJECT_ID configurado, não faz nada.
initClarity();

// Meta Pixel (Garcia & Co 2026): inicializa somente após consentimento de
// publicidade; sem consentimento, aguarda o banner (vy:consent). Roda aqui,
// no entry do React, para cobrir todas as rotas do App; as páginas
// /delivery/ e /pedir/ (HTML estático, sem main.jsx) inicializam o pixel
// nos seus próprios clients (src/delivery/client.js, src/marketing/client.js).
initMetaPixel();

const root = document.getElementById("root");
const app = (
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if (root.hasChildNodes()) {
  hydrateRoot(root, app);
} else {
  createRoot(root).render(app);
}
