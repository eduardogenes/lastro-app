// As fotos dos aparelhos.
//
// O que uma foto responde aqui não é "como se faz uma puxada" — ele sabe. É
// "qual das três puxadas DESTA academia é a que o treinador quis dizer". Por
// isso é foto dele, do aparelho dele, e não ilustração de acervo: o exercício
// é definido pela máquina, e uma máquina genérica é outra máquina.
//
// Os bytes NÃO entram no estado. O estado é reserializado inteiro a cada série
// registrada e enviado inteiro a cada sincronização; algumas dezenas de fotos
// em base64 seriam megabytes atravessando as duas coisas, e o teto do Safari
// para esse armazenamento é de 5 MiB. No estado fica só a referência.
//
// Os bytes moram no Cache Storage. A tela os alcança por `blob:` — a imagem é
// LIDA do cache e vira um endereço de objeto em memória.
//
// A primeira versão servia uma URL sintética de mesma origem e deixava o
// service worker respondê-la. Parecia elegante e era frágil: o service worker
// só é registrado em HTTPS, então em desenvolvimento não havia quem
// respondesse e a imagem quebrava — e mesmo publicado ela ficava refém de o
// worker novo já ter assumido. `blob:` não depende de nada disso, não passa
// pela rede e não coloca endereço externo no bundle.

import type { FotoRef, IdEx } from '../dominio/tipos';
import { desenhaQuadro, tamanhoDoQuadro } from './camera';

/** O cache não leva versão no nome: é dado do usuário, não asset do build. */
export const CACHE_FOTOS = 'lastro-fotos';

/**
 * Como o cache se chamava antes de o app virar Lastro.
 *
 * Continua reconhecido por uma versão, e o service worker é obrigado a POUPÁ-LO
 * na limpeza de ativação: se o worker apagasse primeiro, a migração abaixo não
 * teria o que migrar. Quando não houver mais aparelho com o nome antigo, esta
 * constante sai daqui e de `src/sw.js` no mesmo commit.
 */
export const CACHE_FOTOS_LEGADO = 'treino-fotos';

/**
 * Leva os bytes do cache antigo para o novo. Devolve quantas fotos passaram.
 *
 * Copia e só então apaga — nunca move. Se a cópia falhar no meio, o cache
 * antigo continua inteiro e a migração refaz tudo na próxima abertura;
 * reescrever uma entrada que já passou é inofensivo. É o mesmo desenho da
 * migração da chave de storage, pelo mesmo motivo.
 *
 * `caches.has` e não `caches.open`: abrir um cache que não existe o CRIA, e aí
 * toda abertura do app deixaria para trás um `treino-fotos` vazio que o
 * service worker teria que poupar para sempre.
 */
export async function migraCache(): Promise<number> {
  if (!temCache() || typeof caches.has !== 'function') return 0;
  if (!(await caches.has(CACHE_FOTOS_LEGADO))) return 0;

  const velho = await caches.open(CACHE_FOTOS_LEGADO);
  const novo = await caches.open(CACHE_FOTOS);
  const chaves = await velho.keys();

  let levadas = 0;
  for (const req of chaves) {
    const r = await velho.match(req);
    if (!r) continue;
    await novo.put(req, r);
    levadas++;
  }

  await caches.delete(CACHE_FOTOS_LEGADO);
  return levadas;
}

/**
 * Teto do lado MAIOR, não da largura.
 *
 * Limitar só a largura deixava a altura solta: um print de tela em pé virava
 * uma tira de 400 por 1200, que pesa como uma imagem grande e aparece minúscula.
 *
 * 1080, e o número saiu de uma conta, não de gosto: a folha desenha a imagem
 * com uns 350 de largura CSS, e num telefone de 3x isso são 1050 pixels reais.
 * Guardar menos que isso é entregar uma imagem para ser ESTICADA na hora de
 * mostrar — que é exatamente a aparência borrada.
 *
 * Os 400 e depois 700 anteriores vieram de um orçamento que não era deste
 * problema: o de INSTALAÇÃO do app, onde cada byte desce toda vez. Foto não
 * entra na instalação. Ela desce uma vez por aparelho, do bucket, e fica. A
 * 1080 um WebP dá uns 70 KB — oitenta aparelhos são 6 MB no bucket, e zero na
 * abertura do app.
 */
