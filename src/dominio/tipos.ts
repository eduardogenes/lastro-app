// Os tipos do domínio.
//
// Até aqui o formato do estado só existia escrito em docs/ARQUITETURA.md e na
// cabeça de quem escreveu. Isso é um problema específico deste app: há uma
// cadeia de migrações, os campos entram sempre como opcionais, e um backup de
// qualquer versão anterior chega pelo mesmo caminho que o disco. É exatamente o
// lugar onde um contrato só documentado se solta do código sem ninguém ver.

import type { Cadencia } from './dia';
import type { Ajuste, LeituraDeGordura } from './corpo';
import type { Alimento, DiaComida, DiaComidaHist, Refeicao } from './nutricao/tipos';
import type { Modulos } from './modulos';

/** Os seis tipos de carregamento. O app rotula, nunca converte. */
export type TipoCarga = 'pino' | 'lado' | 'barra' | 'halter' | 'halter1' | 'corpo' | 'assist';

/**
 * A grandeza em que um movimento se mede. Quatro, e não há quinta.
 *
 * Nasceu como `u: 'seg'`, que era o único escape do par [carga, repetições] —
 * e escape de um valor só não é modelo. Aula de box mede em metro (corrida,
 * sled, farmer), em caloria (bike, remo, ski), em repetição (wall ball, burpee,
 * box jump) e em segundo (prancha, EMOM). `'seg'` continua valendo e querendo
 * dizer o mesmo: é a generalização do precedente, não a substituição dele.
 *
 * **Caloria não converte para metro, e a tentação de normalizar é o erro.** A
 * relação potência→caloria é aproximadamente linear e potência→ritmo é
 * inversa-cúbica: qualquer fator fixo está errado para todo mundo que não tenha
 * a potência que serviu de referência. "1000 m de remo" e "20 cal de remo" são
 * duas séries históricas diferentes, e ficam separadas para sempre.
 */
export type Unidade = 'seg' | 'm' | 'cal' | 'rep';

/** Letra do treino na rotação. */
export type Dia = string;

/** id derivado do nome do exercício por slugEx. É a chave do histórico. */
export type IdEx = string;

/** O que um exercício É — vem do catálogo, não da prescrição. */
export interface Exercicio {
  /** nome como aparece na tela */
  n: string;
  /** tipo de carregamento do equipamento */
  car: TipoCarga;
  /** grupo muscular ao qual a série é atribuída */
  g: string;
  /** 1 se é composto grande (governa o descanso padrão) */
  c: 0 | 1;
  /** dica de execução, na voz do treinador */
  cue?: string;
  /** como segurar — ou onde pôr o pé, quando a decisão é do pé.
   *  Ausente de propósito onde resumir seria pior que calar. */
  peg?: string;
  /** 1 quando `peg` fala de posição do pé, não da mão */
  pegPe?: 1;
  /**
   * A grandeza PADRÃO do movimento, quando ele não se mede em repetição com
   * carga. Ausente = série de musculação, que é o caso da esmagadora maioria
   * do catálogo.
   *
   * É padrão e não verdade: o mesmo remo é 500 m num sábado e 15 cal no outro,
   * e quem decide é a lousa do box. Por isso o slot e o registro carregam a
   * sua própria — esta aqui só diz com o que o campo nasce preenchido.
   */
  u?: Unidade;
  /** quanto de `u` o movimento costuma pedir; é o valor com que o campo nasce */
  q?: number;
  /** verdadeiro quando o exercício saiu do catálogo mas tem histórico */
  sumido?: 1;
  /** cadastrado por ele, não veio do código */
  meu?: 1;
  /** entrou no catálogo por ser substituto de outro, não por prescrição direta */
  sub?: 1;
  /** arquivado pela migração 2→3: saiu do programa mas tem histórico */
  arq?: 1;
}

/** Um apelido: o exercício a que um nome leva, e quando isso foi decidido. */
export interface Apelido {
  id: IdEx;
  m: number;
  /** o nome como o treinador escreveu (a chave é o `slugEx` dele) */
  n?: string;
}

/** Como um exercício está PRESCRITO hoje, naquela posição do treino. */
export interface Slot {
  id: IdEx;
  /** séries */
  s: number;
  /** faixa de repetições, como '6–10' */
  r: string;
  /** descanso em segundos */
  d: number;
  /** repetições na reserva alvo, como '1–2'; ausente nos slots anteriores à revisão de 2026 */
  rir?: string;
  /**
   * A grandeza deste movimento HOJE, quando não é repetição com carga.
   *
   * Mora no slot e não só no catálogo porque é a lousa que decide: o box passa
   * 500 m de remo num sábado e 15 cal no outro, e as duas coisas não se
   * comparam. Ausente = o padrão do exercício.
   */
  u?: Unidade;
  /**
   * Quanto foi prescrito de `u` em cada passada: 500 (metros), 15 (calorias),
   * 20 (repetições), 60 (segundos).
   *
   * É prescrição, não resultado — o resultado é a série. Fica separado de `r`
   * porque `r` é texto para ler ('6–10') e este é número para dividir: sem ele
   * não há ritmo, e sem ritmo 500 m e 1000 m caem no mesmo histórico como se
   * fossem a mesma coisa.
   */
  q?: number;
  /** quando entrou nesta posição; 0 = veio do treinador e não conta na regra das 6 a 8 semanas */
  desde: number;
  /** 1 quando é bi-set com o exercício seguinte */
  bi?: 0 | 1;
  /** 'lado' ou 'perna' quando a faixa é de cada lado ("3 × 8–12 por perna"); vem da revisão em texto */
  lado?: 'lado' | 'perna';
  /** 1 quando o slot é resultado de um mod do dia */
  mod?: 0 | 1;
  /** id original da posição, mesmo depois de uma troca */
  orig?: IdEx;
}

