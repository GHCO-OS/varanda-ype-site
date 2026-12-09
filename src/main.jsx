import React from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";
import { initMetaPixel } from "../shared/meta-pixel.js";
import { initClarity } from "../shared/clarity.js";

// Meta Pixel (Garcia & Co 2026): inicializa no carregamento da página
// (auto-on, decisão do dono do site em 09/12/2026), salvo opt-out do
// visitante (vy_tracking_optout). Roda aqui, no entry do React, para
// cobrir todas as rotas do App; as páginas /delivery/ e /pedir/ (HTML
// estático, sem main.jsx) inicializam o pixel nos seus próprios clients
// (src/delivery/client.js, src/marketing/client.js).
initMetaPixel();

// Microsoft Clarity: mesmo modelo auto-on, salvo opt-out.
initClarity();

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
