// ACADEMIAS (Fase E; protótipo G8AiesYv58NPRhijxQza68, revisão "o mapa
// pensado na hora em que é usado", 02/12/2026): a linha "no Porão Iconiq" do
// Hoje, a folha "Onde você treina hoje?" e a tela "Sua academia" (explicar a
// localização, "treinar aqui" na de perto, pelo nome, criar no ponto onde a
// pessoa está, ajustar o ponto em tela cheia). Dados: `ctx.academiaDeHojeV3`, `ctx.academiasDaPessoaV3`,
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
          <span class="ic">{ic.lupa}</span><span class="t"><b>Outra academia</b><small>a que você está, ou procurar pelo nome</small></span>{ic.dir}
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

/**
 * SUA ACADEMIA (revisão "o mapa pensado na hora em que é usado"): quase sempre
 * a pessoa está na porta ou dentro da academia, no primeiro treino ali. A de
 * perto vem em um toque; criar marca o ponto onde ela está, sem mexer no mapa;
 * o ajuste é em tela cheia; GPS ruim e falta de internet não travam o treino.
 */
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
          <h2 class="v3-acad-h">Em qual academia você está?</h2>
          <p class="v3-acad-p">Com a sua localização, o app acha a academia em que você está em um toque, e marca o ponto de uma nova sem você mexer no mapa. Onde você está não é gravado nem enviado a ninguém; só o ponto da academia fica guardado.</p>
          <Acoes><Botao data-a="acad-localizar" onClick={() => ctx.pedeLocalizacao(false)}>{ic.pin} Usar minha localização</Botao></Acoes>
          <div class="v3-saidas"><Saida data-a="acad-so-nome" onClick={ctx.pedeLocalizacaoNao}>Procurar só pelo nome</Saida></div>
        </div>
      </>
    );
  }
  if (v.passo === 'ajustar') return <AjustaPonto ctx={ctx} v={v} />;
  if (v.passo === 'criar') return <CriaAcademia ctx={ctx} v={v} />;
  const busca = v.busca.trim();
  return (
    <>
      <Cabecalho titulo={v.aqui ? 'Onde você está' : 'Sua academia'} aoVoltar={ctx.fechaAcademias} />
      <div class="v3-pad">
        {v.aqui && (
          <div class="v3-acad-aqui">
            <span class="q">{ic.pin}{v.aqui.onde.split(' · ')[0]} de você agora</span>
            <h2>{v.aqui.n}</h2>
            <small>{[v.aqui.onde.split(' · ').slice(1).join(' · '), v.aqui.maquinas != null ? (v.aqui.maquinas === 1 ? '1 máquina' : v.aqui.maquinas + ' máquinas') : null].filter(Boolean).join(' · ')}
              {v.aqui.nova && <span class="v3-acad-selo">nova</span>}</small>
            <Acoes><Botao data-a="acad-aqui" onClick={() => ctx.escolheAcademiaAchada(v.aqui.id, v.aqui.n)}>Treinar aqui</Botao></Acoes>
          </div>
        )}
        {!v.aqui && <p class="v3-acad-p">Em qual academia você treina? Ela guarda as máquinas e a carga de cada uma.</p>}
        {v.localizando && <p class="v3-acad-p">Procurando academias perto de você…</p>}
        {v.erro && <p class="v3-msg-e">{ic.atencao}<span>{v.erro}</span></p>}
      </div>
      {v.perto && (v.perto.length > 0 || !v.aqui) && <Secao titulo={v.aqui ? 'Outras perto' : 'Perto de você'}>
        {v.perto.length ? <div class="v3-acad-lst">{v.perto.map(x => <ItemDeAcademia key={x.id} ctx={ctx} x={x} />)}</div>
          : <p class="v3-acad-p">Nenhuma academia cadastrada num raio de 5 km.</p>}
      </Secao>}
      <div class="v3-pad">
        <label class="v3-acad-busca">{ic.lupa}<input id="acad-busca" class="v3-campo" value={v.busca} placeholder="Procurar pelo nome" aria-label="Procurar academia pelo nome"
                                                  autocomplete="off" onInput={ev => ctx.buscaAcademia(ev.currentTarget.value)} /></label>
      </div>
      {v.achadas && busca.length >= 2 && <Secao titulo={'Pelo nome “' + busca + '”'}>
        {v.achadas.length ? <div class="v3-acad-lst">{v.achadas.map(x => <ItemDeAcademia key={x.id} ctx={ctx} x={x} />)}</div>
          : <p class="v3-acad-p">Nenhuma com esse nome.</p>}
      </Secao>}
      <div class="v3-pad">
        <button class="v3-acad-op add" data-a="acad-cadastrar" onClick={ctx.comecaCriarAcademia}>
          <span class="ic">{ic.mais}</span>
          <span class="t"><b>{busca ? 'Cadastrar “' + busca + '”' : v.ponto ? 'Estou numa que não está aqui' : 'Cadastrar uma academia'}</b>
            <small>{v.ponto ? 'no ponto onde você está · aparece para todos, como nova' : 'ela aparece para todos, marcada como nova'}</small></span>{ic.dir}
        </button>
      </div>
      <div class="v3-fim-curto" />
    </>
  );
}