/** Slot resolvido contra o catálogo: o que a tela consome. */
export type SlotResolvido = Slot & Exercicio;

/** Um treino da rotação. */
export interface Treino<E = Slot> {
  name: string;
  tag: string;
  ex: E[];
  /**
   * 1 quando o conteúdo do dia se decide NO dia.
   *
   * O sábado é aula de box: quem programa é o box, e nunca se sabe de véspera.
   * Um dia aberto nasce sem exercício, e o que entra nele não é uma emenda à
   * prescrição — é o próprio dia. Daí as duas consequências: não há pendência
   * (nada foi prescrito) e não há promoção no fim (não há conteúdo permanente
   * para o que foi feito virar).
   */
  aberto?: 1;
}

/**
 * Uma série registrada: [carga, resultado, RIR].
 *
 * ---- O que é o segundo número ----
 *
 * Ele é `repetições` na série de musculação, e continua sendo. Onde há
 * `Unidade`, ele é o RESULTADO daquela passada, e a unidade diz qual:
 *
 * | `u` | o que foi prescrito (`q`) | o que a série guarda |
 * |---|---|---|
 * | `m` · `cal` | 500 m, 15 cal | **segundos** — a distância é fixa, o relógio é o que melhora |
 * | `rep` · `seg` | 20 reps, 60 s | **quanto saiu** — a janela é fixa, a quantidade é o que melhora |
 *
 * Daí sai a direção, e ela é propriedade da UNIDADE, nunca do exercício: em
 * `m` e `cal` menos é melhor, em `rep` e `seg` mais é melhor. Foi por não ter
 * essa distinção que 5×500 m de remo apareciam como `+423%` em ácido contra um
 * 500 m sozinho — o app somava segundos e comemorava ficar mais lento.
 *
 * O RIR é a terceira posição e é opcional — série antiga tem só dois números, e
 * continua válida. Quem lê carga e repetição indexa [0] e [1] e não precisa
 * saber que existe um terceiro.
 *
 * Ele mora AQUI, e não numa marca por exercício, porque é por série que a
 * informação existe: a primeira a 2 da falha e a última a 0 é uma sessão
 * diferente de três séries a 1, e as duas somariam o mesmo volume.
 */
export type Serie = [number, number, number?] | null;

/** Uma entrada de histórico, indexada pelo id do exercício. */
export interface Log {
  /** instante */
  t: number;
  /** id da sessão */
  sid: number;
  sets: Serie[];
  /** posição de origem, quando difere da chave (houve troca) */
  sl?: IdEx;
  /**
   * A grandeza com que ESTE registro foi feito.
   *
   * Carimbada na projeção, e não lida do catálogo na hora de mostrar, porque o
   * catálogo muda e o registro não pode mudar com ele. Já era assim quando só
   * existia `'seg'`, e é o que a generalização aproveita.
   */
  u?: Unidade;
  /** quanto foi prescrito de `u` em cada passada, no dia em que isto foi feito */
  q?: number;
  /** quando este registro foi alterado pela última vez; a fusão o usa para decidir */
  m?: number;
  obs?: string;
  dor?: string[];
  /**
   * LEGADO do plano 5: o RIR da última série, como '1' ou '0–1', um por
   * exercício. A migração 5→6 o move para a terceira posição da série. Fica
   * declarado porque a migração precisa lê-lo.
   */
  rir?: string;
  /** feito em deload */
  dl?: 0 | 1;
  /**
   * REGISTRADO DEPOIS: a pessoa treinou, não anotou na hora e pôs em dia
   * depois ("Já fiz mais do que anotei", "Já treinei e não anotei"). As séries
   * entraram com a carga e as repetições da última vez, corrigidas ou não.
   *
   * Conta como qualquer outra série, inclusive para a sugestão de subir carga
   * (decisão do dono, 16/11/2026). A marca existe para quem lê o histórico,
   * os agentes inclusive, saber que aqueles números são declarados depois e
   * não anotados série a série.
   */
  dp?: 1;
  /** feito com aproximação */
  aq?: 0 | 1;
}

/** Presença: uma entrada por sessão. */
export interface Sessao {
  day: Dia;
  t: number;
  sid: number;
  /** duração líquida, sem as pausas */
  dur: number;
  /** como começou */
  ini?: 'manual' | 'auto';
  /** como terminou */
  fim?: 'manual' | 'auto';
  pausado?: number;
  pulados?: number[];
  /** exercícios feitos MESMO ASSIM com dor repetida — a escolha fica no dia (§7.4) */
  dorMesmoAssim?: string[];
  /** 1 para a hora exata. Com apenas o turno, t serve para ordenar a sessão. */
  hora?: 0 | 1 | 'turno';
  dl?: 0 | 1;
  retro?: 0 | 1;
  /** o que mudou no dia, tenha virado permanente ou não */
  mods?: string[];
  /** sessão avulsa, fora do plano */
  livre?: 0 | 1;
  grupos?: string[];
  nome?: string;
  obs?: string;
  /** a foto da lousa da aula, que vira a nota dela (os bytes ficam no cache) */
  lousa?: { d: string; v: number; ext: string };
  /**
   * O programa em que ela foi feita (`S.programas`). Ausente nas antigas e nas
   * que o build 13 grava: aí vale o programa ativo naquele instante
   * (`dominio/programas.ts`, `programaDaSessao`).
   */
  prog?: string;
  /** quando foi alterada pela última vez */
  m?: number;
}

