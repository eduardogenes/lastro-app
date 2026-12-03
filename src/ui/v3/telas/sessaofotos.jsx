// A SESSÃO DE FOTOS no visual novo: antes, durante (quando a câmera fecha no
// meio) e o fim. A câmera é outra tela (`camera.jsx`).
// Protótipo: docs/redesign-3/prototipos/fotos.html ("Nova sessão", "Para quem
// vai fotografar" e o fim). Decisões da captura: docs/redesign-3/02-captura.md.

import { ic } from '../icones.jsx';
import { Acoes, Apoio, Botao, Cabecalho, Bloco, Chave, Faixa, Folha, Linha, Saida, Secao, Segmentos, Selo, Radios, radio } from '../base.jsx';
import { Foto } from '../foto.jsx';

const QUEM = [
  { k: 'sempre', icone: ic.dois, t: 'A pessoa de sempre', a: 'Ela já conhece. Vai direto para a câmera.' },
  { k: 'novo', icone: ic.um, t: 'Alguém que nunca fez', a: 'O app explica em três passos, na tela, para ela.' },
  { k: 'sozinho', icone: ic.tripe, t: 'Eu, sozinho', a: 'Celular apoiado, contagem e voz. Sem tocar na tela.' }
];
const NOME_FORA = { nivel: 'nível', altura: 'altura', distancia: 'distância', tremida: 'tremida' };
const MUDA = [
  { k: 'lugar', igual: 'mesmo lugar', outro: 'outro lugar' },
  { k: 'luz', igual: 'mesma luz', outro: 'outra luz' },
  { k: 'roupa', igual: 'mesma roupa', outro: 'outra roupa' }
];

/** O destino `protocolo`: a nova sessão, a sessão pela metade ou o fim. */
export function SessaoDeFotos({ ctx }) {
  const s = ctx.sessaoDeFotos();
  if (!s) return null;
  if (s.passo === 'montagem') return <NovaSessao ctx={ctx} s={s} />;
  const fim = ctx.fimDaSessaoV3();
  if (fim) return <Fim ctx={ctx} fim={fim} />;
  return <PelaMetade ctx={ctx} s={s} />;
}

function NovaSessao({ ctx, s }) {
  const n = ctx.novaSessaoV3();
  const muda = n.muda;
  const troca = k => ctx.setMudaDaSessao(muda.indexOf(k) >= 0 ? muda.filter(x => x !== k) : muda.concat([k]));
  const preparo = () => ctx.abreFolha({ k: 'preparo', itens: s.montagem.itens, ordem: s.montagem.ordem });
  return (
    <>
      <Cabecalho titulo="Nova sessão" nota={'~4 min · ' + n.total + ' fotos'} aoVoltar={ctx.fechaProtocolo} />
      <Secao titulo="Quem vai segurar o celular?">
        <Radios rotulo="Quem vai segurar o celular?">
        {QUEM.map((q, i) => (
          <button key={q.k} class="v3-esc" {...radio(n.quem === q.k, i === 0, QUEM.some(o => o.k === n.quem))}
                  data-a={'quem-' + q.k} onClick={() => ctx.setQuemSegura(q.k)}>
            <span class="v3-esc-o">{q.icone}</span>
            <span class="v3-esc-t"><b>{q.t}</b><span>{q.a}</span></span>
          </button>
        ))}
        </Radios>
      </Secao>
      {n.temAnterior && (
        <Secao titulo="Tudo como da última vez?" nota="toque no que mudou">
          <div class="v3-cond">
            {MUDA.map(m => {
              const mudou = muda.indexOf(m.k) >= 0;
              return (
                <button key={m.k} aria-pressed={mudou ? 'true' : 'false'} data-a={'muda-' + m.k} onClick={() => troca(m.k)}>
                  {mudou ? ic.x : ic.ok}{mudou ? m.outro : m.igual}
                </button>
              );
            })}
          </div>
          <Apoio>
            {muda.length
              ? 'A sessão continua valendo. O que mudou fica escrito nela e aparece ao comparar.'
              : 'Nada mudou: a sessão entra na comparação sem ressalva. A lente o app trava na 1×.'}
          </Apoio>
        </Secao>
      )}
      <ModoLeve ctx={ctx} />
      <Secao titulo="A voz" nota="a três metros, ela é quem guia">
        <Vozes ctx={ctx} />
        {n.voz === 'ouviu?' ? <>
          <Apoio>Afaste-se como na hora das fotos. Você ouviu “Pose 1 de {n.total}”?</Apoio>
          <Acoes>
            <Botao tipo="contorno" data-a="voz-ouvi" onClick={() => ctx.respondeTesteDeVoz(true)}>{ic.ok} Ouvi</Botao>
            <Botao tipo="contorno" data-a="voz-nao" onClick={() => ctx.respondeTesteDeVoz(false)}>Não ouvi</Botao>
          </Acoes>
        </> : n.voz === 'nao' ? <>
          <div class="v3-voz-chk">
            <p><b>1</b>O volume do iPhone, pelos botões do lado (não é o da campainha).</p>
            <p><b>2</b>Fone ou caixa Bluetooth conectados levam a voz para eles.</p>
            <p><b>3</b>Uma ligação em andamento cala a voz do app.</p>
            <p><b>4</b>Se nada resolver, a câmera mostra cada instrução grande na tela, e quem fotografa lê para você.</p>
          </div>
          <Acoes><Botao tipo="contorno" data-a="voz-testa" onClick={ctx.testaVoz}>{ic.som} Testar de novo</Botao></Acoes>
        </> : <>
          {n.voz === 'ok' ? <Apoio>A voz está chegando.</Apoio> : <Apoio>Antes de ir para a marca, confira se a voz chega até lá.</Apoio>}
          <Acoes><Botao tipo="contorno" data-a="voz-testa" onClick={ctx.testaVoz}>{ic.som} Testar a voz</Botao></Acoes>
        </>}
      </Secao>
      <Secao>
        <Acoes>
          {n.quem === 'novo'
            ? <Botao data-a="sessao-passar" onClick={ctx.abrePassosDasFotos}>Passar o celular {ic.seta}</Botao>
            : <Botao data-a="sessao-camera" onClick={ctx.vaiParaACamera}>Abrir a câmera {ic.seta}</Botao>}
        </Acoes>
        <Saida data-a="sessao-preparo" onClick={preparo}>{n.temAnterior ? 'Ver o preparo completo' : 'Primeira sessão: ver o preparo'}</Saida>
      </Secao>
    </>
  );
}

