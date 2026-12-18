/**
 * Preenche um modelo HTML com dados (Seção 33: "carregar o template e preencher os dados").
 *
 * Sintaxe, propositalmente mínima, para quem for trocar o modelo:
 * - `{{campo}}` → valor do campo (o texto é protegido: `<` vira `&lt;`);
 * - `{{#lista}}...{{/lista}}` → repete o trecho para cada item da lista;
 * - `{{#campo}}...{{/campo}}` → mostra o trecho só se o campo tiver valor.
 *
 * Dentro de uma lista, os campos do item têm prioridade; os de fora continuam visíveis.
 */

export type DadosModelo = { [campo: string]: string | number | boolean | null | undefined | DadosModelo[] };

const COMENTARIO = /<!--[\s\S]*?-->/g;
const SECAO = /{{#(\w+)}}([\s\S]*?){{\/\1}}/g;
const CAMPO = /{{(\w+)}}/g;

/** Protege o texto contra HTML (nome de cliente com "<" não quebra o PDF). */
export function escaparHtml(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * @example
 * preencherModelo('<p>{{nome}}</p>{{#itens}}<i>{{x}}</i>{{/itens}}', { nome: 'Ana', itens: [{ x: 1 }, { x: 2 }] })
 * // => '<p>Ana</p><i>1</i><i>2</i>'
 */
export function preencherModelo(modelo: string, dados: DadosModelo): string {
  // Comentários do modelo (como as instruções no topo) não entram no PDF,
  // e os {{campos}} citados neles não são preenchidos.
  const semComentarios = modelo.replace(COMENTARIO, '');
  const comSecoes = semComentarios.replace(SECAO, (_trecho, campo: string, conteudo: string) => {
    const valor = dados[campo];
    if (Array.isArray(valor)) return valor.map((item) => preencherModelo(conteudo, { ...dados, ...item })).join('');
    return valor ? preencherModelo(conteudo, dados) : '';
  });
  return comSecoes.replace(CAMPO, (_trecho, campo: string) => {
    const valor = dados[campo];
    if (valor === null || valor === undefined || typeof valor === 'boolean' || Array.isArray(valor)) return '';
    return escaparHtml(String(valor));
  });
}