const LADO_MAIOR = 1080;

/**
 * 0,82 e não 0,75. A diferença são uns 20 KB por foto e some no ruído do
 * bucket; abaixo disso o WebP começa a borrar justamente onde a foto precisa
 * ser lida — a etiqueta do aparelho, o número do pino.
 */
const QUALIDADE = 0.82;

/** `--ins-canvas`. Só entra quando o JPEG precisa achatar transparência. */
const FUNDO = '#0C0E0C';

/**
 * Endereços de objeto já abertos, por exercício e VERSÃO.
 *
 * A versão entra na chave porque trocar a foto do aparelho tem que trocar a
 * imagem na tela — com chave só de exercício, o endereço antigo continuaria
 * válido e a tela mostraria a foto velha.
 */
const abertos: Record<string, string> = {};

function chaveViva(idEx: IdEx, ref: FotoRef): string { return idEx + ':' + ref.v; }

/** O endereço da foto, se ela já foi lida para a memória. Síncrono de propósito. */
export function urlDaFoto(idEx: IdEx, ref: FotoRef | null | undefined): string | null {
  if (!ref || !ref.v) return null;
  return abertos[chaveViva(idEx, ref)] || null;
}

/**
 * Lê os bytes do cache e abre o endereço.
 *
 * Devolve `true` quando algo mudou — é o sinal de que a tela precisa ser
 * redesenhada. Chamar de novo para a mesma versão não relê nada.
 */
export async function carrega(idEx: IdEx, ref: FotoRef | null | undefined): Promise<boolean> {
  if (!ref || !ref.v || typeof URL === 'undefined' || !URL.createObjectURL) return false;
  const k = chaveViva(idEx, ref);
  if (abertos[k]) return false;
  // bytes de OUTRA versão não são esta foto: quem traz a certa é a sincronia
  const aqui = await versaoAqui(idEx, ref.ext);
  if (typeof aqui === 'number' && aqui !== ref.v) return false;
  const b = await le(idEx, ref.ext);
  if (!b) return false;
  solta(idEx);                    // versão anterior do mesmo exercício sai da memória
  abertos[k] = URL.createObjectURL(b);
  return true;
}

/** Devolve a memória dos endereços daquele exercício. */
export function solta(idEx: IdEx): void {
  Object.keys(abertos).forEach(function (k) {
    if (k.indexOf(idEx + ':') !== 0) return;
    try { URL.revokeObjectURL(abertos[k]); } catch (e) {}
    delete abertos[k];
  });
}

/** A chave no cache, sem a query: é por ela que se guarda e se procura. */
function chave(idEx: IdEx, ext: string): string {
  return './foto/' + idEx + '.' + (ext || 'webp');
}

/**
 * Guardar exige as duas coisas: o cache e o `Response` que embrulha os bytes.
 * As duas vêm da mesma especificação, então na prática ou existem juntas ou não
 * existem — mas conferir as duas é o que faz o módulo DEGRADAR em vez de
 * estourar num ambiente que só tem uma.
 */
function temCache(): boolean {
  return typeof caches !== 'undefined' && !!caches && typeof Response !== 'undefined';
}

/**
 * Reduz o que veio da câmera.
 *
 * Uma foto de iPhone chega com uns 3 MB. O que serve para reconhecer um
 * aparelho cabe em 6 KB, e a redução acontece AQUI, no aparelho, antes de
 * qualquer coisa ser guardada ou enviada — não existe servidor para fazer isso
 * depois, e subir 3 MB pelo sinal da academia não é uma opção.
 */