/** Mudança do dia, guardada como intenção e não como cópia do treino. */
export type Mod =
  | { k: 'troca'; slot: IdEx; por: IdEx }
  | { k: 'sets'; slot: IdEx; de: number; para: number }
  | { k: 'reps'; slot: IdEx; de: string; para: string }
  | { k: 'desc'; slot: IdEx; de: number; para: number }
  | { k: 'rm'; slot: IdEx }
  | { k: 'mover'; slot: IdEx; de: number; para: number }
  | { k: 'med'; slot: IdEx; u?: Unidade; q?: number }
  | { k: 'add'; id: IdEx; s: number; r: string; d: number; pos: number; n?: 0 | 1;
      u?: Unidade; q?: number };

export interface Mods {
  day: Dia;
  t: number;
  list: Mod[];
}

/** Sessão em andamento. */
export interface SessaoAberta {
  day: Dia;
  inicio: number;
  ultima: number;
  sid: number;
  manual?: boolean;
  retro?: boolean;
  pausadoEm?: number | null;
  pausas?: Array<{ de: number; ate?: number }>;
  pulados?: number[];
  /** exercícios que ele decidiu fazer mesmo com dor repetida, nesta sessão */
  dorMesmoAssim?: string[];
}

/** Uma decisão registrada sobre o programa. */
export interface EntradaProgLog {
  t: number;
  day: Dia;
  txt: string;
  motivo?: string;
  /** Texto colado neste aparelho antes da primeira fusão com uma conta. */
  textoRevisao?: string;
  /** o programa a que a decisão pertence; ausente = o ativo naquele instante */
  p?: string;
  /** quando foi alterada pela última vez */
  m?: number;
}

/**
 * Uma decisão de programa que ficou esperando.
 *
 * É COLEÇÃO, e não um documento só (ver `Estado.promoPendente`). A chave natural
 * é o `sid` da sessão: uma sessão produz uma pergunta, e `sid` já é a identidade
 * de uma sessão neste repositório — é o que `chaveDeSessao` usa, sozinho. Nasce
 * no começo da sessão e nunca é reatribuído.
 *
 * Não é `day + sid`, embora `day` esteja aqui: `day` é editável no meio do
 * treino ("trocar de dia no meio do treino não perde nem sobrescreve"), e uma
 * chave composta faria a MESMA pergunta fundir como duas entradas se os dois
 * aparelhos tivessem registrado letras diferentes para a mesma sessão. Ele
 * responderia duas vezes.
 *
 * **Não há campo de vencimento**, e isto é resposta do dono, não omissão: a
 * mudança vence *por posição* — quando aquele treino voltar na sequência —, e
 * isso "sai de graça do modelo; nenhum carimbo novo no dado". O que ela vira ao
 * vencer ("só daquele dia") é o estado em que a mudança já está, porque nunca
 * foi promovida ao oficial: não há o que gravar.
 */
export interface PromoPendente {
  /**
   * A sessão de onde a pergunta veio. A chave natural da coleção.
   *
   * Opcional só por causa do dado anterior ao plano 10, que não tinha o campo —
   * a migração 9→10 preenche com `t`. Entrada nova sempre traz o `sid`.
   */
  sid?: number;
  day: Dia;
  /** quando a sessão fechou, para a tela poder dizer de que treino se trata */
  t: number;
  mods: Mod[];
  /** cada mudança já em português, como a tela mostra */
  resumoMods: string[];
  /** quando foi alterada pela última vez; a fusão a usa para desempatar */
  m?: number;
}

/**
 * O ajuste fino de uma foto: um giro pequeno e um recorte.
 *
 * NÃO DESTRUTIVO por decisão: isto é dado, não pixel. Os bytes no cache e no
 * bucket nunca são reescritos — o ajuste é aplicado na hora de desenhar.
 *
 * Três coisas caem dessa escolha, e as três importam:
 * editar é de graça e funciona sem rede, porque não há byte para subir;
 * reeditar não acumula perda de recompressão, e uma foto de acompanhamento é
 * reeditada justamente quando a série cresce e o enquadramento antigo passa a
 * destoar; e desfazer é voltar para a identidade, sempre.
 */
export interface Enquadramento {
  /** giro em graus, positivo horário. Pequeno: endireitar, não recompor. */
  r: number;
  /** zoom; 1 = a foto inteira. Nunca abaixo do que o giro exige. */
  z: number;
  /** centro do recorte, em fração da foto. 0,5/0,5 é o centro dela. */
  cx: number;
  cy: number;
  /** quando o ajuste mudou. É o que a fusão compara quando `v` empata. */
  m: number;
  /**
   * Sugerido pelo app com os pontos do corpo da foto (`alinhamentoAutomatico`,
   * em dominio/deteccao.ts) e aceito pelo dono, e não feito à mão. Ajustar à
   * mão grava sem a marca; "Original" desfaz como qualquer ajuste.
   */
  auto?: 1;
}

