// A CAIXA DE PROPOSTAS (H2/H3; protótipo FBzFae3KG6746yTThVMwzF, aprovado em
// 02/12/2026): o cartão do Hoje e do Plano, a capa da proposta (quem propõe, o
// porquê, o impacto por treino) e a folha de recusar. Decidir é a tela de
// revisão de sempre (`RevisaoV3`), aberta já lida e presa à proposta.
// Dados: `ctx.propostaNoHojeV3`, `ctx.propostaNoPlanoV3`, `ctx.propostaV3`.

import { useState } from 'preact/hooks';
import { ic } from '../icones.jsx';
import { Acoes, Botao, Cabecalho, Caixa, Fichas, Folha, Saida } from '../base.jsx';

const sinal = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
const series = n => sinal(n) + (Math.abs(n) === 1 ? ' série' : ' séries');

/** O cartão: no Hoje (abaixo do bloco do momento) e no topo do Plano. */
export function CartaoDaProposta({ ctx, c, noPlano }) {
  if (!c) return null;
  return (
    <section class="v3-prop-c" data-a="proposta-cartao" aria-label="Proposta do treinador">
      <p class="q"><span class="v3-prop-av" aria-hidden="true">T</span><b>Treinador</b> · proposta de {c.quando}
        {noPlano && c.idade >= 7 && <span class="v3-prop-idade"> · há {c.idade} dias</span>}</p>
      {c.porque && <p class="v3-prop-porque">“{c.porque}”</p>}
      {c.treinos.length > 0 && <p class="v3-prop-t">Mexe em {c.treinos.join(', ')}{c.mexeHoje ? <> · <b>inclui o treino de hoje</b></> : null}</p>}
      <Acoes><Botao tipo="contorno" cheio data-a="proposta-abre" onClick={() => ctx.abreProposta(c.id)}>Ver a proposta {ic.seta}</Botao></Acoes>
    </section>
  );
}

/** As propostas já decididas (o Plano): a situação, o porquê e o recado. */
export function PropostasAntigas({ ctx }) {
  const l = ctx.propostasAntigasV3();
  if (!l.length) return null;
  return (
    <div class="v3-prop-hist" data-a="proposta-historico">
      {l.map(p => (
        <div class="v3-prop-hi" key={p.id}>
          <p class="t1"><span>{p.quando}</span><span class={'v3-prop-sit ' + p.situacao}>{p.selo}</span></p>
          {p.porque && <p class="s">{p.porque}</p>}
          {p.recado && <q>{p.recado}</q>}
        </div>
      ))}
    </div>
  );
}

/** A CAPA: o porquê primeiro, depois o impacto em séries e minutos, e os treinos. */
export function PropostaV3({ ctx }) {
  const p = ctx.propostaV3();
  if (!p) return null;
  const imp = p.impacto;
  return (
    <>
      <Cabecalho titulo="" aoVoltar={ctx.fechaProposta} />
      <div class="v3-dec-topo">
        <p class="q v3-prop-quem"><span class="v3-prop-av" aria-hidden="true">T</span><b>Treinador</b> · proposta de {p.quando}</p>
        <h1 tabindex="-1">{p.titulo}</h1>
      </div>
      <div class="v3-pad">
        {p.porque && <blockquote class="v3-prop-cit"><p>{p.porque}</p><small>o porquê, nas palavras do treinador</small></blockquote>}
        {imp.treinos.length > 0 && <>
          <div class="v3-prop-imp" role="list" aria-label="O que muda em cada treino">
            {imp.treinos.map(t => (
              <div role="listitem" key={t.k}><b>{t.k}</b>
                <span>{t.novo ? 'treino novo' : t.series ? series(t.series) : 'mesmas séries'}</span>
                <small>{t.min ? sinal(t.min) + ' min' : 'mesmo tempo'}</small></div>
            ))}
          </div>
          <p class="v3-prop-sem"><span>Na semana <small>(minutos estimados)</small></span><b>{series(imp.semana.series)} · {sinal(imp.semana.min)} min</b></p>
        </>}
        {p.mudou
          ? <Caixa tom="atencao" data-a="proposta-mudou" titulo="Você mexeu no programa depois que o treinador escreveu."
                   nota="Na próxima tela, o que ele muda sobre algo que você mudou aparece marcado, para você escolher." />
          : p.aberta && <p class="v3-prop-ok">{ic.ok}<span>Feita sobre o programa de agora. Nada conflita.</span></p>}
        {p.naSessao && p.aberta && <Caixa tom="atencao" titulo={'O treino ' + p.naSessao + ' está aberto agora.'}
                                          nota="Dá para ver as mudanças; aplicar o que mexe nele espera o fim do treino." />}
        {!p.aberta && <Caixa titulo={'Esta proposta está ' + p.selo + '.'} nota={p.resposta && p.resposta.recado ? 'Seu recado: “' + p.resposta.recado + '”' : undefined} />}
      </div>
      {p.aberta && (
        <div class="v3-dec-fim">
          <Botao data-a="proposta-decide" onClick={ctx.decideProposta}>Ver as mudanças</Botao>
          <div class="v3-saidas">
            <Saida data-a="proposta-recusa" onClick={ctx.recusaProposta}>Recusar a proposta</Saida>
            <Saida data-a="proposta-depois" onClick={ctx.fechaProposta}>Decidir depois</Saida>
          </div>
        </div>
      )}
    </>
  );
}

const MOTIVOS = [
  { k: 'O treino fica longo demais', t: 'Fica longo demais' },
  { k: 'Não concordo com a troca', t: 'Não concordo com a troca' },
  { k: 'Agora não é o momento', t: 'Agora não' },
  { k: 'Outro motivo', t: 'Outro' }
];

/** RECUSAR: um motivo em um toque e um recado opcional. Os dois vão ao treinador como dado. */
export function FolhaRecusaProposta({ ctx, f }) {
  const [motivo, setMotivo] = useState(f.motivo || null);
  const [recado, setRecado] = useState(f.recado || '');
  return (
    <Folha titulo="Recusar a proposta?" sub="O programa não muda. O treinador vê o motivo e o recado na próxima conversa." aoFechar={() => ctx.fechaFolha()}>
      <Fichas rotulo="Motivo" prefixo="recusa-" opcoes={MOTIVOS.map(m => ({ k: m.k, t: m.t, on: motivo === m.k }))} aoTocar={k => setMotivo(motivo === k ? null : k)} />
      <label class="v3-rotulo" for="recusa-recado">Recado (opcional)</label>
      <textarea id="recusa-recado" class="v3-campo v3-texto v3-prop-recado" rows={3} maxLength={1000} value={recado}
                placeholder="Ex.: prefiro manter o SC como está até o fim do mês" onInput={ev => setRecado(ev.currentTarget.value)} />
      <Acoes><Botao data-a="recusa-ok" onClick={() => ctx.confirmaRecusa({ id: f.id, motivo, recado })}>Recusar</Botao>
        <Botao tipo="contorno" data-a="recusa-cancela" onClick={() => ctx.fechaFolha()}>Voltar</Botao></Acoes>
    </Folha>
  );
}
