// O MAPA da academia (Fase E; protótipo G8AiesYv58NPRhijxQza68, revisão de
// 02/12/2026): os ladrilhos do OpenStreetMap numa grade, arrastar para mover e
// o alfinete parado no centro. Sem biblioteca: são só imagens posicionadas.
// O ponto que sai daqui é o da ACADEMIA; onde a pessoa está não é gravado.
//
// Uso de ladrilhos: o servidor público do OSM aceita uso leve com crédito
// visível (https://operations.osmfoundation.org/policies/tiles/). Um cadastro
// de academia carrega uns 12 ladrilhos; nada é baixado fora desta tela.

import { useEffect, useRef, useState } from 'preact/hooks';
import { ic } from './icones.jsx';

const T = 256;
const Z = 17;
const mundo = z => T * Math.pow(2, z);
function paraPixel(lat, lng, z) {
  const s = Math.sin(lat * Math.PI / 180);
  return { x: (lng + 180) / 360 * mundo(z), y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * mundo(z) };
}
function paraPonto(x, y, z) {
  const n = Math.PI - 2 * Math.PI * y / mundo(z);
  return { lat: 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))), lng: x / mundo(z) * 360 - 180 };
}

/** `lat`, `lng`: o ponto inicial. `aoMover(lat, lng)`: ao soltar o arrasto. */
export function MapaDaAcademia({ lat, lng, aoMover, alto = 200, rotulo = 'Mapa com o alfinete no ponto da academia. Arraste para ajustar.' }) {
  const caixa = useRef(null);
  const [centro, setCentro] = useState(() => paraPixel(lat, lng, Z));
  const [larg, setLarg] = useState(320);
  const arrasto = useRef(null);
  useEffect(() => { setCentro(paraPixel(lat, lng, Z)); }, [lat, lng]);
  useEffect(() => {
    const el = caixa.current; if (!el) return;
    const mede = () => setLarg(el.clientWidth || 320);
    mede();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(mede) : null;
    if (ro) ro.observe(el);
    return () => ro && ro.disconnect();
  }, []);
  const solta = () => {
    if (!arrasto.current) return;
    arrasto.current = null;
    const p = paraPonto(centro.x, centro.y, Z);
    if (aoMover) aoMover(Math.round(p.lat * 1e4) / 1e4, Math.round(p.lng * 1e4) / 1e4);
  };
  const x0 = centro.x - larg / 2, y0 = centro.y - alto / 2;
  const tiles = [];
  for (let tx = Math.floor(x0 / T); tx <= Math.floor((x0 + larg) / T); tx++) {
    for (let ty = Math.floor(y0 / T); ty <= Math.floor((y0 + alto) / T); ty++) {
      const n = Math.pow(2, Z), xx = ((tx % n) + n) % n;
      tiles.push(<img key={tx + ':' + ty} alt="" draggable={false} src={'https://tile.openstreetmap.org/' + Z + '/' + xx + '/' + ty + '.png'}
                      style={`left:${tx * T - x0}px;top:${ty * T - y0}px`} />);
    }
  }
  return (
    <div class="v3-mapa" ref={caixa} role="img" aria-label={rotulo} style={`height:${alto}px`}
         onPointerDown={ev => { arrasto.current = { x: ev.clientX, y: ev.clientY, c: centro }; ev.currentTarget.setPointerCapture && ev.currentTarget.setPointerCapture(ev.pointerId); }}
         onPointerMove={ev => { const a = arrasto.current; if (!a) return; setCentro({ x: a.c.x - (ev.clientX - a.x), y: a.c.y - (ev.clientY - a.y) }); }}
         onPointerUp={solta} onPointerCancel={solta}>
      {tiles}
      <span class="v3-mapa-alf" aria-hidden="true">{ic.pin}</span>
      <a class="v3-mapa-osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>
    </div>
  );
}