/** A referência de uma foto: quando foi tirada e em que formato ela ficou. */
export interface FotoRef {
  /** instante da captura; serve de versão na fusão e de quebra-cache na tela */
  v: number;
  /** 'webp' ou 'jpeg' — o Safari antigo não codifica webp no canvas */
  ext: string;
  /**
   * Quando a foto voltou da lixeira (só nas fotos do corpo). A lápide da foto
   * apagada é mais nova que `v`; a fusão compara com o maior dos dois
   * (`vivaDesde`, dominio/lixeira.ts).
   */
  r?: number;
  /** o enquadramento ajustado, quando existe. Ausente = "a foto como saiu". */
  enq?: Enquadramento;
  /**
   * O ALINHAMENTO SUGERIDO pelo app, com os pontos do corpo no disparo
   * (`alinhamentoAutomatico`), ainda não aceito. O dono decidiu em 17/11/2026
   * que o app sugere e ele aceita: aceitar vira `enq` (com `auto`); ajustar à
   * mão ou dispensar apaga a sugestão.
   */
  sug?: Enquadramento;
  /**
   * Como a foto de corpo foi capturada: pela câmera de dentro do app ou pela do
   * sistema, e o tamanho que o navegador DISSE que a fonte tinha.
   *
   * Diagnóstico, nascido em 03/11: o vídeo do iPhone às vezes se anunciava
   * deitado com o celular em pé, e as fotos saíam cortadas. Com isto gravado,
   * os dados mostram se o defeito voltou, sem ninguém precisar testar à mão.
   * Ausente nas fotos anteriores e nas de aparelho.
   */
  cap?: Captura;
  /**
   * Quando a pessoa revisou à mão o "fora do padrão" desta foto (02/12/2026):
   * ela olha a foto depois e diz o que estava ou não certo. É o carimbo que a
   * fusão usa para levar a revisão ao outro aparelho, sem mudar a versão.
   */
  foraM?: number;
  /**
   * O ORIGINAL da foto, quando a câmera do app tirou uma foto de verdade
   * (`takePhoto`, desde 04/11): o JPEG como o iPhone entregou, na resolução
   * cheia do sensor, sem recomprimir. Mora num arquivo à parte, com a versão
   * no nome (`<pose>.orig.<v>.<ext>`), e só no bucket: sobe na reconciliação e
   * sai do aparelho quando o servidor confirma. A tela continua na cópia de
   * 1440 px; o original é para a avaliação (`recomendacoes-quem-fotografa.md`,
   * F27). Ausente nas fotos do quadro do vídeo e nas tiradas sem conta.
   */
  orig?: { ext: string; l: number; a: number };
}

/**
 * O registro da captura de uma foto de corpo. Só `via`, `l` e `a` existem desde
 * 03/11; o resto entrou em 04/11 e falta nas fotos de antes.
 *
 * A lente e o nível vieram da auditoria das fotos pelo agente de avaliação
 * física: a comparação mede a câmera quando a lente ou a inclinação mudam entre
 * sessões, e nenhuma das duas dá para recuperar olhando a foto depois.
 */
export interface Captura {
  via: 'app' | 'sistema';
  l: number;
  a: number;
  /**
   * Na câmera do app, de onde vieram os pixels (desde 04/11): `foto`, a foto de
   * verdade do `takePhoto`, ou `quadro`, um quadro do vídeo — a reserva quando
   * a foto falha, sai deitada ou fora de 3:4.
   */
  origem?: 'foto' | 'quadro';
  /** o nome da lente: o rótulo da câmera (app) ou o LensModel do EXIF (sistema) */
  lente?: string;
  /** a distância focal equivalente em 35 mm, do EXIF: 26 é a 1×, 52 a 2× */
  mm?: number;
  /** o zoom que a câmera do app informou, quando informou */
  zoom?: number;
  /** a inclinação do celular no disparo, em graus: de lado, e para a frente ou para trás */
  nivel?: { lado: number; frente: number };
  /**
   * Quem disparou (desde 04/11): outra pessoa com o celular, ou a própria
   * pessoa com ele apoiado. Só na câmera do app, que é onde o modo existe.
   */
  modo?: QuemTira;
  /**
   * O quanto o celular girava, em graus por segundo, pelo giroscópio: no toque,
   * e o maior valor do segundo antes dele. O primeiro diz se a foto pode ter
   * tremido; o segundo, se o celular estava apoiado ou na mão. Gravados como
   * número, e não como rótulo, para o corte poder mudar depois.
   */
  mov?: { toque: number; seg: number };
  /**
   * FORA DO PADRÃO: o que não estava certo quando esta foto foi tirada, porque
   * quem fotografou escolheu "Tirar mesmo assim" ou "Guardar assim", e
   * `tremida` quando o giroscópio viu o celular girando no toque (as regras
   * em `src/dominio/captura.ts`). Ausente = a foto saiu no padrão (ou é de
   * antes desta marca existir).
   *
   * É por foto, e não por sessão, porque o ajuste é por foto: a primeira pode
   * sair torta e a segunda não. A sessão está fora do padrão quando alguma das
   * fotos dela está.
   */
  fora?: Array<'nivel' | 'altura' | 'distancia' | 'tremida'>;
  /**
   * A DETECÇÃO DO CORPO no disparo (visual novo): se ela estava ativa, medindo
   * altura e distância sozinha, e a quantos quadros por segundo. `ativa: false`
   * é o caminho de reserva (as linhas conferidas a olho). Ausente = foto de
   * antes da detecção, ou da câmera do sistema. É o dado que diz, sem ninguém
   * testar à mão, se a detecção funciona no aparelho.
   */
  det?: { ativa: boolean; qps: number };
}

/**
 * Quem tira as fotos do corpo. O padrão é `alguem`: na vida real, outra pessoa
 * segura o celular (04/11). `sozinho` é o celular apoiado e a contagem.
 */
export type QuemTira = 'alguem' | 'sozinho';

/** id de uma pose do protocolo, derivado do nome uma vez só. */
export type PoseId = string;

/** Uma pose do protocolo de fotos: o que ela é e como se executa. */
export interface Pose {
  id: PoseId;
  /** nome como aparece na tela */
  n: string;
  /** a que pergunta a foto responde */
  bloco: 'referência' | 'músculo' | 'postura';
  /** rotação do corpo em relação à câmera */
  giro: 0 | 90 | 180 | 270;
  /** resumo curto da posição dos braços, para o cabeçalho */
  bracos: string;
  /** execução, uma instrução por linha */
  como: string[];
  /**
   * O que a voz diz depois do nome da pose: ele está a três metros e não lê a
   * tela. Curto (no máximo uns 8 s falado) e no imperativo. Sem ele, a voz lê a
   * primeira linha de `como`.
   */
  voz?: string;
  /**
   * O que quem fotografa confere antes do toque e de novo na miniatura: no
   * máximo dois itens, separados por " · ". É tela, nunca voz — a pessoa
   * fotografada ouviria "confira os pés" e baixaria a cabeça para olhar.
   */
  confira?: string;
  revela: string;
  erro: string;
}

