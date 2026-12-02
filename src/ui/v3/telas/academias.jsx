// ACADEMIAS (Fase E; protótipo G8AiesYv58NPRhijxQza68, revisão de 02/12/2026):
// a linha "no Porão Iconiq" do Hoje, a folha "Onde você treina hoje?" e a tela
// "Sua academia" (explicar a localização, perto de mim, pelo nome, criar com o
// alfinete no mapa). Dados: `ctx.academiaDeHojeV3`, `ctx.academiasDaPessoaV3`,
// `ctx.academiasV3`.

import { useState } from 'preact/hooks';
import { ic } from '../icones.jsx';
import { MapaDaAcademia } from '../mapa.jsx';
import { Acoes, Botao, Cabecalho, Caixa, Folha, Saida, Secao } from '../base.jsx';

/** A linha da academia de hoje, dentro do bloco do treino. */
export function LinhaDaAcademia({ ctx }) {
  const a = ctx.academiaDeHojeV3();
  const txt = a.k === 'nenhuma' ? 'Onde você treina?' : a.k === 'casa' ? 'em casa ou na rua' : 'no ' + a.n;
  return (
    <button class="v3-acad-l" data-a="hoje-academia" onClick={() => ctx.abreFolha({ k: 'academiaHoje' })}
            aria-label={(a.k === 'nenhuma' ? 'Escolher a academia de hoje' : 'Academia de hoje: ' + txt) + '. Trocar'}>
      {a.k === 'casa' ? ic.casa : ic.pin}<span>{txt}</span>{ic.baixo}
    </button>
  );
}

/** "Onde você treina hoje?": a escolha vale para hoje; amanhã volta a sugerir a última. */
export function FolhaAcademiaHoje({ ctx }) {
  const l = ctx.academiasDaPessoaV3();
  const a = ctx.academiaDeHojeV3();
  const escolhe = id => { ctx.escolheAcademiaHoje(id); ctx.fechaFolha(); };
  return (
    <Folha titulo="Onde você treina hoje?" sub="A escolha vale para hoje. Amanhã o app volta a sugerir a última." aoFechar={() => ctx.fechaFolha()}>
      <div class="v3-acad-lst" role="radiogroup" aria-label="Academia de hoje">
        {l.map(x => (
          <button key={x.id} class="v3-acad-op" role="radio" aria-checked={x.on ? 'true' : 'false'} data-a={'acad-' + x.id} onClick={() => escolhe(x.id)}>
            <span class="ic">{ic.pin}</span><span class="t"><b>{x.n}</b><small>{x.vezes === 1 ? 'fui 1 vez' : 'fui ' + x.vezes + ' vezes'} · última em {x.ultima}</small></span>
          </button>
        ))}
        <button class="v3-acad-op" role="radio" aria-checked={a.k === 'casa' ? 'true' : 'false'} data-a="acad-casa" onClick={() => escolhe('casa')}>
          <span class="ic">{ic.casa}</span><span class="t"><b>Em casa ou na rua</b><small>sem máquinas: o treino fica como está</small></span>
        </button>
        {a.k === 'academia' && <button class="v3-acad-op add" data-a="acad-inventario" onClick={() => { ctx.fechaFolha(); ctx.abreInventario(); }}>
          <span class="ic">{ic.lista}</span><span class="t"><b>As máquinas do {a.n}</b><small>{a.maquinas ? a.maquinas + ' marcadas · confirme o que tem' : 'marque o que tem'}</small></span>{ic.dir}
        </button>}
        <button class="v3-acad-op add" data-a="acad-outra" onClick={() => { ctx.fechaFolha(); ctx.abreAcademias(); }}>
          <span class="ic">{ic.lupa}</span><span class="t"><b>Outra academia</b><small>procurar ou cadastrar</small></span>{ic.dir}
        </button>
      </div>
    </Folha>
  );
}

