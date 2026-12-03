// Os bytes das fotos de acompanhamento.
//
// Mesma decisão de `fotos.ts`, pela mesma razão: o byte NÃO entra no estado. O
// estado é reserializado inteiro a cada série registrada e enviado inteiro a
// cada sincronização, e o teto do Safari para esse armazenamento é de 5 MiB.
// No estado fica a referência; aqui ficam os bytes.
//
// A diferença em relação à foto do aparelho é o VOLUME e a VIDA ÚTIL. Aparelho
// são umas 40 fotos que existem para sempre e cabem no aparelho. Corpo são 9
// por sessão, 26 sessões por ano — 35 MB no primeiro ano, num Cache Storage que
// o iOS pode despejar sob pressão de disco.
//
// Por isso aqui o cache é CACHE de verdade: a fonte é o bucket, e o aparelho
// guarda só as sessões recentes. Abrir uma sessão antiga busca os bytes de
// volta. É a mesma relação que o app já tem com a nuvem em todo o resto —
// exceto que aqui a poda é deliberada, e não um acidente do sistema.

import { reduzPara, congelaQuadro, soltaCanvas, SemMemoria, CABECALHO_DA_VERSAO, type Origem, type Reduzida } from './fotos';
export { soltaCanvas, SemMemoria };
import type { FotoRef, PoseId } from '../dominio/tipos';

/** Cache próprio: dado do usuário, não asset do build — não leva versão no nome. */
export const CACHE_CORPO = 'lastro-corpo';

/**
 * 1440 e não os 1080 do aparelho.
 *
 * A miniatura do aparelho é olhada a 350 px de largura CSS. Esta é olhada lado
 * a lado com outra de dois meses atrás, em tela cheia, e é sobre ela que se
 * decide se o ombro mudou. A 1440 um WebP dá uns 150 KB — nove por sessão são
 * 1,3 MB, que não pesam no bucket e pesam no cache só até a poda.
 */
const LADO_MAIOR = 1440;

/** Quantas sessões ficam com os bytes no aparelho. As anteriores voltam do bucket. */
export const SESSOES_NO_APARELHO = 4;

/**
 * Endereços de objeto abertos, por sessão · pose · VERSÃO.
 *
 * A versão entra na chave pelo mesmo motivo de `fotos.ts`: refazer uma foto tem
 * que trocar a imagem na tela, e com chave sem versão o endereço antigo
 * continuaria válido.
 */
const abertos: Record<string, string> = {};

function chaveViva(d: string, pose: PoseId, ref: FotoRef): string { return d + ':' + pose + ':' + ref.v; }

/** A chave no cache. É por ela que se guarda e se procura. */
function chave(d: string, pose: PoseId, ext: string): string {
  return './corpo/' + d + '/' + pose + '.' + (ext || 'webp');
}

/**
 * Guardar exige o cache e o `Response`. As duas vêm da mesma especificação, mas
 * conferir as duas é o que faz o módulo DEGRADAR em vez de estourar.
 */
function temCache(): boolean {
  return typeof caches !== 'undefined' && !!caches && typeof Response !== 'undefined';
}

/** Reduz o que veio da câmera do sistema, no teto do corpo. */
export function reduz(arquivo: Blob): Promise<Reduzida> {
  // foto do corpo é sempre opaca: desenho transparente é canvas sem memória
  return reduzPara(arquivo, LADO_MAIOR, { opaca: true });
}

/** O quadro em pé congelado agora; vira arquivo só se precisar (`reduzDoQuadro`). */
export function congela(v: HTMLVideoElement): Origem { return congelaQuadro(v); }
export function reduzDoQuadro(o: Origem): Promise<Reduzida> {
  return reduzPara(o.img as ImageBitmapSource, LADO_MAIOR, { origem: o, opaca: true });
}