/**
 * Uma sessão de fotos. A chave natural é a DATA — duas sessões no mesmo dia não
 * existem no protocolo, e usar a data faz a fusão convergir sem sorteio.
 *
 * `fotos` guarda só a REFERÊNCIA de cada pose, nunca os bytes: eles moram no
 * Cache Storage e replicam pelo bucket, pela mesma razão que já vale para a
 * foto do aparelho.
 */
export interface SessaoFoto {
  /** 'AAAA-MM-DD' local */
  d: string;
  /** instante da primeira foto */
  t: number;
  fotos: Record<PoseId, FotoRef>;
  /** a nota que explica, três meses depois, o mês fora da curva */
  obs?: string;
  /**
   * O que mudou em relação à sessão anterior, dito por quem fotografou antes
   * da primeira foto ("tudo como da última vez?"). Ausente = nada mudou, ou
   * sessão de antes desta pergunta existir.
   *
   * A sessão continua valendo: a ressalva é procedência, e aparece onde ela é
   * comparada. A lente não está aqui porque não pode mudar: a câmera do app
   * trava na 1× (`docs/fotos/01-captura.md`).
   */
  muda?: Array<'luz' | 'roupa' | 'lugar'>;
  /**
   * As vezes em que a câmera CAIU no meio desta sessão (a página derrubada
   * pelo iOS, 02/12/2026): quando, em que pose e com quantas fotos feitas. É
   * diagnóstico, para saber nos dados se o aparelho aguenta a sessão.
   */
  quedas?: Array<{ em: number; pose: PoseId; feitas: number }>;
  /** quando foi alterada pela última vez; a fusão a usa para decidir */
  m?: number;
}

/** Uma foto do corpo na lixeira. */
export interface ItemDaLixeira {
  /** a sessão de onde ela saiu ('AAAA-MM-DD') */
  d: string;
  pose: PoseId;
  /** a referência como estava na sessão: versão, formato, original, ajuste */
  ref: FotoRef;
  /** quando foi para a lixeira */
  em: number;
  /** apagada pelo dedo, ou substituída por outra foto da mesma pose */
  porque: 'apagada' | 'refeita';
  /**
   * Os bytes não couberam no endereço da lixeira quando ela foi apagada (sem
   * cópia no aparelho e sem rede): eles continuam no endereço da foto viva, e
   * restaurar busca lá. Raro.
   */
  noLugar?: 1;
}

/** Uma marca corporal. */
export interface Marca {
  t: number; v: number;
  /** alterada em */
  m?: number;
  /**
   * COMO ELE MEDIU, em texto dele — só nas medidas com fita.
   *
   * A fita erra de posicionamento mais do que a balança varia de água (F43), e
   * repetir o ponto vale mais que o número. A primeira medida de um ponto guarda
   * onde ele passou a fita, e o texto volta como lembrete nas seguintes (Direção
   * D, `corpo.html`).
   *
   * É ATRIBUTO da marca, e não campo novo no topo do estado, de propósito: a
   * fusão (`uneLista`) e a cópia de segurança (`corpoDoBackup`) já carregam o
   * objeto inteiro de cada marca, então o texto viaja e morre com a lápide dela
   * sem abrir nenhum portão. Um campo de topo seria mais um nome a lembrar na
   * lista branca da restauração — que é exatamente o defeito F251.
   */
  onde?: string;
  /**
   * Quantas leituras da fita deram este valor (a média delas). `1` é "guardar
   * só esta": a segunda leitura foi pedida e a pessoa escolheu não fazer, e a
   * medida fica marcada como menos confiável. Ausente nas medidas de antes de
   * a segunda leitura ser obrigatória, e nas que não são de fita.
   */
  n?: number;
  /**
   * A hora não foi informada (leitura de um dia passado sem hora): o instante
   * é o meio-dia daquele dia só para ordenar, e nenhuma tela nem o espelho
   * mostra essa hora. Mesmo motivo de `Cardio.semHora` (F270).
   */
  semHora?: 1;
}

/**
 * Qual série de medida do corpo. Uma chave por grandeza, e cada uma é uma
 * coleção independente, com data própria.
 *
 * `peso` é a **pesagem da manhã**, na balança do banheiro. `bioPeso` é o peso
 * que a balança de bioimpedância leu, e os dois convivem de propósito: são
 * dois aparelhos, em horas diferentes, e nenhum dos dois é a correção do
 * outro. Unificá-los faria o app inventar uma medida que ninguém fez — e é
 * `peso` que alimenta a média semanal e o ritmo da regra do nutricionista
 * (`src/dominio/corpo.ts`), que não pode mudar de fonte.
 *
 * As cinco `bio*` saem da mesma leitura, mas ficam separadas e não num
 * registro composto, porque a fusão une por chave natural: duas chaves
 * independentes somam, e um registro composto de cinco campos obrigaria
 * vencedor-leva-tudo dentro dele.
 */
export type QualMarca =
  | 'peso' | 'cintura'
  | 'bioPeso' | 'bioMusculo' | 'bioGordura' | 'bioGorduraPct' | 'bioAgua'
  | 'braco' | 'coxa' | 'panturrilha' | 'peito' | 'quadril'
  | 'dobraAbdominal' | 'dobraSuprailiaca' | 'dobraCoxa';