/**
 * Reduz em PASSOS, cada um cortando no máximo a metade.
 *
 * Uma foto de telefone chega com uns 4000 pixels de lado. Encolher isso para
 * 1080 de uma vez faz o navegador amostrar um pixel a cada quatro e descartar o
 * resto — é daí que vem boa parte do embaçado, e nenhum aumento de qualidade
 * de compressão conserta, porque a informação já se perdeu antes de comprimir.
 *
 * Encolhendo pela metade de cada vez, cada passo faz média de quatro pixels
 * vizinhos, e o resultado é nítido. `imageSmoothingQuality` alto é o que pede
 * ao navegador a interpolação boa em vez da barata.
 */
/**
 * DEVOLVE A MEMÓRIA DE UM CANVAS NA HORA (02/12/2026). O iPhone tem um teto
 * para a memória de todos os canvas da página, e o Safari só a devolve quando
 * quer. Sem isto, as imagens de trabalho de cada foto se acumulavam: na
 * segunda ou terceira foto da sessão o teto estourava, o desenho saía vazio
 * ("a foto saiu preta", sem ter saído) e logo o iOS derrubava a página.
 * Zerar o tamanho é o jeito que o WebKit tem de soltar na hora.
 */
export function soltaCanvas(c: HTMLCanvasElement | null | undefined): void {
  if (!c) return;
  try { c.width = 0; c.height = 0; } catch (e) { /* ok */ }
}

/** O desenho saiu VAZIO (o canvas sem memória não desenha e não avisa): a foto não é preta, é falta de memória. */
export class SemMemoria extends Error {
  constructor() { super('sem-memoria'); this.name = 'SemMemoria'; }
}

function desenha(
  tela: HTMLCanvasElement, origem: CanvasImageSource, l0: number, a0: number,
  lFim: number, aFim: number, fundo?: string
): CanvasRenderingContext2D {
  // O tamanho da origem vem de quem a abriu, e não de `origem.width`: um <img>
  // fora da página e um <video> não dizem o tamanho por ali (o do vídeo é o
  // atributo, zero), e só quem abriu sabe o tamanho JÁ orientado.
  let l = l0;
  let a = a0;
  let atual: CanvasImageSource = origem;
  // cada passo solta o anterior: no máximo DOIS canvas de trabalho vivos
  let anterior: HTMLCanvasElement | null = null;

  while (l > lFim * 2) {
    l = Math.max(lFim, Math.round(l / 2));
    a = Math.max(aFim, Math.round(a / 2));
    const meio = document.createElement('canvas');
    meio.width = l; meio.height = a;
    const c = meio.getContext('2d');
    if (!c) { soltaCanvas(meio); throw new SemMemoria(); }
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(atual, 0, 0, l, a);
    soltaCanvas(anterior);
    anterior = meio;
    atual = meio;
  }

  tela.width = lFim; tela.height = aFim;
  const ctx = tela.getContext('2d');
  if (!ctx) { soltaCanvas(anterior); throw new SemMemoria(); }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (fundo) { ctx.fillStyle = fundo; ctx.fillRect(0, 0, lFim, aFim); }
  ctx.drawImage(atual, 0, 0, lFim, aFim);
  soltaCanvas(anterior);
  return ctx;
}

/**
 * Reduz para um teto de lado maior escolhido por quem chama.
 *
 * O teto virou parâmetro quando a foto de CORPO entrou: o 1080 acima foi
 * calculado para a miniatura do aparelho, e a foto de acompanhamento é olhada
 * lado a lado com outra de dois meses atrás — ela precisa de mais pixel. O
 * caminho de redução, a escolha WebP/JPEG e o achatamento da transparência são
 * os mesmos, e continuar tendo UM só é o que impede as duas de divergirem.
 */
/**
 * O brilho médio do que foi desenhado, de 0 a 255, numa amostra espalhada.
 * Serve para uma coisa: perceber o quadro preto que a câmera entrega quando a
 * captura sai antes do primeiro quadro do vídeo (F78) — a três metros, ele não
 * tem como ver. `null` quando o navegador não deixa ler os pixels.
 */