/** O destino `passos`: para quem nunca fotografou, antes da câmera. */
export function PassosDasFotos({ ctx }) {
  const n = ctx.novaSessaoV3();
  if (!n) return null;
  return (
    <>
      <Cabecalho titulo="Para quem vai fotografar" aoVoltar={ctx.fechaPassosDasFotos} />
      <section class="v3-cartao">
        <h1 class="v3-bloco-t m" tabindex="-1">São {n.total} fotos e uns 4 minutos.</h1>
        <p class="v3-bloco-a">Você não precisa saber de nada. A tela diz o que acertar, e a voz fala com quem está sendo fotografado.</p>
      </section>
      <Secao>
        <div class="v3-passos">
          <div><i>1</i><div><b>Sente na cadeira marcada</b><span>Cotovelos apoiados nos joelhos. É isso que deixa o celular parado.</span></div></div>
          <div><i>2</i><div><b>Acerte três coisas, uma vez</b><span>Nível, altura e distância. Cada uma fica verde quando está certa.</span></div></div>
          <div><i>3</i><div><b>Depois, não saia do lugar</b><span>É um toque por foto. Se uma sair torta, o app avisa e você repete.</span></div></div>
        </div>
        <Acoes><Botao data-a="passos-entendi" onClick={ctx.vaiParaACamera}>Entendi {ic.seta}</Botao></Acoes>
      </Secao>
    </>
  );
}