/** As séries de medida do corpo. A forma de `S.body`. */
export type Corpo = Record<QualMarca, Marca[]>;

/** Uma sessão de cardio. */
export interface Cardio {
  t: number;
  /** modal */
  m: string;
  min: number;
  /** intensidade */
  i: string;
  /** quando foi alterada pela última vez. `m` já era o modal, então aqui é `alt` */
  alt?: number;
  /** lançado depois, num dia passado: o instante é o meio-dia daquele dia, e a
   *  hora não foi medida — a tela não a mostra (F270: hora inventada suja). */
  semHora?: 1;
}

/** O que está sendo digitado numa posição da sessão aberta. */
export interface RascunhoEx {
  s: Serie[];
  obs?: string;
  dor?: string[];

  /** substituto escolhido para hoje */
  alt?: IdEx;
  /** feito com aproximação */
  aq?: 0 | 1;
}

/** Buffer de digitação da sessão aberta, por posição do treino. */
export interface Rascunho {
  /** o dia a que o rascunho pertence: zerado ao trocar de treino */
  day?: Dia;
  t?: number;
  ex: Record<string, RascunhoEx>;
}

/**
 * Um modelo de aula de box: a lista de movimentos e como cada um se mede.
 *
 * Existe porque aula de box MUDA toda semana, mas o vocabulário do box não
 * muda: os mesmos seis a oito movimentos voltam. Medido no app antes disto,
 * montar uma aula de cinco movimentos em cinco rounds custava 66 interações —
 * 32 toques e 34 teclas — antes do primeiro número digitado.
 *
 * Guarda a PRESCRIÇÃO, nunca o resultado. Um modelo que carregasse as cargas
 * da última vez pareceria registro pronto, e registro que aparece sozinho é o
 * jeito mais rápido de encher o histórico de número que ninguém fez.
 */
export interface ModeloDeAula {
  /** chave natural, para a fusão convergir sem sorteio */
  id: string;
  nome: string;
  /** quando foi criado */
  t: number;
  /** quando foi alterado; a fusão o usa para decidir */
  m?: number;
  mov: Array<{ id: IdEx; s: number; d?: number; r?: string; u?: Unidade; q?: number }>;
  /**
   * A lousa transcrita, quando o modelo veio de um quadro importado.
   *
   * O app guarda como TEXTO o que não sabe modelar — blocos, time cap, o par
   * dentro do round, a notação de carga do box. Estruturar isso seria escrever
   * uma linguagem de treino; deixar cair seria perder metade do que o quadro
   * dizia. É a mesma escolha do texto do veredito ao lado do ajuste calórico.
   */
  quadro?: string;
}

/** Estado das compras. Derivado no cálculo, mas o que foi MARCADO persiste. */
/**
 * Um passo de ajuste que aconteceu, e de onde ele veio.
 *
 * O app já cobra que todo número derivado diga a procedência; um número que
 * MUDA a comida com mais razão ainda. Guarda o veredito que o motivou e a
 * adesão registrada na hora — que é o que `trocasDeAjuste()` audita depois.
 */
export interface PassoDeAjuste {
  t: number;
  /** saldo antes e depois, em passos */
  de: number;
  para: number;
  /** o veredito que motivou; só estes dois produzem passo */
  k: 'mais' | 'menos';
  /** o texto do veredito, guardado inteiro: é a procedência por extenso */
  p: string;
  /** dias com registro de comida nos 14 anteriores */
  reg: number;
  /** kcal do dia de treino antes e depois do passo — só nos passos novos */
  kde?: number;
  kpara?: number;
  /** quando foi desfeito. O passo fica no registro: o que foi e por que foi
   *  continua sendo a resposta de "por que a comida mudou naquela semana". */
  desfeito?: number;
}

export interface EstadoCompras {
  /** itens já no carrinho */
  comprado: Record<string, 1>;
  /** linhas escritas à mão, fora do plano */
  extras: string[];
  /** linhas do plano que ele tirou da lista desta vez */
  removidas: Record<string, 1>;
  /** horizonte em dias: 7, 14 ou 30 */
  dias: number;
}

/** A metade de comida do estado. Espelha a de treino: biblioteca + plano. */
export interface EstadoComida {
  /** plano editável; começa vazio no perfil pessoal */
  plano: Refeicao[] | null;
  /** o catálogo dele, sobrepondo o que vem do código */
  alimentos: Record<string, Partial<Alimento>>;
  /** alimentos do código que ele escondeu */
  ocultos: Record<string, 1>;
  /**
   * Quando o plano ou a tabela de alimentos mudaram pela última vez.
   *
   * É o carimbo que cada dia do histórico guarda em `pv`. Serve a uma coisa
   * só: a tela saber dizer "este dia foi calculado contra um plano diferente
   * do atual". Sem ele, o total congelado seria um número sem procedência — e
   * neste app todo número derivado diz de onde veio.
   */
  v?: number;
}

export type MotivoFalta = 'doença' | 'preguiça' | 'viagem' | 'trabalho' | 'outro';
/** A leitura preserva também os campos e motivos escritos por versões posteriores. */
export interface Falta { m: number; motivo?: string; [campo: string]: unknown }

