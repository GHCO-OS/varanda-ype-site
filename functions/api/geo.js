// GET /api/geo — cidade/UF aproximadas a partir do IP (headers Cloudflare).
//
// Usado pela inferência passiva do Varanda Signals: quando o visitante
// ainda não digitou CEP, o site pré-preenche cidade/UF e personaliza o
// checker — sem pop-up e sem pedir permissão de localização.
//
// O que volta: { cidade, uf, pais, lat, lng, source: 'cloudflare' } com
// lat/lng arredondadas para 2 casas (~1 km), ou { source: 'none' } quando
// os headers não existem (dev local, outro CDN).
// O que NUNCA acontece aqui: log de IP, armazenamento, PII. A resposta é
// a cidade do próprio visitante, para o próprio visitante.
import { roundCoord } from '../../shared/geo.js';

const headers = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
};

/** Extrai cidade/UF dos headers Cloudflare; puro e testável. */
export function parseGeoHeaders(headersLike) {
  const get = (name) => {
    const value = headersLike?.get?.(name);
    return typeof value === 'string' ? value.trim() : null;
  };
  const cidade = get('cf-ipcity');
  const uf = get('cf-ipregioncode') || get('cf-ipregion');
  const pais = get('cf-ipcountry');
  if (!cidade || !uf) return { source: 'none' };
  return {
    cidade: decodeURIComponent(cidade.replace(/\+/g, ' ')),
    uf: uf.toUpperCase().slice(0, 2),
    pais: pais ? pais.toUpperCase() : null,
    lat: roundCoord(get('cf-iplatitude'), -90, 90),
    lng: roundCoord(get('cf-iplongitude'), -180, 180),
    source: 'cloudflare',
  };
}

export async function onRequest({ request }) {
  if (request.method !== 'GET') {
    return Response.json({ error: 'method_not_allowed' }, { status: 405, headers });
  }
  return Response.json(parseGeoHeaders(request.headers), { headers });
}