/** CRIAR: o ponto é onde ela está (o mapa é só prévia); o mapa aberto sugere nome e bairro. */
function CriaAcademia({ ctx, v }) {
  const c = v.criar;
  const sug = v.sugestao;
  return (
    <>
      <Cabecalho titulo="Nova academia" aoVoltar={ctx.voltaNasAcademias} />
      <div class="v3-pad">
        {sug && (
          <div class="v3-acad-sug">
            <span class="ic">{ic.pin}</span>
            <span class="t"><b>{sug.nome}</b><small>academia no OpenStreetMap, {sug.distancia < 15 ? 'aqui' : 'a ' + sug.distancia + ' m'}{sug.rua ? ' · ' + sug.rua : ''}</small></span>
            <Botao data-a="acad-usa-mapa" onClick={ctx.usaSugestaoDoMapa}>{ic.ok} É essa: usar nome e ponto</Botao>
          </div>
        )}
        <label class="v3-rotulo" for="acad-nome">{sug ? 'Ou escreva o nome' : 'Nome'}</label>
        <input id="acad-nome" class="v3-campo" value={c.nome} placeholder="Como está na fachada" autocomplete="off" maxLength={80}
               onInput={ev => ctx.campoDaAcademiaNova('nome', ev.currentTarget.value)} />
        <div class="v3-acad-mapa-w">
          {v.semRede
            ? <div class="v3-mapa semrede" style="height:150px"><span>mapa sem internet</span></div>
            : <MapaDaAcademia lat={c.lat} lng={c.lng} alto={150} voce={v.voce} estatico aoTocar={ctx.abreAjustePonto}
                              rotulo="Prévia do ponto da academia. Tocar para ajustar o ponto." />}
        </div>
        {c.semPonto
          ? <p class="v3-acad-gps">{ic.mira}<span>Sem a sua localização: toque no mapa e ponha o alfinete na entrada, ou procure o endereço.</span></p>
          : c.doMapa
            ? <p class="v3-acad-gps">{ic.mira}<span>O ponto do OpenStreetMap{v.endereco ? <small> · {v.endereco}</small> : null}</span></p>
            : v.gpsRuim && v.distVoce != null && v.distVoce < 15
              ? <Caixa tom="atencao" titulo={'GPS impreciso aqui dentro (' + v.precisao + ')'}
                       nota="Comum em subsolo. Toque no mapa e ponha o alfinete na entrada, ou crie assim mesmo: quem treina aqui pode acertar o ponto depois." />
              : <p class="v3-acad-gps">{ic.mira}<span>{v.distVoce != null && v.distVoce < 15 ? 'Marcado onde você está agora' : 'O ponto que você marcou'}
                  <small>{v.distVoce != null && v.distVoce < 15 && v.precisao ? ' · GPS ' + v.precisao : v.endereco ? ' · ' + v.endereco : ''}</small></span></p>}
        {v.semRede && <p class="v3-acad-p">Sem internet agora: o GPS funciona igual. A academia fica no aparelho, você já treina nela, e ela sobe sozinha quando a conexão voltar.</p>}
        <label class="v3-rotulo" for="acad-bairro">Bairro {c.bairroDoMapa ? <span class="v3-acad-tag">veio do mapa · pode mudar</span> : '(opcional)'}</label>
        <input id="acad-bairro" class="v3-campo" value={c.bairro} placeholder="Ex.: Aldeota" autocomplete="off" maxLength={60}
               onInput={ev => ctx.campoDaAcademiaNova('bairro', ev.currentTarget.value)} />
        {v.parecidas.length > 0 && <>
          <Caixa tom="atencao" titulo="Parece com uma que já existe" nota="Se for a mesma, use essa: as máquinas já estão lá." />
          <div class="v3-acad-lst">{v.parecidas.map(x => <ItemDeAcademia key={x.id} ctx={ctx} x={x} />)}</div>
        </>}
        {v.erro && <p class="v3-msg-e">{ic.atencao}<span>{v.erro}</span></p>}
        <p class="v3-acad-p">Ao criar, ela aparece para quem procurar, marcada como nova. Quem cadastrou não aparece.</p>
        <Acoes><Botao data-a="acad-cria" espera={v.criando} onClick={() => ctx.criaAcademia()}>{v.criando ? 'Criando…' : 'Criar e treinar aqui'}</Botao></Acoes>
        <div class="v3-saidas"><Saida data-a="acad-cria-maquinas" onClick={() => ctx.criaAcademia('maquinas')}>Criar e marcar as máquinas antes</Saida></div>
      </div>
    </>
  );
}

