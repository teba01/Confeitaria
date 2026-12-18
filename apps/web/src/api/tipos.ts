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
  /** Só a data da foto; a imagem vem de GET /produtos/:id/imagem. */
  imagem: { atualizado_em: string } | null;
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

// ---------------------------------------------------------------------------
// Fase 4 — orçamentos
// ---------------------------------------------------------------------------

/** Situação mostrada: VENCIDO é calculado pela validade (não é gravado). */
export type SituacaoOrcamento = 'AGUARDANDO_APROVACAO' | 'VENCIDO' | 'APROVADO' | 'CANCELADO';
export type TipoPersonalizacao = 'RECHEIO' | 'PESO' | 'TEMA' | 'COR' | 'DECORACAO' | 'TOPPER' | 'MENSAGEM' | 'OBSERVACAO';
export type FormaPagamento = 'PIX' | 'DINHEIRO' | 'DEBITO' | 'CREDITO' | 'TRANSFERENCIA' | 'OUTROS';
export type TipoDesconto = 'PERCENTUAL' | 'VALOR';

export interface PersonalizacaoOrcamento {
  id: string;
  tipo: TipoPersonalizacao;
  descricao: string;
  valor_adicional: string;
}

export interface ItemOrcamento {
  id: string;
  quantidade: string;
  preco_unitario: string;
  valor_personalizacoes: string;
  total_item: string;
  variacao: {
    id: string;
    nome: string;
    status: Status;
    produto: { id: string; codigo: string; nome: string; unidade_venda: string; status: Status; imagem: { atualizado_em: string } | null };
  };
  personalizacoes: PersonalizacaoOrcamento[];
}

/** Linha da lista de orçamentos. */
export interface OrcamentoResumo {
  id: string;
  numero: string;
  data_criacao: string;
  data_validade: string;
  situacao: SituacaoOrcamento;
  total: string;
  cliente: { id: string; nome: string; whatsapp: string | null; telefone: string | null };
  pedido: { id: string; numero: string } | null;
  _count: { itens: number };
}

/** Orçamento completo (tela de detalhe e PDF). */
export interface Orcamento {
  id: string;
  numero: string;
  situacao: SituacaoOrcamento;
  data_criacao: string;
  data_validade: string;
  subtotal: string;
  desconto_tipo: TipoDesconto | null;
  desconto_valor: string;
  desconto_calculado: string;
  entrega_data: string | null;
  entrega_horario: string | null;
  entrega_endereco: string | null;
  entrega_valor: string;
  entrega_observacoes: string | null;
  total: string;
  forma_pagamento: FormaPagamento | null;
  observacoes: string | null;
  cliente: Cliente;
  usuario: { nome: string };
  itens: ItemOrcamento[];
  auditoria: { motivo_cancelamento: string; data_cancelamento: string; usuario: { nome: string } } | null;
  pedido: { id: string; numero: string; status: string } | null;
  orcamento_origem: { id: string; numero: string } | null;
  reutilizacoes: { id: string; numero: string }[];
}

// ---------------------------------------------------------------------------
// Fase 3 — ficha técnica e custos
// ---------------------------------------------------------------------------

export type TipoCustoFicha = 'EMBALAGEM' | 'CAIXA' | 'TOPPER' | 'DECORACAO' | 'OUTROS';

/** Custo calculado da ficha. Lucro e margem vêm null para quem não é administrador. */
export interface CalculoFicha {
  custoIngredientes: string;
  custoDireto: string;
  custoReceita: string;
  custoUnitario: string;
  lucro: string | null;
  margem: number | null;
}

export interface FichaTecnica {
  id: string;
  rendimento: string;
  observacoes: string | null;
  ativa: boolean;
  criado_em: string;
  itens: {
    id: string;
    quantidade: string;
    custo: string;
    ingrediente: { id: string; codigo: string; nome: string; status: Status; custo_medio_atual: string; unidade_consumo: { sigla: string } };
  }[];
  custos: { id: string; tipo: TipoCustoFicha; descricao: string; valor: string }[];
  calculo: CalculoFicha;
  avisos: string[];
}

export interface FichaDaVariacao {
  variacao: {
    id: string;
    nome: string;
    preco_venda: string;
    status: Status;
    produto: { id: string; codigo: string; nome: string; unidade_venda: string };
  };
  ficha: FichaTecnica | null;
}

export interface LinhaCusto {
  idVariacao: string;
  variacao: string;
  produto: { id: string; codigo: string; nome: string; categoria: { nome: string }; imagem: { atualizado_em: string } | null };
  preco: string;
  temFicha: boolean;
  custoUnitario: string | null;
  lucro: string | null;
  margem: number | null;
  avisos: string[];
}

export interface VisaoCustos {
  linhas: LinhaCusto[];
  totais: { variacoes: number; semFicha: number; margemMedia: number | null };
}