function brilhoMedio(ctx: CanvasRenderingContext2D, l: number, a: number, opaca?: boolean): number | null {
  if (!ctx || typeof ctx.getImageData !== 'function' || !l || !a) return null;
  let d: Uint8ClampedArray;
  try { d = ctx.getImageData(0, 0, l, a).data; } catch (e) { return null; }
  const passo = 4 * 97;
  let soma = 0, alfa = 0, n = 0;
  for (let i = 0; i + 3 < d.length; i += passo) { soma += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; alfa += d[i + 3]; n++; }
  // A foto de câmera é opaca. Toda transparente, o canvas NÃO DESENHOU: é a
  // falta de memória do Safari, e não uma foto preta.
  if (opaca && n && alfa / n < 8) throw new SemMemoria();
  return n ? soma / n : null;
}

/** O que sai da redução: os bytes, o formato e o tamanho final, já orientado. */
export interface Reduzida {
  blob: Blob;
  ext: string;
  brilho?: number | null;
  /** largura e altura do que foi gravado: é por elas que se sabe se a foto saiu deitada */
  l: number;
  a: number;
  /**
   * O tamanho que o navegador DISSE que a fonte tinha, antes de qualquer
   * correção. É diagnóstico: guardado com a foto, deixa ver nos dados se o
   * vídeo voltou a se anunciar deitado com o celular em pé.
   */
  fonte: { l: number; a: number };
}

/** Uma origem pronta para desenhar, com o tamanho em que ela é VISTA. */
export interface Origem { img: CanvasImageSource; l: number; a: number; disse: { l: number; a: number }; solta: () => void; }

function ehVideo(x: unknown): x is HTMLVideoElement {
  return typeof HTMLVideoElement !== 'undefined' && x instanceof HTMLVideoElement;
}

/**
 * Um arquivo de foto aberto pelo <img>, e não por `createImageBitmap`.
 *
 * A foto do iPhone chega com os pixels deitados e uma etiqueta EXIF dizendo
 * "gire 90°". O <img> é o caminho que todo navegador mais exercita para
 * respeitar essa etiqueta, no tamanho (`naturalWidth`) e no desenho. O
 * `createImageBitmap` do Safari, medido em 03/11 com duas fotos do mesmo
 * celular parado, às vezes devolveu o tamanho DEITADO com o conteúdo de pé,
 * cobrindo o quadro: a foto saía cortada para a faixa do meio e ampliada 1,3×,
 * sem erro nenhum.
 *
 * `null` quando o ambiente não tem como decodificar assim (o jsdom dos testes,
 * navegador antigo) — e aí o caminho de antes continua valendo.
 */
function pelaImagem(arquivo: Blob): Promise<Origem | null> {
  if (typeof Image === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return Promise.resolve(null);
  }
  const img = new Image();
  if (typeof img.decode !== 'function') return Promise.resolve(null);
  const url = URL.createObjectURL(arquivo);
  img.src = url;
  return img.decode().then(function () {
    if (!img.naturalWidth || !img.naturalHeight) { URL.revokeObjectURL(url); return null; }
    const t = { l: img.naturalWidth, a: img.naturalHeight };
    return { img: img, l: t.l, a: t.a, disse: t, solta: function () { URL.revokeObjectURL(url); try { img.src = ''; } catch (e) { /* ok */ } } };
  }, function () { URL.revokeObjectURL(url); return null; });
}

/**
 * Um quadro do vídeo da câmera, congelado num canvas EM PÉ.
 *
 * Congelado porque desenhar o vídeo direto em cada passo da redução pegaria
 * quadros diferentes — e o JPEG, que redesenha sobre o fundo, sairia de um
 * instante diferente do que foi medido.
 *
 * Em pé, e pela MESMA função que desenha a tela da câmera (`desenhaQuadro`, em
 * `./camera.ts`, que explica o defeito medido no iPhone): o que se vê
 * enquadrando é o que fica guardado.
 */