/** AJUSTAR O PONTO, em tela cheia: alfinete fixo no centro, ela em azul, endereço embaixo. */
function AjustaPonto({ ctx, v }) {
  const c = v.criar;
  return (
    <div class="v3-acad-cheio">
      <MapaDaAcademia lat={c.lat} lng={c.lng} aoMover={ctx.moveAlfinete} voce={v.voce} cheio aoOndeEstou={v.ponto ? ctx.voltaParaOndeEstou : null}
                      rotulo="Mapa com o alfinete no ponto da academia. Arraste o mapa para pôr o alfinete na entrada." />
      <div class="v3-acad-cheio-topo">
        <button class="v3-acad-redondo" aria-label="Voltar" data-a="acad-ajuste-volta" onClick={ctx.fechaAjustePonto}>{ic.volta}</button>
        <label class="v3-acad-busca">{ic.lupa}<input id="acad-endereco" class="v3-campo" placeholder="Endereço ou ponto de referência" aria-label="Procurar endereço"
                                                  autocomplete="off" onInput={ev => ctx.procuraEnderecoNoMapa(ev.currentTarget.value)} /></label>
        {v.lugares && <div class="v3-acad-lugares">
          {v.lugares.length ? v.lugares.map((l, i) => <button key={i} data-a={'acad-lugar-' + i} onClick={() => ctx.escolheLugarDoMapa(i)}>{l.n}</button>)
            : <p>Nada com esse endereço.</p>}
        </div>}
      </div>
      <div class="v3-acad-cheio-pe">
        <p class="v3-acad-rua">{v.endereco || 'Arraste o mapa até o alfinete ficar na entrada'}
          {v.distVoce != null && <small>{v.distVoce < 15 ? 'o alfinete está onde você está' : 'o alfinete está ' + (v.distVoce < 1000 ? 'a ' + v.distVoce + ' m' : 'a ' + String(Math.round(v.distVoce / 100) / 10).replace('.', ',') + ' km') + ' de você'}</small>}</p>
        <p class="v3-acad-p">Arraste o mapa até o alfinete ficar na entrada. Não está na academia agora? Procure o endereço lá em cima.</p>
        <Acoes><Botao data-a="acad-usa-ponto" onClick={ctx.fechaAjustePonto}>Usar este ponto</Botao></Acoes>
      </div>
    </div>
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