function ItemDeAcademia({ ctx, x }) {
  return (
    <button class="v3-acad-op" data-a={'achada-' + x.id} onClick={() => ctx.escolheAcademiaAchada(x.id, x.n)}>
      <span class="ic">{ic.pin}</span>
      <span class="t"><b>{x.n} {x.fechou ? <span class="v3-acad-selo fech">fechou</span> : x.nova ? <span class="v3-acad-selo">nova</span> : null}</b>
        <small>{[x.onde, x.maquinas != null ? (x.maquinas === 1 ? '1 máquina' : x.maquinas + ' máquinas') : null].filter(Boolean).join(' · ')}</small></span>
      {ic.dir}
    </button>
  );
}

/** SUA ACADEMIA: explicar a localização (uma vez), achar por perto e pelo nome, criar. */
export function AcademiasV3({ ctx }) {
  const inv = ctx.inventarioV3();
  if (inv) return <InventarioV3 ctx={ctx} inv={inv} />;
  const v = ctx.academiasV3();
  if (!v) return null;
  if (v.passo === 'local') {
    return (
      <>
        <Cabecalho titulo="Sua academia" aoVoltar={ctx.fechaAcademias} />
        <div class="v3-pad">
          <h2 class="v3-acad-h">Achar academias perto de você</h2>
          <p class="v3-acad-p">O app usa a sua localização agora, uma vez, para mostrar as academias que já existem por perto e marcar o ponto de uma nova. Onde você está não é gravado nem enviado a ninguém; só o ponto da academia fica guardado.</p>
          <Acoes><Botao data-a="acad-localizar" onClick={() => ctx.pedeLocalizacao(false)}>{ic.pin} Usar minha localização</Botao></Acoes>
          <div class="v3-saidas"><Saida data-a="acad-so-nome" onClick={ctx.pedeLocalizacaoNao}>Procurar só pelo nome</Saida></div>
        </div>
      </>
    );
  }
  if (v.passo === 'criar') {
    const c = v.criar;
    return (
      <>
        <Cabecalho titulo="Nova academia" aoVoltar={ctx.fechaAcademias} />
        <div class="v3-pad">
          <label class="v3-rotulo" for="acad-nome">Nome</label>
          <input id="acad-nome" class="v3-campo" value={c.nome} autocomplete="off" maxLength={80} onInput={ev => ctx.campoDaAcademiaNova('nome', ev.currentTarget.value)} />
          <div class="v3-acad-mapa-w">
            <MapaDaAcademia lat={c.lat} lng={c.lng} aoMover={ctx.moveAlfinete} />
          </div>
          <p class="v3-acad-p">{c.semPonto ? 'Sem a sua localização, o mapa abre no centro da cidade. Arraste até a entrada da academia.' : 'O alfinete começa onde você está. Arraste o mapa para pôr no ponto exato da entrada.'}</p>
          <label class="v3-rotulo" for="acad-bairro">Bairro (opcional)</label>
          <input id="acad-bairro" class="v3-campo" value={c.bairro} autocomplete="off" maxLength={60} onInput={ev => ctx.campoDaAcademiaNova('bairro', ev.currentTarget.value)} />
          {v.parecidas.length > 0 && <>
            <Caixa tom="atencao" titulo="Parece com uma que já existe" nota="Se for a mesma, use essa: as máquinas já estão lá." />
            <div class="v3-acad-lst">{v.parecidas.map(x => <ItemDeAcademia key={x.id} ctx={ctx} x={x} />)}</div>
          </>}
          {v.erro && <p class="v3-msg-e">{ic.atencao}<span>{v.erro}</span></p>}
          <p class="v3-acad-p">Ao criar, ela aparece para quem procurar, marcada como nova. Quem cadastrou não aparece.</p>
          <Acoes><Botao data-a="acad-cria" espera={v.criando} onClick={ctx.criaAcademia}>{v.criando ? 'Criando…' : 'Criar a academia'}</Botao></Acoes>
        </div>
      </>
    );
  }
  return (
    <>
      <Cabecalho titulo="Sua academia" aoVoltar={ctx.fechaAcademias} />
      <div class="v3-pad">
        <p class="v3-acad-p">Em qual academia você treina? Ela guarda as máquinas e a carga de cada uma.</p>
        <label class="v3-acad-busca">{ic.lupa}<input id="acad-busca" class="v3-campo" value={v.busca} placeholder="Nome da academia" aria-label="Nome da academia"
                                                  autocomplete="off" onInput={ev => ctx.buscaAcademia(ev.currentTarget.value)} /></label>
        {v.erro && <p class="v3-msg-e">{ic.atencao}<span>{v.erro}</span></p>}
      </div>
      {v.localizando && <div class="v3-pad"><p class="v3-acad-p">Procurando academias por perto…</p></div>}
      {v.perto && <Secao titulo="Perto de você">
        {v.perto.length ? <div class="v3-acad-lst">{v.perto.map(x => <ItemDeAcademia key={x.id} ctx={ctx} x={x} />)}</div>
          : <p class="v3-acad-p">Nenhuma academia cadastrada num raio de 5 km.</p>}
      </Secao>}
      {v.achadas && v.busca.trim().length >= 2 && <Secao titulo={'Pelo nome “' + v.busca.trim() + '”'}>
        {v.achadas.length ? <div class="v3-acad-lst">{v.achadas.map(x => <ItemDeAcademia key={x.id} ctx={ctx} x={x} />)}</div>
          : <p class="v3-acad-p">Nenhuma com esse nome.</p>}
      </Secao>}
      <div class="v3-pad">
        <p class="v3-acad-p">Não achou? Confira as de perto antes, para não criar uma que já existe.</p>
        <button class="v3-acad-op add" data-a="acad-cadastrar" onClick={ctx.comecaCriarAcademia}>
          <span class="ic">{ic.mais}</span><span class="t"><b>{v.busca.trim() ? 'Cadastrar “' + v.busca.trim() + '”' : 'Cadastrar uma academia'}</b><small>ela aparece para todos, marcada como nova</small></span>{ic.dir}
        </button>
      </div>
      <div class="v3-fim-curto" />
    </>
  );
}