/** A câmera fechou no meio: o que falta, e os dois caminhos para tirar. */
function PelaMetade({ ctx, s }) {
  const feitas = s.pontos.filter(p => p.feita).length;
  return (
    <>
      <Cabecalho titulo="Sessão de hoje" nota={feitas + ' de ' + s.total} aoVoltar={ctx.fechaProtocolo} />
      <Secao>
        <Segmentos total={s.total} feitos={feitas} rotulo={feitas + ' de ' + s.total + ' fotos'} />
        {s.naoGuardada && (
          <Faixa falha acao="Tentar de novo" aoAgir={ctx.tentaFotoDaPose}>{s.naoGuardada.titulo}</Faixa>
        )}
        <Acoes>
          {s.temCamera
            ? <Botao data-a="sessao-camera" onClick={ctx.vaiParaACamera}>{ic.camera} {feitas ? 'Continuar' : 'Abrir a câmera'}</Botao>
            : <label class="v3-btn p">{ic.camera} Tirar: {s.pose.n.toLowerCase()}
                <input type="file" accept="image/*" capture="environment" hidden onChange={e => ctx.tiraFotoDoCorpo(e.currentTarget)} />
              </label>}
        </Acoes>
        {s.temCamera && (
          <label class="v3-saida">Usar a câmera do sistema nesta pose
            <input type="file" accept="image/*" capture="environment" hidden onChange={e => ctx.tiraFotoDoCorpo(e.currentTarget)} />
          </label>
        )}
        <Apoio>A sessão fica salva como está. A câmera do sistema não mostra a foto anterior por cima; a do app, sim.</Apoio>
      </Secao>
      {feitas > 0 && <Secao titulo="As fotos" nota="toque numa para ver ou trocar">
        <div class="v3-grade">
          {s.pontos.filter(p => p.feita).map(p => (
            <button key={p.id} data-a={'metade-foto-' + p.id} aria-label={p.n + '. Ver, trocar de posição ou refazer'} onClick={() => ctx.abreFotoDaSessao(p.id)}>
              <Foto url={p.url} alt={p.n} vazio="buscando…" />
            </button>
          ))}
        </div>
        <Acoes><Botao tipo="contorno" cheio data-a="metade-arrumar" onClick={ctx.abreArrumar}>{ic.troca} Arrumar posições</Botao></Acoes>
      </Secao>}
      <Secao titulo="As poses" nota="toque para escolher">
        <div>
          {s.pontos.map((p, i) => (
            <Linha key={p.id} marca={i + 1} titulo={p.n} quieta={p.feita && !p.atual}
                   apoio={p.naoGuardada ? 'não guardada' : p.feita ? 'feita' : p.adiada ? 'volta no fim' : 'falta'}
                   valor={p.atual ? <Selo tom="agora">agora</Selo> : null}
                   aoTocar={() => ctx.vaiParaPose(p.id)} />
          ))}
        </div>
      </Secao>
    </>
  );
}

function Fim({ ctx, fim }) {
  const vaiComparar = () => { ctx.fechaProtocolo(); ctx.abreComparar(); };
  return (
    <>
      <Bloco cor={fim.fora ? 'atencao' : 'feito'} chave="fim-fotos" medio
             linha0={<><span>sessão de hoje</span>{fim.tempo && <span class="v3-n">{fim.tempo}</span>}</>}
             quando="guardada" titulo={fim.titulo}
             apoio={[
               fim.muda || (fim.noPadrao ? 'Mesmo lugar, mesma luz, mesma roupa, lente 1×.' : null),
               fim.fora ? 'As marcadas saíram fora do padrão: valem, e aparecem com o aviso ao comparar.' : null,
               fim.sugeridas ? (fim.sugeridas === 1 ? 'Uma foto tem alinhamento sugerido' : fim.sugeridas + ' fotos têm alinhamento sugerido') + ': aceite na galeria.' : null
             ].filter(Boolean).join(' ')}>
        <Acoes>
          <Botao data-a="fim-medir" onClick={ctx.medirDepoisDasFotos}>Medir agora</Botao>
          {fim.comparar && <Botao tipo="contorno" data-a="fim-comparar" onClick={vaiComparar}>Comparar</Botao>}
        </Acoes>
        <Saida data-a="fim-fechar" onClick={ctx.fechaProtocolo}>Fechar</Saida>
      </Bloco>
      <Secao titulo={'As ' + fim.fotos.length} nota="toque numa para ver">
        <div class="v3-grade">
          {fim.fotos.map(f => (
            <button key={f.id} data-a={'fim-foto-' + f.id} aria-label={f.n + (f.fora ? ', fora do padrão' : '') + '. Ver, trocar de posição ou refazer'}
                    onClick={() => ctx.abreFotoDaSessao(f.id)}>
              <Foto url={f.url} enq={f.enq} alt={f.n} marca={f.fora} vazio="buscando…" />
            </button>
          ))}
        </div>
        <Acoes><Botao tipo="contorno" cheio data-a="fim-arrumar" onClick={ctx.abreArrumar}>{ic.troca} Arrumar posições</Botao></Acoes>
      </Secao>
      <Secao titulo="A cópia">
        <Apoio>{fim.subida}</Apoio>
        {fim.peso && <Apoio>Peso desta sessão: {fim.peso}.</Apoio>}
        {fim.comparar && <Apoio>{fim.comparar}: a mesma pose, o par mais longo.</Apoio>}
        <Apoio>{fim.proxima}</Apoio>
      </Secao>
    </>
  );
}