/** O estado persistido inteiro, sob a chave `lastro-v1`. */
export interface Estado {
  /** Presente só em perfis que começaram sem prescrição. A partir de 4 a abertura está concluída. */
  primeiraVez?: number;
  /** histórico por ID DE EXERCÍCIO, nunca por posição */
  logs: Record<IdEx, Log[]>;
  done: Sessao[];
  deload: boolean;
  /** buffer de digitação da sessão aberta */
  draft: Rascunho | null;
  sessao: SessaoAberta | null;
  cardio: Cardio[];
  /**
   * As medidas do corpo, uma coleção por grandeza. Ver `QualMarca`: `peso` é a
   * pesagem da manhã e `bioPeso` é a da balança de bioimpedância, separados de
   * propósito.
   */
  body: Corpo;
  /** correção do tipo de carga, por exercício */
  carga: Record<IdEx, TipoCarga>;
  /** timestamp do último backup */
  export: number;
  /** versão do formato */
  plano: number;
  /** programa editável; começa vazio no perfil pessoal */
  prog: Record<Dia, Treino> | null;
  rot: Dia[] | null;
  /**
   * O catálogo dele, por cima do catálogo do sistema (`dominio/catalogo.ts`).
   * Entrada com id do sistema é REFERÊNCIA: guarda só o que ele mudou. Entrada
   * com id fora do sistema é exercício PESSOAL, completo.
   */
  ex: Record<IdEx, Partial<Exercicio>>;
  /**
   * Os apelidos dele: nome (chave `slugEx`) → exercício. Nasce da resposta "é
   * o mesmo" numa revisão; a próxima leitura do mesmo nome não pergunta de
   * novo. Coleção com carimbo e lápide (`apelido:<chave>`), como `ex`.
   */
  apelidos?: Record<string, Apelido>;
  /** as mudanças de hoje */
  mods: Mods | null;
  progLog: EntradaProgLog[];
  /**
   * Os modelos de aula de box que ele salvou.
   *
   * É coleção com chave natural, e por isso funde sem perda — ao contrário do
   * programa e do plano de comida, que são DOCUMENTOS e vêm inteiros do lado
   * que mandou por último. Um modelo salvo num aparelho não pode sumir porque
   * o outro gravou depois.
   */
  aulas: ModeloDeAula[];

  /**
   * O quadro da aula de hoje, colado do box.
   *
   * Vive no estado e não no modelo porque a aula do box **não se sabe antes**:
   * ele descobre o que vai ser quando entra. A importação preenche o DIA, e
   * reusar é decisão separada — o botão de salvar como modelo continua ali
   * para quando ele reconhecer uma aula repetida.
   *
   * Some quando a sessão encerra, depois de ser copiado para a nota dela: o
   * quadro nunca se repete de propósito, então se não ficar no histórico não
   * fica em lugar nenhum. Não dá para reconstruí-lo depois a partir da
   * prescrição, como dá com a musculação.
   */
  quadro: { day: Dia; texto: string; data?: string; t: number } | null;

  /**
   * A foto da lousa da aula em curso (a D, `aula.html`, estado 6; decisão do
   * dono, 14/10). Como o quadro: documento do dia, e vira parte da sessão
   * quando ela encerra. Os bytes ficam no cache `lastro-lousa`, neste aparelho.
   */
  lousa?: { day: Dia; d: string; v: number; ext: string; t: number } | null;

  /**
   * O programa do treinador, quando uma revisão colada o substituiu (decisão
   * do dono, 14/10). Sem ele vale o do código (`PROGRAMA`). É o que "igual ao
   * treinador", o alvo de séries e o restaurar leem. Documento: vem inteiro do
   * lado que gravou por último, como `prog`.
   */
  progTreinador?: { em: number; data: string | null; rot: Dia[]; dias: Record<Dia, Treino> } | null;

  /**
   * Os programas (etapa 1 de docs/catalogo): o ativo continua em `prog`, `rot`
   * e `progTreinador`; aqui ficam o nome, os períodos e a cópia dos que não
   * são o ativo. Documento novo, opcional: o build 13 não o conhece e o
   * carrega junto sem mexer (`dominio/programas.ts`).
   */
  programas?: import('./programas').Programas | null;
  /** A parte pessoal das academias (Fase E; dominio/academias.ts, `AcademiasDaPessoa`). */
  academias?: import('./academias').AcademiasDaPessoa | null;

  // ---- o que a fusão com a nutrição trouxe ----

  /**
   * Cadência da semana: 7 posições, domingo primeiro, 'treino' | 'descanso'.
   * NÃO guarda letra de treino — qual sessão vem é sempre da rotação. Isto
   * responde só "hoje é dia de treinar", e sustenta a previsão de compras.
   */
  cadencia: Cadencia[] | null;
  /** a metade de comida */
  comida: EstadoComida;
  /** o dia de comida, carimbado com a data; ao virar a data ele FECHA em `comidaHist` */
  dia: DiaComida | null;
  /**
   * Os dias de comida que já passaram.
   *
   * Coleção com chave natural (a data), como `protocolo.sessoes` — e por isso
   * funde sem perda, ao contrário do plano, que é documento. Antes disto o dia
   * anterior era simplesmente sobrescrito: nada do que ele comeu sobrevivia à
   * meia-noite.
   */
  comidaHist: DiaComidaHist[];
  /**
   * Quantos passos de ±150 kcal estão em vigor, ACUMULADOS.
   *
   * Não é estado ternário, e a diferença é a regra: depois de um ajuste, a
   * nova ingestão vira a LINHA DE BASE. Cortou e o peso voltou à faixa? As
   * calorias novas ficam — não se devolve o passo. Dois cortes seguidos são
   * −300 kcal, não outro −150. É essa assimetria que evita o efeito sanfona,
   * e ela não cabe em `-1 | 0 | 1`, que descreve um destino e não um saldo.
   */
  ajuste: number;
  /** Os passos que de fato aconteceram, com a procedência de cada um. */
  ajusteHist: PassoDeAjuste[];
  /**
   * As leituras de gordura visual, uma por par de fotos comparado.
   *
   * Coleção com chave natural (a data da sessão mais nova), como
   * `protocolo.sessoes`: responder no iPhone e no computador não pode fazer
   * uma resposta sumir porque a outra gravou depois.
   */
  gordura: LeituraDeGordura[];
  /**
   * Override do sinal de força. `null` = o app calcula a partir das cargas.
   * Existe porque o cálculo não sabe que ele voltou de duas semanas doente.
   */
  perfManual: boolean | null;
  compras: EstadoCompras;