function quadroDoVideo(v: HTMLVideoElement): Origem {
  const disse = { l: v.videoWidth, a: v.videoHeight };
  const t = tamanhoDoQuadro(v);
  const quadro = document.createElement('canvas');
  quadro.width = t.l; quadro.height = t.a;
  const c = quadro.getContext('2d');
  if (!c) { soltaCanvas(quadro); throw new SemMemoria(); }
  desenhaQuadro(c, v, t.l, t.a);
  return { img: quadro, l: t.l, a: t.a, disse: disse, solta: function () { soltaCanvas(quadro); } };
}

/** Abre o que vai ser reduzido. `emPe` só vale para o vídeo da câmera do protocolo. */
async function abre(fonte: ImageBitmapSource, emPe: boolean): Promise<Origem> {
  if (ehVideo(fonte)) {
    if (emPe) return quadroDoVideo(fonte);
    const l = fonte.videoWidth, a = fonte.videoHeight;
    const quadro = document.createElement('canvas');
    quadro.width = l; quadro.height = a;
    const c = quadro.getContext('2d');
    if (!c) { soltaCanvas(quadro); throw new SemMemoria(); }
    c.drawImage(fonte, 0, 0, l, a);
    return { img: quadro, l: l, a: a, disse: { l: l, a: a }, solta: function () { soltaCanvas(quadro); } };
  }
  if (typeof Blob !== 'undefined' && fonte instanceof Blob) {
    const pela = await pelaImagem(fonte);
    if (pela) return pela;
  }
  const b = await createImageBitmap(fonte);
  return { img: b, l: b.width, a: b.height, disse: { l: b.width, a: b.height },
           solta: function () { if (typeof b.close === 'function') b.close(); } };
}

/**
 * @param opcoes.emPe o vídeo vira um quadro em pé (ver `quadroDoVideo`). Só a
 *   câmera do protocolo pede: a foto do aparelho e a da lousa podem ser deitadas.
 */
/**
 * O quadro em pé do vídeo, CONGELADO agora e sem codificar (02/12/2026): a
 * reserva da foto da câmera é pega no instante do toque, mas só vira arquivo
 * se a foto de verdade falhar. Antes as duas eram decodificadas e codificadas
 * juntas a cada disparo, no meio da sessão.
 */
export function congelaQuadro(v: HTMLVideoElement): Origem { return quadroDoVideo(v); }

/** WebP que o navegador não sabe fazer (o Safari): lembrado, para não codificar PNG à toa a cada foto. */
let semWebp = false;

export async function reduzPara(fonte: ImageBitmapSource, ladoMaior: number, opcoes?: { emPe?: boolean; origem?: Origem; opaca?: boolean }): Promise<Reduzida> {
  // `ImageBitmapSource` e não `Blob`: a câmera interna entrega um <video>, e
  // deixá-la passar direto evita uma codificação a mais só para virar arquivo.
  // O resto do caminho — passos de redução, WebP/JPEG, achatamento — é o mesmo.
  const o = opcoes && opcoes.origem ? opcoes.origem : await abre(fonte, !!(opcoes && opcoes.emPe));
  try {
    if (!o.l || !o.a) throw new Error('a imagem chegou sem tamanho');
    const escala = Math.min(1, ladoMaior / Math.max(o.l, o.a));
    const l = Math.round(o.l * escala);
    const a = Math.round(o.a * escala);

    const tela = document.createElement('canvas');
    try {
    const ctx = desenha(tela, o.img, o.l, o.a, l, a);
    const brilho = brilhoMedio(ctx, l, a, !!(opcoes && opcoes.opaca));

    const webp = semWebp ? null : await new Promise<Blob | null>(function (ok) {
      tela.toBlob(function (b) {
        if (b && b.type !== 'image/webp') semWebp = true;
        // `toBlob` devolve PNG quando não sabe o tipo pedido, e PNG de foto é
        // enorme: conferir o tipo do que voltou é o que evita guardar 200 KB
        // achando que são 6. WebP também é o que preserva transparência, que é
        // comum em print recortado.
        ok(b && b.type === 'image/webp' ? b : null);
      }, 'image/webp', QUALIDADE);
    });
    if (webp) return { blob: webp, ext: 'webp', brilho: brilho, l: l, a: a, fonte: o.disse };

    // Sem WebP, sobra JPEG — que não tem transparência, e pinta de PRETO o que
    // era transparente. Redesenha sobre o fundo do app para o recorte se apoiar
    // na cor certa em vez de num retângulo preto no meio da folha.
    desenha(tela, o.img, o.l, o.a, l, a, FUNDO);
    const jpeg = await new Promise<Blob | null>(function (ok) {
      tela.toBlob(function (b) { ok(b); }, 'image/jpeg', QUALIDADE);
    });
    if (!jpeg) throw new Error('não deu para codificar a imagem');
    return { blob: jpeg, ext: 'jpeg', brilho: brilho, l: l, a: a, fonte: o.disse };
    } finally {
      soltaCanvas(tela);
    }
  } finally {
    o.solta();
  }
}