/**
 * ARRUMAR POSIÇÕES (02/12/2026; protótipo EnKrBfFKv2xpNksbR1H7LK): toque na
 * foto do lugar errado e depois no lugar certo; as duas trocam. O nome em cada
 * lugar é a pose daquele lugar; vazio, ele recebe a foto e o de origem fica
 * para tirar de novo.
 */
export function ArrumarPosicoes({ ctx }) {
  const arr = ctx.arrumarV3();
  if (!arr) return null;
  return (
    <>
      <Cabecalho titulo="Arrumar posições" aoVoltar={ctx.fechaArrumar} />
      <Secao>
        <div class={'v3-arr-faixa' + (arr.ultima ? ' ok' : '')} role="status">
          {arr.ultima ? ic.ok : ic.troca}
          <span>{arr.ultima
            ? (arr.ultima.troca ? 'Trocadas: ' + arr.ultima.de + ' e ' + arr.ultima.para + '.' : 'Levada para ' + arr.ultima.para + '. ' + arr.ultima.de + ' ficou para tirar de novo.')
            : arr.sel ? 'Agora toque no lugar certo desta foto.' : 'Toque na foto que está no lugar errado, depois no lugar certo. Elas trocam.'}</span>
          {arr.ultima && <button data-a="arrumar-desfaz" onClick={ctx.desfazArrumar}>Desfazer</button>}
          {!arr.ultima && arr.sel && <button data-a="arrumar-cancela" onClick={ctx.cancelaArrumar}>Cancelar</button>}
        </div>
        <div class="v3-arr">
          {arr.poses.map(p => (
            <button key={p.id} class={'v3-arr-l' + (arr.sel === p.id ? ' sel' : arr.sel ? ' alvo' : '') + (p.tem ? '' : ' vazio')}
                    data-a={'arrumar-' + p.id} aria-pressed={arr.sel === p.id ? 'true' : 'false'}
                    aria-label={p.i + '. ' + p.n + (p.tem ? '' : ', sem foto') + (arr.sel === p.id ? ', escolhida' : '')}
                    onClick={() => ctx.tocaNoArrumar(p.id)}>
              {p.tem ? <Foto url={p.url} enq={p.enq} alt="" vazio="buscando…" /> : <span class="v3-arr-vz" />}
              <i class="v3-arr-n">{p.i}</i>
              <span class="v3-arr-t">{p.n}</span>
            </button>
          ))}
        </div>
        <Apoio>A foto leva tudo dela junto: o alinhamento, a lente, o nível e o horário.</Apoio>
        <Acoes><Botao data-a="arrumar-pronto" onClick={ctx.fechaArrumar}>Pronto</Botao></Acoes>
      </Secao>
    </>
  );
}

/** A FOTO DA SESSÃO: grande, com trocar de posição, refazer e apagar. */
export function FolhaFotoDaSessao({ ctx, f }) {
  const x = ctx.fotoDaSessaoV3(f.id);
  if (!x) return null;
  return (
    <Folha titulo={x.i + '. ' + x.n} sub={(x.hora ? 'hoje às ' + x.hora.replace(':', 'h') : '') + (x.fora ? ' · fora do padrão' : '')} aoFechar={() => ctx.fechaFolha()}>
      <div class="v3-foto-grande"><Foto url={x.url} enq={x.enq} alt={x.n} vazio="buscando…" /></div>
      <div class="v3-fora-rev">
        <b>Fora do padrão?</b><small>{x.revista ? 'revisto por você' : 'olhe a foto e marque o que não ficou certo'}</small>
        <div class="v3-cond">
          {x.itensFora.map(i => (
            <button key={i.k} aria-pressed={i.on ? 'true' : 'false'} data-a={'fora-' + i.k} onClick={() => ctx.marcaForaDaFoto(f.id, i.k)}>
              {i.on ? ic.x : ic.ok}{NOME_FORA[i.k] + (i.on ? ': fora' : ': ok')}
            </button>
          ))}
        </div>
      </div>
      <Acoes><Botao data-a="foto-trocar" onClick={() => { ctx.fechaFolha(); ctx.abreFolha({ k: 'qualPose', id: f.id }); }}>{ic.troca} Trocar de posição</Botao></Acoes>
      <Acoes><Botao tipo="contorno" cheio data-a="foto-refazer" onClick={() => { ctx.fechaFolha(); ctx.refazPoseDaSessao(f.id); }}>{ic.camera} Refazer esta pose</Botao></Acoes>
      <Saida data-a="foto-apagar" onClick={() => { ctx.fechaFolha(); ctx.apagaFotoDoCorpo(f.id); }}>Apagar (vai para a lixeira)</Saida>
    </Folha>
  );
}