/** O mesmo, a partir do quadro vivo da câmera interna. */
export function reduzDoVideo(v: CanvasImageSource): Promise<Reduzida> {
  return reduzPara(v as ImageBitmapSource, LADO_MAIOR, { emPe: true, opaca: true });
}

/** O endereço da foto, se ela já foi lida para a memória. Síncrono de propósito. */
export function urlDaFoto(d: string, pose: PoseId, ref: FotoRef | null | undefined): string | null {
  if (!ref || !ref.v) return null;
  return abertos[chaveViva(d, pose, ref)] || null;
}

/**
 * Lê os bytes do cache e abre o endereço. Devolve `true` quando algo mudou — é
 * o sinal de que a tela precisa ser redesenhada.
 */
export async function carrega(d: string, pose: PoseId, ref: FotoRef | null | undefined): Promise<boolean> {
  if (!ref || !ref.v || typeof URL === 'undefined' || !URL.createObjectURL) return false;
  const k = chaveViva(d, pose, ref);
  if (abertos[k]) return false;
  // bytes de OUTRA versão não são esta foto: mostrar seria pôr a foto velha no
  // lugar da refeita. Quem traz a certa é a busca no bucket.
  const aqui = await versaoAqui(d, pose, ref.ext);
  if (typeof aqui === 'number' && aqui !== ref.v) return false;
  const b = await le(d, pose, ref.ext);
  if (!b) return false;
  solta(d, pose);                 // versão anterior da mesma pose sai da memória
  abertos[k] = URL.createObjectURL(b);
  return true;
}

/** Devolve a memória dos endereços daquela pose — ou da sessão inteira. */
export function solta(d: string, pose?: PoseId): void {
  const prefixo = d + ':' + (pose ? pose + ':' : '');
  Object.keys(abertos).forEach(function (k) {
    if (k.indexOf(prefixo) !== 0) return;
    try { URL.revokeObjectURL(abertos[k]); } catch (e) {}
    delete abertos[k];
  });
}

/**
 * Guarda os bytes dizendo de que VERSÃO eles são (`v`, a da referência).
 *
 * O nome no cache não tem versão. Sem o cabeçalho, um aparelho com a foto velha
 * não sabia que ela era velha: quando a referência nova chegava do outro
 * aparelho, ele lia os bytes antigos e os subia por cima da foto refeita.
 */
export async function guarda(d: string, pose: PoseId, blob: Blob, ext: string, v?: number): Promise<void> {
  if (!temCache()) return;
  const c = await caches.open(CACHE_CORPO);
  const cabeca: Record<string, string> = { 'Content-Type': blob.type || 'image/webp' };
  if (v) cabeca[CABECALHO_DA_VERSAO] = String(v);
  await c.put(chave(d, pose, ext), new Response(blob, { headers: cabeca }));
}

/**
 * De que versão são os bytes daqui: o número, `'legado'` quando foram guardados
 * antes de os bytes dizerem a versão, ou `null` quando não estão aqui.
 */
export async function versaoAqui(d: string, pose: PoseId, ext: string): Promise<number | 'legado' | null> {
  if (!temCache()) return null;
  const c = await caches.open(CACHE_CORPO);
  const r = await c.match(chave(d, pose, ext));
  if (!r) return null;
  const h = r.headers && typeof r.headers.get === 'function' ? r.headers.get(CABECALHO_DA_VERSAO) : null;
  const v = Number(h);
  return v > 0 ? v : 'legado';
}

export async function le(d: string, pose: PoseId, ext: string): Promise<Blob | null> {
  if (!temCache()) return null;
  const c = await caches.open(CACHE_CORPO);
  const r = await c.match(chave(d, pose, ext));
  return r ? r.blob() : null;
}

/** Este aparelho tem os bytes? É o que separa "falta baixar" de "não existe". */
export async function tem(d: string, pose: PoseId, ext: string): Promise<boolean> {
  if (!temCache()) return false;
  const c = await caches.open(CACHE_CORPO);
  return !!(await c.match(chave(d, pose, ext)));
}