  // ---- o que a sincronização trouxe ----

  /**
   * Quando o estado foi tocado pela última vez. Na fusão, desempata os
   * DOCUMENTOS — programa, plano de comida, cadência —, que são os únicos
   * pedaços sem fusão possível.
   */
  mtime: number;
  /**
   * Quando cada documento mudou de verdade (`DOCUMENTOS` em `sincronia.ts`).
   * É o que decide, na fusão, de que lado vem cada um: o programa editado no
   * notebook não perde para o copo de água marcado depois no celular.
   */
  carimbos?: Record<string, number>;
  /** O `mtime` em que os carimbos foram mantidos pela última vez. */
  carimbosEm?: number;
  /**
   * A decisão de fim de treino que ficou pendente.
   *
   * Existe porque a sessão pode morrer sozinha — por inatividade ou na virada
   * do dia — e nesse caminho ninguém perguntou se as mudanças do dia entram no
   * programa. Guardada aqui, a pergunta aparece na abertura seguinte em vez de
   * a resposta ser decidida em silêncio, sempre para o mesmo lado.
   */
  /**
   * As mudanças do dia que esperam decisão.
   *
   * Era `PromoPendente | null` — UMA pergunta, com um `day` só —, e a escrita
   * era atribuição direta: o fecho seguinte sobrescrevia o anterior, e a
   * pergunta da terça sumia quando a quinta fechou sozinha. Pior, não era
   * coleção, então a fusão a trazia INTEIRA do lado com `mtime` mais novo
   * (`src/dominio/sincronia.ts`, "tudo que não é coleção vem dele"): o que o
   * celular registrou sumia porque o notebook sincronizou depois.
   *
   * Lista porque a decisão do dono pede lista: a pergunta do fim do treino sai,
   * e o que a substitui é um conjunto de mudanças que esperam e vencem por
   * posição. Várias podem estar esperando ao mesmo tempo.
   *
   * O nome ficou no singular, como `S.gordura` e `S.cardio`, para não renomear
   * uma chave de topo do estado — renomear obrigaria a lista branca da cópia a
   * conhecer dois nomes para sempre.
   */
  promoPendente: PromoPendente[];
  /**
   * A foto do aparelho, por exercício — só a REFERÊNCIA, nunca os bytes.
   *
   * Os bytes moram no Cache Storage do aparelho e replicam pelo Supabase
   * Storage. Aqui ficam uns 25 bytes por exercício, porque o estado inteiro é
   * reserializado a cada série registrada e enviado inteiro a cada
   * sincronização: 40 fotos embutidas em base64 seriam megabytes atravessando
   * as duas coisas, e o teto do Safari para este armazenamento é de 5 MiB.
   */
  fotos: Record<IdEx, FotoRef>;
  /**
   * O protocolo de fotos de acompanhamento.
   *
   * `poses` é a ordem/seleção dele, semeada do PROTOCOLO do código — mesmo par
   * que `PROGRAMA`/`S.prog`. `null` significa "a do código".
   *
   * `sessoes` é coleção com chave natural (a data), e por isso funde sem perda.
   * Só a referência de cada foto entra aqui: 26 sessões por ano custam uns 7 kB
   * no estado, e o estado inteiro é reserializado a cada série registrada.
   */
  protocolo: {
    poses: PoseId[] | null;
    sessoes: SessaoFoto[];
  };
  /**
   * Dias marcados como descanso, por data local e instante da resposta.
   * Em `done`, o descanso viraria treino em toda contagem de sessões, inclusive
   * no bloco de 48, na média semanal e na rotação.
   */
  descanso: Record<string, number>;
  falta?: Record<string, Falta>;
  /**
   * A lixeira das fotos do corpo: o que foi apagado ou substituído, por 30
   * dias (dominio/lixeira.ts). Coleção com chave natural e lápide, como as
   * sessões: restaurar ou apagar de vez num aparelho vale no outro.
   */
  lixeira: ItemDaLixeira[];
  /**
   * Lápides: chave do registro → quando foi apagado.
   *
   * Sem isto, unir dois estados RESSUSCITA o que você apagou num aparelho: o
   * registro ainda existe no outro, e a união o traz de volta.
   */
  apagados: Record<string, number>;
  /**
   * O que aparece: as partes que a pessoa ligou ou desligou. Ausente = tudo no
   * padrão. Ver `src/dominio/modulos.ts`.
   */
  modulos?: Modulos | null;
  /**
   * O que a pessoa mandou os agentes olharem, pela comparação de fotos ("Mandar
   * para os agentes"). A pasta deles (`corpo/para-avaliar.md`) mostra cada
   * pedido com o par, o peso da semana e o que mudou em cada sessão. Ausente =
   * nenhum pedido.
   */
  paraAvaliar?: PedidoDeAvaliacao[];
}

/**
 * Um pedido de avaliação: duas datas de sessão e uma pose (ou as onze). A
 * chave é o par com a pose; mandar o mesmo de novo só renova o `t`.
 */
export interface PedidoDeAvaliacao {
  pose: PoseId | 'todas';
  /** a sessão mais antiga e a mais nova, 'AAAA-MM-DD' */
  de: string;
  ate: string;
  /** quando foi mandado */
  t: number;
}
