// DeliveryAreaChecker — "onde você está?" sem pop-up e sem incomodar.
//
// O visitante digita o CEP (ViaCEP) ou usa a localização do navegador
// (Nominatim). O resultado personaliza o site: chip no header com o bairro
// e WhatsApp com "Sou do bairro X". O CEP completo nunca é guardado:
// só bairro, cidade, UF e os 5 primeiros dígitos (veja shared/geo.js).
//
// Comportamento:
// - Com bairro salvo: mostra o resultado + "Trocar" (não mostra o form).
// - Sem bairro: mostra o form. Se o visitante ficar 20 s ou rolar 50% da
//   página sem ter geo, o bloco ganha destaque sutil (não é modal, não
//   bloqueia nada) — só nas páginas de delivery/menu, onde o bairro muda
//   a decisão de pedir.
// - A inferência passiva (/api/geo, cidade/UF do IP) pré-preenche cidade
//   e UF no texto do form, mas nunca inventa bairro.

import React, { useEffect, useRef, useState } from "react";
import {
  clearGeo,
  getGeo,
  lookupCep,
  lookupGeolocation,
  saveGeo,
} from "../../shared/geo.js";
import { trackCheckDeliveryArea } from "../../shared/signals.js";

function formatCepInput(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

function useGeoState() {
  const [geo, setGeo] = useState(() => getGeo());
  useEffect(() => {
    const onGeo = (event) => setGeo(event?.detail ?? getGeo());
    window.addEventListener("vy:geo", onGeo);
    return () => window.removeEventListener("vy:geo", onGeo);
  }, []);
  return [geo, setGeo];
}

export function GeoChip() {
  const [geo] = useGeoState();
  if (!geo?.bairro) return null;
  return (
    <a className="geo-chip" href="#delivery-area" aria-label={`Entrega em ${geo.bairro}, ${geo.cidade}. Trocar bairro.`}>
      <span aria-hidden="true">📍</span> {geo.bairro} ▾
    </a>
  );
}

export function DeliveryAreaChecker({ variant = "home" }) {
  const [geo, setGeo] = useGeoState();
  const [cep, setCep] = useState("");
  const [status, setStatus] = useState("idle"); // idle | loading | error
  const [error, setError] = useState("");
  const [highlighted, setHighlighted] = useState(false);
  const [editing, setEditing] = useState(false);
  const inputRef = useRef(null);

  // Destaque sutil depois de 20 s ou 50% de rolagem, só sem geo e só onde
  // o bairro decide o pedido (delivery/menu). Nunca é modal.
  useEffect(() => {
    if (geo?.bairro || (variant !== "delivery" && variant !== "menu")) return undefined;
    let done = false;
    const highlight = () => {
      if (!done) {
        done = true;
        setHighlighted(true);
      }
    };
    const timer = window.setTimeout(highlight, 20000);
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - doc.clientHeight;
      if (total > 0 && window.scrollY / total >= 0.5) highlight();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, [geo, variant]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const save = (found) => {
    const saved = saveGeo(found);
    if (!saved) {
      setError("Não consegui identificar seu bairro. Digite o CEP.");
      setStatus("error");
      return null;
    }
    setGeo(saved);
    setEditing(false);
    setStatus("idle");
    setError("");
    trackCheckDeliveryArea(saved);
    return saved;
  };

  const onCep = async (event) => {
    event?.preventDefault?.();
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8) {
      setError("Digite um CEP válido com 8 números.");
      setStatus("error");
      return;
    }
    setStatus("loading");
    setError("");
    try {
      save(await lookupCep(digits));
    } catch {
      setError("CEP não encontrado. Confira e tente de novo.");
      setStatus("error");
    } finally {
      setStatus("idle");
    }
  };

  const onGeo = async () => {
    setStatus("loading");
    setError("");
    try {
      save(await lookupGeolocation());
    } catch (err) {
      setError(
        err?.message === "geolocalizacao_indisponivel"
          ? "Seu navegador não suporta localização. Digite o CEP."
          : "Não consegui identificar seu bairro. Digite o CEP.",
      );
      setStatus("error");
    } finally {
      setStatus("idle");
    }
  };

  const loading = status === "loading";

  if (geo?.bairro && !editing) {
    return (
      <section
        className="delivery-area delivery-area--saved"
        id="delivery-area"
        aria-label="Área de entrega"
      >
        <p>
          <strong>Entregando em {geo.bairro} — {geo.cidade}/{geo.uf}</strong>
        </p>
        <button type="button" className="delivery-area-change" onClick={() => setEditing(true)}>
          Trocar bairro
        </button>
      </section>
    );
  }

  return (
    <section
      className={`delivery-area${highlighted ? " delivery-area--highlight" : ""}`}
      id="delivery-area"
      aria-label="Verifique a entrega no seu bairro"
    >
      <form onSubmit={onCep}>
        <label htmlFor="cep-input">Digite seu CEP para ver entrega e tempo</label>
        <div className="delivery-area-row">
          <input
            id="cep-input"
            ref={inputRef}
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="00000-000"
            maxLength={9}
            value={cep}
            onChange={(event) => setCep(formatCepInput(event.target.value))}
            disabled={loading}
          />
          <button type="submit" disabled={loading}>
            {loading ? "Buscando…" : "Ver entrega"}
          </button>
          <button type="button" onClick={onGeo} disabled={loading}>
            Usar minha localização
          </button>
        </div>
        {error && (
          <p className="delivery-area-error" role="alert">
            {error}
          </p>
        )}
        <p className="delivery-area-note">
          Usamos seu CEP só para mostrar entrega{geo?.cidade ? ` em ${geo.cidade}/${geo.uf}` : ""} — guardamos só o bairro e os 5 primeiros dígitos, nunca o CEP completo.
        </p>
      </form>
    </section>
  );
}