/** Esquece os bytes daqui. A referência quem tira é quem chamou. */
export async function esquece(d: string, pose: PoseId, ext: string): Promise<void> {
  if (!temCache()) return;
  const c = await caches.open(CACHE_CORPO);
  await c.delete(chave(d, pose, ext));
  // o outro formato pode ter ficado de uma captura anterior
  await c.delete(chave(d, pose, ext === 'webp' ? 'jpeg' : 'webp'));
}

// ---------- o original (F27) ----------
// O JPEG da foto de verdade, como o iPhone entregou. É grande (uns 4,7 MB) e só
// serve à avaliação, não à tela: fica aqui só até subir para o bucket. O nome
// leva a VERSÃO da foto, e não só a pose: refazer uma foto não pode deixar, no
// mesmo nome, o original da anterior esperando a vez de ser trocado — quem
// baixasse nesse meio-tempo levaria o original de outra foto.

/** O "formato" do original no nome do arquivo: `orig.<v>.<ext>`, depois da pose. */
export function extDoOriginal(v: number, ext: string): string { return 'orig.' + v + '.' + (ext || 'jpeg'); }

/** O formato pelo tipo que a câmera disse. JPEG quando ela não disse. */
export function extDoTipo(tipo: string | null | undefined): string {
  const t = String(tipo || '').toLowerCase();
  if (t === 'image/png') return 'png';
  if (t === 'image/heic' || t === 'image/heif') return 'heic';
  if (t === 'image/webp') return 'webp';
  return 'jpeg';
}

export async function guardaOriginal(d: string, pose: PoseId, blob: Blob, ext: string, v: number): Promise<void> {
  return guarda(d, pose, blob, extDoOriginal(v, ext), v);
}

export async function leOriginal(d: string, pose: PoseId, ext: string, v: number): Promise<Blob | null> {
  return le(d, pose, extDoOriginal(v, ext));
}

/**
 * Esquece o original daqui. Não passa por `esquece`, que apaga junto "o outro
 * formato" da foto — com o nome do original, isso levaria a foto da tela.
 */
export async function esqueceOriginal(d: string, pose: PoseId, ext: string, v: number): Promise<void> {
  if (!temCache()) return;
  const c = await caches.open(CACHE_CORPO);
  await c.delete(chave(d, pose, extDoOriginal(v, ext)));
}

/**
 * Tira do cache os bytes das sessões que não estão em `manter`.
 *
 * Recebe a lista do que fica em vez de calculá-la: quem sabe quais sessões já
 * subiram para o bucket é o casco, e apagar byte que ainda não subiu seria
 * perder a foto — o erro mais caro possível aqui. A poda é burra de propósito.
 *
 * Devolve quantas entradas saíram.
 */
export async function poda(manter: string[]): Promise<number> {
  if (!temCache() || typeof caches.has !== 'function') return 0;
  if (!(await caches.has(CACHE_CORPO))) return 0;
  const fica: Record<string, 1> = {};
  (manter || []).forEach(function (d) { fica['./corpo/' + d + '/'] = 1; });

  const c = await caches.open(CACHE_CORPO);
  const chaves = await c.keys();
  let saíram = 0;
  for (const req of chaves) {
    const u = req.url || '';
    const i = u.indexOf('/corpo/');
    if (i < 0) continue;
    const resto = u.slice(i + 7);              // '2026-09-01/frente-relaxado.webp'
    const data = resto.split('/')[0];
    if (fica['./corpo/' + data + '/']) continue;
    // a lixeira (`lixo-AAAA-MM-DD`) não é cache: os bytes dela ficam até
    // saírem de vez, em 30 dias, por `apagaDaLixeira`
    if (data.indexOf('lixo-') === 0) continue;
    await c.delete(req);
    solta(data);
    saíram++;
  }
  return saíram;
}