/** A foto do aparelho: teto de 1080, que é o que a miniatura precisa. */
export function reduz(arquivo: Blob): Promise<Reduzida> {
  return reduzPara(arquivo, LADO_MAIOR);
}

/** Guarda os bytes no aparelho. */
/** O cabeçalho que diz de que versão da referência são os bytes guardados. */
export const CABECALHO_DA_VERSAO = 'X-Lastro-Versao';

/**
 * Guarda os bytes dizendo de que VERSÃO eles são (`v`, a da referência).
 *
 * O nome no cache não tem versão. Sem o cabeçalho, um aparelho com a foto velha
 * não sabia que ela era velha: quando a referência nova chegava do outro
 * aparelho, ele lia os bytes antigos e os subia por cima da foto trocada.
 */
export async function guarda(idEx: IdEx, blob: Blob, ext: string, v?: number): Promise<void> {
  if (!temCache()) return;
  const c = await caches.open(CACHE_FOTOS);
  const cabeca: Record<string, string> = { 'Content-Type': blob.type || 'image/webp' };
  if (v) cabeca[CABECALHO_DA_VERSAO] = String(v);
  await c.put(chave(idEx, ext), new Response(blob, { headers: cabeca }));
}

/**
 * De que versão são os bytes daqui: o número, `'legado'` quando foram guardados
 * antes de os bytes dizerem a versão, ou `null` quando não estão aqui.
 */
export async function versaoAqui(idEx: IdEx, ext: string): Promise<number | 'legado' | null> {
  if (!temCache()) return null;
  const c = await caches.open(CACHE_FOTOS);
  const r = await c.match(chave(idEx, ext));
  if (!r) return null;
  const h = r.headers && typeof r.headers.get === 'function' ? r.headers.get(CABECALHO_DA_VERSAO) : null;
  const v = Number(h);
  return v > 0 ? v : 'legado';
}

/** Os bytes daquela foto, se este aparelho os tiver. */
export async function le(idEx: IdEx, ext: string): Promise<Blob | null> {
  if (!temCache()) return null;
  const c = await caches.open(CACHE_FOTOS);
  const r = await c.match(chave(idEx, ext));
  return r ? r.blob() : null;
}

/** Este aparelho já tem os bytes? É o que separa "falta baixar" de "não existe". */
export async function tem(idEx: IdEx, ext: string): Promise<boolean> {
  if (!temCache()) return false;
  const c = await caches.open(CACHE_FOTOS);
  return !!(await c.match(chave(idEx, ext)));
}

/** Esquece os bytes daqui. A referência quem tira é quem chamou. */
export async function esquece(idEx: IdEx, ext: string): Promise<void> {
  if (!temCache()) return;
  const c = await caches.open(CACHE_FOTOS);
  await c.delete(chave(idEx, ext));
  // o outro formato pode ter ficado de uma captura anterior
  await c.delete(chave(idEx, ext === 'webp' ? 'jpeg' : 'webp'));
}
