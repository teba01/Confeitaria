import { describe, expect, it } from 'vitest';
import { preencherModelo } from './preencher-modelo';

describe('preencherModelo', () => {
  it('preenche campos e repete listas', () => {
    expect(preencherModelo('<p>{{nome}}</p>{{#itens}}<i>{{x}}</i>{{/itens}}', { nome: 'Ana', itens: [{ x: 1 }, { x: 2 }] })).toBe('<p>Ana</p><i>1</i><i>2</i>');
  });
  it('esconde blocos sem valor', () => {
    expect(preencherModelo('a{{#tem}}B{{/tem}}c{{#lista}}x{{/lista}}', { tem: false, lista: [] })).toBe('ac');
  });
  it('protege o texto contra HTML', () => {
    expect(preencherModelo('{{nome}}', { nome: '<b>Ana & Cia</b>' })).toBe('&lt;b&gt;Ana &amp; Cia&lt;/b&gt;');
  });
  it('listas dentro de listas, vendo os campos de fora', () => {
    const r = preencherModelo('{{#itens}}[{{p}}{{#pers}}({{d}}/{{num}}){{/pers}}]{{/itens}}', { num: 'ORC', itens: [{ p: 'Bolo', pers: [{ d: 'Topper' }] }] });
    expect(r).toBe('[Bolo(Topper/ORC)]');
  });
  it('ignora comentários do modelo (e os campos citados neles)', () => {
    expect(preencherModelo('<!-- use {{#tem}} ... {{/tem}} -->a{{#tem}}B{{/tem}}', { tem: true })).toBe('aB');
  });
});
