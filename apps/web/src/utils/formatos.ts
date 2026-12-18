/**
 * Formatação de valores para exibição, no padrão brasileiro.
 */

const MOEDA = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const NUMERO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 });

/**
 * Formata um valor em reais.
 * @example moeda('90.5') // => 'R$ 90,50'
 */
export function moeda(valor: string | number): string {
  return MOEDA.format(Number(valor));
}

/**
 * Formata uma quantidade, sem zeros desnecessários.
 * @example quantidade('1000.0000') // => '1.000'
 */
export function quantidade(valor: string | number): string {
  return NUMERO.format(Number(valor));
}

/**
 * Formata um telefone guardado só com dígitos.
 * @example telefone('11987654321') // => '(11) 98765-4321'
 * @example telefone('1133334444')  // => '(11) 3333-4444'
 */
export function telefone(digitos: string | null | undefined): string {
  if (!digitos) return '';
  const d = digitos.replace(/\D/g, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return digitos;
}

/**
 * Converte o que o usuário digitou ("90,50", "1.000,5") em número.
 * @returns o número, ou undefined se o campo estiver vazio ou inválido
 * @example lerNumero('1.234,56') // => 1234.56
 */
export function lerNumero(texto: string): number | undefined {
  const limpo = texto.trim();
  if (limpo === '') return undefined;
  const soMilhar = /^\d{1,3}(\.\d{3})+$/.test(limpo); // "1.000" = mil, não 1
  const normalizado = limpo.includes(',') || soMilhar ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  const numero = Number(normalizado);
  return Number.isFinite(numero) ? numero : undefined;
}

/**
 * Valor decimal da API pronto para um campo de formulário (vírgula, sem milhar).
 * @example paraCampo('1000.5000') // => '1000,5'
 */
export function paraCampo(valor: string | number): string {
  return String(Number(valor)).replace('.', ',');
}

/** Nome do perfil para exibir. */
export const NOME_PERFIL: Record<string, string> = {
  ADMINISTRADOR: 'Administrador',
  PRODUCAO: 'Produção',
  ENTREGA: 'Entrega',
};
