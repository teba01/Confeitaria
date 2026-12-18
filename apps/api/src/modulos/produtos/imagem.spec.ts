import { describe, expect, it } from 'vitest';
import { ErroValidacao } from '../../comum/erros/erros';
import { lerImagem, TAMANHO_MAXIMO_IMAGEM } from './imagem';

const dataUrl = (tipo: string, bytes: Buffer) => `data:${tipo};base64,${bytes.toString('base64')}`;
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]);

describe('lerImagem', () => {
  it('aceita JPEG, PNG e WebP', () => {
    expect(lerImagem(dataUrl('image/jpeg', JPEG)).tipo).toBe('image/jpeg');
    expect(lerImagem(dataUrl('image/png', PNG)).conteudo.length).toBe(PNG.length);
    expect(lerImagem(dataUrl('image/webp', WEBP)).tipo).toBe('image/webp');
  });

  it('recusa outros formatos (ex.: SVG, que pode ter código)', () => {
    expect(() => lerImagem(dataUrl('image/svg+xml', Buffer.from('<svg/>')))).toThrow(ErroValidacao);
    expect(() => lerImagem('texto qualquer')).toThrow(ErroValidacao);
  });

  it('recusa arquivo que diz ser JPEG mas não é', () => {
    expect(() => lerImagem(dataUrl('image/jpeg', Buffer.from('<html>')))).toThrow('não é uma foto válida');
  });

  it('recusa foto acima de 1,5 MB', () => {
    const grande = Buffer.concat([JPEG, Buffer.alloc(TAMANHO_MAXIMO_IMAGEM)]);
    expect(() => lerImagem(dataUrl('image/jpeg', grande))).toThrow('grande demais');
  });
});
