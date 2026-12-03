// O MAPA ABERTO (OpenStreetMap), só na tela de criar academia: as academias
// que o mapa já conhece perto do alfinete (Overpass), o endereço do ponto e a
// busca de endereço (Nominatim). Uso leve e com crédito visível, como pedem as
// regras dos dois serviços: uma consulta por gesto, nunca em segundo plano.
// Vai só o ponto do alfinete, arredondado (uns 10 m), sem nada que identifique
// a pessoa. Sem rede, tudo volta vazio e a tela segue sem as sugestões.

import { academiasDoMapa, enderecoDoMapa, lugaresDaBusca, type LugarDoMapa } from '../dominio/academias';

const OVERPASS = 'https://overpass-api.de/api/interpreter';
const NOMINATIM = 'https://nominatim.openstreetmap.org/';

async function pega(url: string, init?: RequestInit): Promise<unknown> {
  if (typeof fetch !== 'function') return null;
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = setTimeout(() => ctl && ctl.abort(), 8000);
  try {
    const r = await fetch(url, Object.assign({ signal: ctl ? ctl.signal : undefined }, init || {}));
    return r.ok ? await r.json() : null;
  } catch (e) {
    return null;
  } finally { clearTimeout(t); }
}
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;

/** As academias com nome que o mapa conhece a até 150 m do ponto. */
export async function academiasNoMapa(lat: number, lng: number): Promise<LugarDoMapa[]> {
  const q = '[out:json][timeout:8];nwr["leisure"="fitness_centre"](around:150,' + r4(lat) + ',' + r4(lng) + ');out center 10;';
  const resp = await pega(OVERPASS, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  return academiasDoMapa(resp, { lat, lng });
}

/** Rua e número, bairro e cidade do ponto. */
export async function enderecoDoPonto(lat: number, lng: number) {
  const resp = await pega(NOMINATIM + 'reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=pt-BR&lat=' + r4(lat) + '&lon=' + r4(lng));
  return enderecoDoMapa(resp);
}

/** Busca de endereço, puxando para perto do ponto quando há um. */
export async function procuraEndereco(texto: string, perto?: { lat: number; lng: number } | null) {
  const q = String(texto || '').trim();
  if (q.length < 3) return [];
  const caixa = perto ? '&viewbox=' + [perto.lng - 0.3, perto.lat + 0.3, perto.lng + 0.3, perto.lat - 0.3].map(r4).join(',') : '';
  const resp = await pega(NOMINATIM + 'search?format=jsonv2&limit=5&countrycodes=br&accept-language=pt-BR' + caixa + '&q=' + encodeURIComponent(q));
  return lugaresDaBusca(resp);
}