/**
 * A LINHA DA MÁQUINA na série (protótipo, "máquina"): a máquina daquela
 * academia com os ajustes dela; com duas que servem, "qual?" escolhida uma vez.
 */
export function LinhaDaMaquina({ ctx, f }) {
  const m = f.maquina;
  if (!m) return null;
  if (m.k === 'escolher') {
    return (
      <button class="v3-maq-l escolher" data-a="maquina-qual" onClick={() => ctx.abreFolha({ k: 'qualMaquina', key: f.key, opcoes: m.opcoes })}>
        <span class="ic">{ic.halter}</span><span class="t"><b>Qual destas máquinas?</b><small>{m.opcoes.map(o => o.n).join(' ou ')} · escolha uma vez</small></span>{ic.dir}
      </button>
    );
  }
  if (m.k === 'naoTem' || m.k === 'equivalentes') {
    return (
      <button class="v3-maq-l falta" data-a="maquina-cadastra" onClick={() => ctx.abreFolha({ k: 'maquinaRapida', key: f.key, nome: m.sugestao || f.ex.n })}>
        <span class="ic">{ic.mais}</span><span class="t"><b>A máquina não está na lista</b><small>cadastrar em 10 s: o tipo e o nome</small></span>{ic.dir}
      </button>
    );
  }
  if (m.k !== 'maquina') return null;
  return (
    <button class="v3-maq-l" data-a="maquina-linha" onClick={() => ctx.abreFolha({ k: 'ajustesMaquina', id: m.id, n: m.n, key: f.key })}>
      <span class="ic">{ic.halter}</span>
      <span class="t"><b>{m.n}{m.nova && <span class="v3-acad-selo">nova</span>}</b>
        {m.ajustes.length ? <span class="v3-maq-aj">{m.ajustes.map(a => <i key={a}>{a}</i>)}</span>
          : <small>{m.barra != null ? 'barra ' + String(m.barra).replace('.', ',') + ' kg · ' : ''}toque para anotar seus ajustes</small>}</span>
      {ic.dir}
    </button>
  );
}

