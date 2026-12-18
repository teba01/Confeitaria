import { ErroValidacao } from '../../comum/erros/erros';

/**
 * Leitura e conferência da foto do produto, enviada como "data URL"
 * (ex.: "data:image/jpeg;base64,/9j/4AAQ...").
 *
 * Função pura, testada em imagem.spec.ts.
 */

/** Tamanho máximo da foto já decodificada. O navegador reduz antes de enviar (≈ 50 KB). */
export const TAMANHO_MAXIMO_IMAGEM = 1.5 * 1024 * 1024;

const TIPOS = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type TipoImagem = (typeof TIPOS)[number];

/** Primeiros bytes de cada formato: confere que o arquivo é mesmo o que diz ser. */
function confereAssinatura(tipo: TipoImagem, bytes: Buffer): boolean {
  if (tipo === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (tipo === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
}

/**
 * Converte a data URL em bytes, aceitando só JPEG, PNG ou WebP de até 1,5 MB.
 *
 * @throws ErroValidacao se o formato, o tamanho ou o conteúdo não forem de uma imagem válida
 */
export function lerImagem(dataUrl: string): { tipo: TipoImagem; conteudo: Buffer } {
  const partes = /^data:(image\/[a-z]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl ?? '');
  if (!partes || !(TIPOS as readonly string[]).includes(partes[1])) {
    throw new ErroValidacao('Envie uma foto em JPG, PNG ou WebP.');
  }
  const tipo = partes[1] as TipoImagem;
  const conteudo = Buffer.from(partes[2], 'base64');
  if (conteudo.length === 0) throw new ErroValidacao('A foto está vazia.');
  if (conteudo.length > TAMANHO_MAXIMO_IMAGEM) throw new ErroValidacao('A foto é grande demais (máximo 1,5 MB).');
  if (!confereAssinatura(tipo, conteudo)) throw new ErroValidacao('O arquivo enviado não é uma foto válida.');
  return { tipo, conteudo };
}
