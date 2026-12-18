/**
 * Formatos dos dados que a API devolve. Valores decimais (preços,
 * quantidades) chegam como texto ("90.5") para não perder precisão.
 */

export type Status = 'ATIVO' | 'INATIVO';
export type Perfil = 'ADMINISTRADOR' | 'PRODUCAO' | 'ENTREGA';

export interface Paginado<T> {
  itens: T[];
  total: number;
  pagina: number;
  limite: number;
}

export interface UsuarioLogado {
  id: string;
  nome: string;
  email: string;
  perfil: Perfil;
}

export interface Usuario extends UsuarioLogado {
  status: Status;
  criado_em: string;
}

export interface Unidade {
  id: string;
  sigla: string;
  nome: string;
}

export interface Categoria {
  id: string;
  nome: string;
  status: Status;
}

export interface Cliente {
  id: string;
  codigo: string;
  nome: string;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  endereco: string | null;
  observacoes: string | null;
  status: Status;
}

export interface Fornecedor {
  id: string;
  codigo: string;
  nome: string;
  telefone: string | null;
  email: string | null;
  observacoes: string | null;
  status: Status;
}

export interface Ingrediente {
  id: string;
  codigo: string;
  nome: string;
  id_categoria: string;
  quantidade_por_embalagem: string;
  estoque_minimo: string;
  saldo_atual: string;
  custo_medio_atual: string;
  status: Status;
  categoria: { id: string; nome: string };
  unidade_compra: Unidade;
  unidade_consumo: Unidade;
}

export interface Variacao {
  id: string;
  nome: string;
  preco_venda: string;
  status: Status;
}

export interface Produto {
  id: string;
  codigo: string;
  nome: string;
  id_categoria: string;
  descricao: string | null;
  unidade_venda: string;
  status: Status;
  categoria: { id: string; nome: string };
  variacoes: Variacao[];
}

// ---------------------------------------------------------------------------
// Fase 2 — compras e estoque
// ---------------------------------------------------------------------------

export type TipoMovimentacao = 'ENTRADA' | 'CONSUMO' | 'PERDA' | 'AJUSTE' | 'OUTROS';

export interface Compra {
  id: string;
  data_compra: string;
  quantidade_embalagens: string;
  valor_total: string;
  quantidade_consumo: string;
  custo_unitario: string;
  observacoes: string | null;
  ingrediente: { id: string; codigo: string; nome: string; unidade_compra: { sigla: string }; unidade_consumo: { sigla: string } };
  fornecedor: { id: string; nome: string } | null;
  usuario: { nome: string };
}

/** Efeito de uma operação no estoque (resposta de compra, perda e ajuste). */
export interface EfeitoEstoque {
  saldoAnterior: string;
  saldoApos: string;
  custoMedioApos: string;
  abaixoDoMinimo: boolean;
  saldoNegativo: boolean;
}

export interface ItemEstoque {
  id: string;
  codigo: string;
  nome: string;
  categoria: string;
  unidade: string;
  saldo: string;
  estoqueMinimo: string;
  custoMedio: string;
  valorEmEstoque: string;
  abaixoDoMinimo: boolean;
  negativo: boolean;
}

export interface ResumoEstoque {
  itens: ItemEstoque[];
  totais: { ingredientes: number; abaixoDoMinimo: number; negativos: number; valorEmEstoque: string };
}

export interface HistoricoPrecos {
  ingrediente: { id: string; nome: string; unidade: string };
  custoMedioAtual: string;
  variacaoTotal: number | null;
  pontos: Array<{
    data: string;
    custoUnitario: string;
    custoMedioResultante: string;
    variacaoPercentual: number | null;
    fornecedor: string | null;
    quantidade: string;
    valorTotal: string;
  }>;
}

export interface Movimentacao {
  id: string;
  tipo: TipoMovimentacao;
  quantidade: string;
  custo_unitario: string;
  saldo_apos: string;
  data: string;
  observacoes: string | null;
  ingrediente: { nome: string; unidade_consumo: { sigla: string } };
  usuario: { nome: string };
}