/** De onde vem o "da última vez" quando há máquina. */
export function rotuloDaReferencia(f) {
  const r = f.maquina && f.maquina.k === 'maquina' ? f.maquina.ref : null;
  return r === 'maquina' ? 'da última vez nesta máquina' : r === 'modelo' ? 'da última vez no mesmo modelo' : r === 'qualquer' ? 'da última vez, em outro aparelho' : 'da última vez';
}

/** "Qual destas?": a escolha fica lembrada para esta academia. */
export function FolhaQualMaquina({ ctx, f }) {
  return (
    <Folha titulo="Qual máquina você usa aqui?" sub="A escolha fica lembrada para esta academia. Dá para trocar depois na linha da máquina." aoFechar={() => ctx.fechaFolha()}>
      <div class="v3-acad-lst">
        {f.opcoes.map(o => (
          <button key={o.id} class="v3-acad-op" data-a={'qual-' + o.id} onClick={() => { ctx.escolheMaquinaDoEx(f.key, o.id); ctx.fechaFolha(); }}>
            <span class="ic">{ic.halter}</span><span class="t"><b>{o.n}</b>{o.barra != null && <small>barra {String(o.barra).replace('.', ',')} kg</small>}</span>{ic.dir}
          </button>
        ))}
      </div>
    </Folha>
  );
}

/** OS AJUSTES dela na máquina (banco 4, trava 3): só ela vê. Até seis linhas. */
export function FolhaAjustesMaquina({ ctx, f }) {
  const [lista, setLista] = useState(() => { const l = ctx.ajustesDaMaquina(f.id); return l.length ? l : [['banco', '']]; });
  const muda = (i, j, v) => setLista(lista.map((x, k) => (k === i ? (j === 0 ? [v, x[1]] : [x[0], v]) : x)));
  return (
    <Folha titulo={f.n} sub="Seus ajustes nesta máquina. Ninguém mais vê." aoFechar={() => ctx.fechaFolha()}>
      <div class="v3-maq-ajl">
        {lista.map((x, i) => (
          <div class="v3-maq-aji" key={i}>
            <input id={'aj-rot-' + i} class="v3-campo" value={x[0]} placeholder="banco" aria-label="O que se ajusta" maxLength={20} onInput={ev => muda(i, 0, ev.currentTarget.value)} />
            <input id={'aj-val-' + i} class="v3-campo" value={x[1]} placeholder="4" aria-label="Posição" maxLength={20} onInput={ev => muda(i, 1, ev.currentTarget.value)} />
          </div>
        ))}
      </div>
      {lista.length < 6 && <div class="v3-saidas"><Saida data-a="aj-mais" onClick={() => setLista(lista.concat([['', '']]))}>Mais um ajuste</Saida></div>}
      <Acoes><Botao data-a="aj-guarda" onClick={() => { ctx.guardaAjustesDaMaquina(f.id, lista); ctx.fechaFolha(); }}>Guardar</Botao>
        <Botao tipo="contorno" data-a="aj-cancela" onClick={() => ctx.fechaFolha()}>Voltar</Botao></Acoes>
    </Folha>
  );
}

const TIPOS = [
  { k: 'smith', t: 'Smith' }, { k: 'polia', t: 'Polia' }, { k: 'maquina-pino', t: 'Pino (pilha)' },
  { k: 'maquina-anilha', t: 'Anilha' }, { k: 'barra', t: 'Barra / rack' }, { k: 'sled', t: 'Trenó' }
];

