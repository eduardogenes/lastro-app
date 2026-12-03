// O MAPA da academia (Fase E; protótipo G8AiesYv58NPRhijxQza68, revisão
// "o mapa pensado na hora em que é usado", 02/12/2026): os ladrilhos do
// OpenStreetMap numa grade, o alfinete parado no centro e, em azul, onde a
// pessoa está, com o círculo da precisão do GPS. Sem biblioteca: são só
// imagens posicionadas. O ponto que sai daqui é o da ACADEMIA; onde a pessoa
// está não é gravado.
//
// Dois usos: a PRÉVIA na tela de criar (`estatico`: não arrasta, um toque abre
// o ajuste; mapa arrastável no meio de uma página que rola briga com o dedo) e
// o AJUSTE em tela cheia (`cheio`, com aproximar, afastar e "onde estou").
//
// Uso de ladrilhos: o servidor público do OSM aceita uso leve com crédito
// visível (https://operations.osmfoundation.org/policies/tiles/). Nada é
// baixado fora destas telas.

import { useEffect, useRef, useState } from 'preact/hooks';
import { ic } from './icones.jsx';

const T = 256;
const ZMIN = 14, ZMAX = 19;
const mundo = z => T * Math.pow(2, z);
function paraPixel(lat, lng, z) {
  const s = Math.sin(lat * Math.PI / 180);
  return { x: (lng + 180) / 360 * mundo(z), y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * mundo(z) };
}
function paraPonto(x, y, z) {
  const n = Math.PI - 2 * Math.PI * y / mundo(z);
  return { lat: 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))), lng: x / mundo(z) * 360 - 180 };
}
/** Metros por pixel naquela latitude e zoom (para o círculo da precisão). */
const mPorPx = (lat, z) => 156543.03 * Math.cos(lat * Math.PI / 180) / Math.pow(2, z);
const r4 = x => Math.round(x * 1e4) / 1e4;

/**
 * `lat`, `lng`: o alfinete. `aoMover(lat, lng)`: ao soltar o arrasto ou mudar o
 * zoom. `voce`: {lat, lng, precisao} da pessoa (opcional). `estatico` +
 * `aoTocar`: a prévia. `cheio`: ocupa a caixa inteira, com os controles;
 * `aoOndeEstou` volta o alfinete para a pessoa.
 */
export function MapaDaAcademia({ lat, lng, aoMover, alto = 200, rotulo = 'Mapa com o alfinete no ponto da academia. Arraste para ajustar.',
                                 voce, estatico, aoTocar, cheio, aoOndeEstou }) {
  const caixa = useRef(null);
  const [z, setZ] = useState(17);
  const [centro, setCentro] = useState(() => paraPixel(lat, lng, 17));
  const [tam, setTam] = useState({ w: 320, h: alto });
  const arrasto = useRef(null);
  useEffect(() => { setCentro(paraPixel(lat, lng, z)); }, [lat, lng]);
  useEffect(() => {
    const el = caixa.current; if (!el) return;
    const mede = () => setTam({ w: el.clientWidth || 320, h: cheio ? (el.clientHeight || alto) : alto });
    mede();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(mede) : null;
    if (ro) ro.observe(el);
    return () => ro && ro.disconnect();
  }, [cheio, alto]);
  const entrega = (c, zz) => {
    const p = paraPonto(c.x, c.y, zz);
    if (aoMover) aoMover(r4(p.lat), r4(p.lng));
  };
  const solta = () => {
    if (!arrasto.current) return;
    const a = arrasto.current; arrasto.current = null;
    if (a.mexeu) entrega(centro, z);
  };
  const zoom = d => {
    const nz = Math.max(ZMIN, Math.min(ZMAX, z + d)); if (nz === z) return;
    const p = paraPonto(centro.x, centro.y, z);
    setZ(nz); setCentro(paraPixel(p.lat, p.lng, nz));
  };
  const { w, h } = tam;
  const x0 = centro.x - w / 2, y0 = centro.y - h / 2;
  const tiles = [];
  for (let tx = Math.floor(x0 / T); tx <= Math.floor((x0 + w) / T); tx++) {
    for (let ty = Math.floor(y0 / T); ty <= Math.floor((y0 + h) / T); ty++) {
      const n = Math.pow(2, z), xx = ((tx % n) + n) % n;
      tiles.push(<img key={z + ':' + tx + ':' + ty} alt="" draggable={false} src={'https://tile.openstreetmap.org/' + z + '/' + xx + '/' + ty + '.png'}
                      style={`left:${tx * T - x0}px;top:${ty * T - y0}px`} />);
    }
  }
  let ponto = null;
  if (voce && voce.lat != null) {
    const p = paraPixel(voce.lat, voce.lng, z);
    const px = p.x - x0, py = p.y - y0;
    const raio = voce.precisao ? Math.max(8, Math.min(600, voce.precisao / mPorPx(voce.lat, z))) : 0;
    ponto = <>
      {raio > 0 && <span class="v3-mapa-prec" style={`left:${px}px;top:${py}px;width:${raio * 2}px;height:${raio * 2}px`} aria-hidden="true" />}
      <span class="v3-mapa-voce" style={`left:${px}px;top:${py}px`} aria-hidden="true" />
    </>;
  }
  const eventos = estatico ? { onClick: aoTocar } : {
    onPointerDown: ev => { arrasto.current = { x: ev.clientX, y: ev.clientY, c: centro, mexeu: false }; ev.currentTarget.setPointerCapture && ev.currentTarget.setPointerCapture(ev.pointerId); },
    onPointerMove: ev => {
      const a = arrasto.current; if (!a) return;
      const dx = ev.clientX - a.x, dy = ev.clientY - a.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) a.mexeu = true;
      setCentro({ x: a.c.x - dx, y: a.c.y - dy });
    },
    onPointerUp: solta, onPointerCancel: solta
  };
  return (
    <div class={'v3-mapa' + (estatico ? ' estatico' : '') + (cheio ? ' cheio' : '')} ref={caixa} style={cheio ? '' : `height:${alto}px`}>
      <div class="v3-mapa-area" role={estatico ? 'button' : 'img'} tabindex={estatico ? 0 : undefined} aria-label={rotulo} {...eventos}
           onKeyDown={estatico ? ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); aoTocar && aoTocar(); } } : undefined}>
        {tiles}
        {ponto}
        <span class="v3-mapa-alf" aria-hidden="true">{ic.pin}</span>
      </div>
      {estatico && <span class="v3-mapa-aj" aria-hidden="true">{ic.mira}Ajustar o ponto</span>}
      {cheio && <div class="v3-mapa-ctl">
        <button type="button" aria-label="Aproximar" data-a="mapa-mais" onClick={() => zoom(1)}>+</button>
        <button type="button" aria-label="Afastar" data-a="mapa-menos" onClick={() => zoom(-1)}>−</button>
        {aoOndeEstou && <button type="button" aria-label="Voltar para onde estou" data-a="mapa-onde-estou" onClick={aoOndeEstou}>{ic.mira}</button>}
      </div>}
      <a class="v3-mapa-osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>
    </div>
  );
}
