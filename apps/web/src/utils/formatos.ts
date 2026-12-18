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

const CUSTO = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 });
const DATA = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

/**
 * Formata custo unitário com até 4 casas (1 grama de chocolate custa centavos).
 * @example custo('0.036') // => 'R$ 0,036'
 */
export function custo(valor: string | number): string {
  return CUSTO.format(Number(valor));
}

/**
 * Formata data no padrão brasileiro.
 * @example data('2026-12-18T15:00:00Z') // => '18/12/2026'
 */
export function data(valor: string | Date): string {
  return DATA.format(new Date(valor));
}

/**
 * Data de hoje no formato do campo de data (AAAA-MM-DD), no fuso do navegador.
 */
export function hojeParaCampo(): string {
  const agora = new Date();
  return new Date(agora.getTime() - agora.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/**
 * Converte a data do campo (AAAA-MM-DD) para enviar à API.
 * Hoje → undefined (a API usa o horário exato); outro dia → meio-dia local,
 * para a data não "voltar um dia" por causa do fuso horário.
 */
export function dataParaApi(campo: string): string | undefined {
  if (!campo || campo === hojeParaCampo()) return undefined;
  return new Date(`${campo}T12:00:00`).toISOString();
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
  // Aceita o valor colado com "R$" e espaços (ex.: "R$ 20,00").
  const limpo = texto.replace(/R\$/gi, '').replace(/\s/g, '');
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

const DATA_HORA = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/**
 * Data e hora no padrão brasileiro.
 * @example dataHora('2026-12-25T02:59:00Z') // => '24/12/2026, 23:59' (horário de Brasília)
 */
export function dataHora(valor: string | Date): string {
  return DATA_HORA.format(new Date(valor));
}

/**
 * Data "de calendário" (sem hora), como a data de entrega.
 * Lê só o AAAA-MM-DD, para o fuso horário não mudar o dia.
 * @example dataDoDia('2026-12-24T00:00:00.000Z') // => '24/12/2026'
 */
export function dataDoDia(valor: string): string {
  const [ano, mes, dia] = valor.slice(0, 10).split('-');
  return `${dia}/${mes}/${ano}`;
}

/** Nomes legíveis para as escolhas do orçamento. */
export const NOME_PERSONALIZACAO: Record<string, string> = {
  RECHEIO: 'Recheio',
  PESO: 'Peso',
  TEMA: 'Tema',
  COR: 'Cor',
  DECORACAO: 'Decoração',
  TOPPER: 'Topper',
  MENSAGEM: 'Mensagem',
  OBSERVACAO: 'Observação',
};

export const NOME_PAGAMENTO: Record<string, string> = {
  PIX: 'Pix',
  DINHEIRO: 'Dinheiro',
  DEBITO: 'Cartão de débito',
  CREDITO: 'Cartão de crédito',
  TRANSFERENCIA: 'Transferência',
  OUTROS: 'Outros',
};

export const NOME_STATUS_PEDIDO: Record<string, string> = {
  AGUARDANDO_PRODUCAO: 'Aguardando produção',
  EM_PRODUCAO: 'Em produção',
  PRONTO: 'Pronto',
  SAIU_PARA_ENTREGA: 'Saiu para entrega',
  ENTREGUE: 'Entregue',
  FINALIZADO: 'Finalizado',
  CANCELADO: 'Cancelado',
};

export const NOME_STATUS_PAGAMENTO: Record<string, string> = {
  PENDENTE: 'A pagar',
  PARCIALMENTE_PAGO: 'Pago em parte',
  PAGO: 'Pago',
  CANCELADO: 'Cancelado',
  ESTORNADO: 'Estornado',
};

export const NOME_TRANSPORTE: Record<string, string> = {
  UBER: 'Uber',
  MOTOBOY: 'Motoboy',
  COMBUSTIVEL: 'Combustível',
  PROPRIO: 'Transporte próprio',
  OUTROS: 'Outros',
};

export const NOME_CUSTO_PEDIDO: Record<string, string> = {
  INGREDIENTES: 'Ingredientes',
  EMBALAGEM: 'Embalagem',
  MATERIAL: 'Material',
  TRANSPORTE: 'Transporte',
  TAXA_PAGAMENTO: 'Taxa de pagamento',
  OUTROS: 'Outros',
};

/**
 * Título do dia na agenda: "Hoje", "Amanhã" ou o dia da semana com a data.
 * @param dia - 'AAAA-MM-DD'
 * @param hoje - 'AAAA-MM-DD' de hoje (no fuso do navegador)
 */
export function tituloDoDia(dia: string, hoje: string): string {
  const [a, m, d] = dia.split('-').map(Number);
  const data = new Date(a, m - 1, d);
  const [ah, mh, dh] = hoje.split('-').map(Number);
  const diferenca = Math.round((data.getTime() - new Date(ah, mh - 1, dh).getTime()) / 86_400_000);
  const semana = data.toLocaleDateString('pt-BR', { weekday: 'long' });
  const curta = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  if (diferenca === 0) return `Hoje · ${semana}, ${curta}`;
  if (diferenca === 1) return `Amanhã · ${semana}, ${curta}`;
  if (diferenca === -1) return `Ontem · ${semana}, ${curta}`;
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${curta}`;
}