/** CADASTRO RÁPIDO entre séries: só o tipo e o nome. O resto se pergunta quando importar. */
export function FolhaMaquinaRapida({ ctx, f }) {
  const [tipo, setTipo] = useState(null);
  const [nome, setNome] = useState(f.nome || '');
  return (
    <Folha titulo="Cadastrar a máquina" sub="Ela aparece para quem treina aqui, marcada como nova. Quem cadastrou não aparece." aoFechar={() => ctx.fechaFolha()}>
      <p class="v3-rotulo">Tipo</p>
      <div class="v3-fichas" role="radiogroup" aria-label="Tipo da máquina">
        {TIPOS.map(o => <button key={o.k} class="v3-ficha" role="radio" aria-checked={tipo === o.k ? 'true' : 'false'} data-a={'rapida-tipo-' + o.k} onClick={() => setTipo(o.k)}>{o.t}</button>)}
      </div>
      <label class="v3-rotulo" for="maq-nome">Nome</label>
      <input id="maq-nome" class="v3-campo" value={nome} maxLength={60} autocomplete="off" onInput={ev => setNome(ev.currentTarget.value)} />
      <Acoes><Botao data-a="rapida-ok" espera={!tipo || nome.trim().length < 2}
                    onClick={() => { if (!tipo || nome.trim().length < 2) return; ctx.cadastraMaquinaRapida(f.key, tipo, nome); ctx.fechaFolha(); }}>Cadastrar</Botao>
        <Botao tipo="contorno" data-a="rapida-cancela" onClick={() => ctx.fechaFolha()}>Agora não</Botao></Acoes>
    </Folha>
  );
}

/** COMO A CARGA É LIDA: o mesmo número de cada jeito; trocar vale daqui em diante. */
export function FolhaTipoDeCarga({ ctx, f }) {
  const t = ctx.tiposDeCargaV3(f.i, f.valor);
  if (!t) return null;
  return (
    <Folha titulo="Como a carga é lida" sub={t.n + '. O mesmo ' + t.valor + ' lido de cada jeito: muda o total e o passo de subir; o que você já registrou não muda.'} aoFechar={() => ctx.fechaFolha()}>
      <div class="v3-acad-lst" role="radiogroup" aria-label="Tipo de carga">
        {t.tipos.map(x => (
          <button key={x.k} class="v3-acad-op v3-tipo-op" role="radio" aria-checked={x.on ? 'true' : 'false'} data-a={'tipo-' + x.k}
                  onClick={() => { ctx.trocaTipoDeCargaV3(f.i, x.k); ctx.fechaFolha(); }}>
            <span class="t"><b>{x.nome}</b><small>{x.ajuda}</small></span>
            <span class="v"><b>{x.mostra}</b><small>{x.un}</small></span>
          </button>
        ))}
      </div>
    </Folha>
  );
}

/** O INVENTÁRIO: o que já está marcado ali; "Tem" confirma, "Não" marca que não viu. */
function InventarioV3({ ctx, inv }) {
  return (
    <>
      <Cabecalho titulo={inv.nome} aoVoltar={ctx.fechaAcademias} />
      <div class="v3-pad">
        <p class="v3-acad-p">{inv.maquinas.length
          ? 'Já marcado por quem treina aqui. Toque em Tem para confirmar, ou em Não se não viu. Só o que você usa já basta.'
          : 'Nenhuma máquina marcada ainda. No treino, cada exercício oferece cadastrar a máquina em 10 segundos.'}</p>
        {inv.maquinas.length > 0 && <p class="v3-acad-p"><b>Você confirmou {inv.confirmadas} de {inv.maquinas.length}</b></p>}
        {inv.erro && <p class="v3-msg-e">{ic.atencao}<span>{inv.erro}</span></p>}
        <div class="v3-acad-lst">
          {inv.maquinas.map(m => (
            <div class="v3-inv" key={m.id}>
              <span class="ic">{ic.halter}</span>
              <span class="t"><b>{m.n}{m.nova && <span class="v3-acad-selo">nova</span>}</b><small>{[m.eq, m.barra != null ? 'barra ' + String(m.barra).replace('.', ',') + ' kg' : null].filter(Boolean).join(' · ')}</small></span>
              <span class="tg" role="group" aria-label={m.n}>
                <button aria-pressed={m.marca === 'tem' ? 'true' : 'false'} data-a={'inv-tem-' + m.id} onClick={() => ctx.marcaMaquina(m.id, true)}>Tem</button>
                <button aria-pressed={m.marca === 'nao' ? 'true' : 'false'} data-a={'inv-nao-' + m.id} onClick={() => ctx.marcaMaquina(m.id, false)}>Não</button>
              </span>
            </div>
          ))}
        </div>
      </div>
      <div class="v3-fim-curto" />
    </>
  );
}