/** "Esta foto é de qual pose?": se a escolhida tem foto, as duas trocam; vazia, esta vai para lá. */
export function FolhaQualPose({ ctx, f }) {
  const l = ctx.qualPoseV3(f.id);
  if (!l) return null;
  return (
    <Folha titulo="Esta foto é de qual pose?" sub="Se a pose escolhida já tem foto, as duas trocam de lugar. Se está vazia, esta vai para lá, e este lugar fica para tirar de novo."
           aoFechar={() => { ctx.fechaFolha(); if (f.camera) ctx.retomaFalaDaCamera(); }}>
      <div class="v3-qual">
        {l.map(p => (
          <button key={p.id} class="v3-qual-l" data-a={'qual-pose-' + p.id} aria-current={p.atual ? 'true' : undefined}
                  onClick={() => ctx.escolhePoseDaFoto(f.id, p.id)}>
            <span class="v3-qual-m">{p.tem ? <Foto url={p.url} enq={p.enq} alt="" vazio=" " /> : null}</span>
            <span class="t"><b>{p.i}. {p.n}</b><small>{p.atual ? 'onde ela está agora' : p.tem ? 'tem foto: as duas trocam' : 'vazia: ela vai para lá'}</small></span>
          </button>
        ))}
      </div>
    </Folha>
  );
}

/**
 * A VOZ QUE FALA (03/12/2026): as vozes em português do aparelho, da mais
 * natural para a menos; tocar escolhe e já fala a primeira instrução. Sem uma
 * voz "Melhorada" no aparelho, diz onde baixar (é grátis, nos Ajustes do iPhone).
 */
function Vozes({ ctx }) {
  const vs = ctx.vozesV3();
  if (!vs.length) return null;
  const temMelhor = vs.some(v => v.melhor);
  return <>
    <div class="v3-cond v3-vozes" role="radiogroup" aria-label="Voz">
      {vs.map(v => (
        <button key={v.id} role="radio" aria-checked={v.on ? 'true' : 'false'} aria-pressed={v.on ? 'true' : 'false'} data-a="voz-escolhe"
                onClick={() => ctx.escolheVoz(v.id)}>{v.n}{v.melhor ? ' · natural' : ''}</button>
      ))}
    </div>
    {!temMelhor && <Apoio>Para uma voz bem mais natural, nos Ajustes do iPhone: Acessibilidade, Conteúdo Falado, Vozes, Português (Brasil). Baixe “Luciana (Melhorada)” ou “Felipe (Melhorada)”, volte e escolha aqui.</Apoio>}
  </>;
}

/** A chave do modo leve na nova sessão: ligar, ou desligar e tentar a câmera completa. */
function ModoLeve({ ctx }) {
  const m = ctx.modoLeveV3();
  return (
    <Secao titulo="A câmera">
      <Chave titulo="Modo leve" ligada={m.ligado} data-a="modo-leve"
             apoio={m.ligado ? 'Tela e detecção mais devagar, para celular que trava. A foto sai na qualidade cheia.'
               : m.nunca ? 'Desligado por você: não liga sozinho, nem se travar.'
               : 'Liga sozinho se o celular ficar no limite.'}
             aoMudar={on => (on ? ctx.ligaModoLeve() : ctx.desligaModoLeve())} />
    </Secao>
  );
}

/** A folha do preparo: o que fica igual entre uma sessão e outra. */
export function FolhaPreparo({ ctx, f }) {
  return (
    <Folha titulo="O preparo" sub="O que fica igual de uma sessão para outra. É isso que torna duas datas comparáveis." aoFechar={() => ctx.fechaFolha()}>
      <div class="v3-preparo">
        {(f.itens || []).map(it => (
          <div key={it.k}><b>{it.rotulo} <em>· {it.valor}</em></b><p>{it.nota}</p></div>
        ))}
      </div>
      {f.ordem && <Apoio>A ordem das poses: {f.ordem}.</Apoio>}
      <Acoes><Botao onClick={() => ctx.fechaFolha()}>Entendi</Botao></Acoes>
    </Folha>
  );
}
