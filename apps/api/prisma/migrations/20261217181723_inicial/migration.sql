-- CreateEnum
CREATE TYPE "StatusCadastro" AS ENUM ('ATIVO', 'INATIVO');

-- CreateEnum
CREATE TYPE "PerfilUsuario" AS ENUM ('ADMINISTRADOR', 'PRODUCAO', 'ENTREGA');

-- CreateEnum
CREATE TYPE "TipoMovimentacao" AS ENUM ('ENTRADA', 'CONSUMO', 'PERDA', 'AJUSTE', 'OUTROS');

-- CreateEnum
CREATE TYPE "OrigemMovimentacao" AS ENUM ('COMPRA', 'PEDIDO', 'PERDA', 'AJUSTE', 'OUTROS');

-- CreateEnum
CREATE TYPE "StatusOrcamento" AS ENUM ('AGUARDANDO_APROVACAO', 'APROVADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "StatusPedido" AS ENUM ('AGUARDANDO_PRODUCAO', 'EM_PRODUCAO', 'PRONTO', 'SAIU_PARA_ENTREGA', 'ENTREGUE', 'FINALIZADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "TipoDesconto" AS ENUM ('PERCENTUAL', 'VALOR');

-- CreateEnum
CREATE TYPE "TipoPersonalizacao" AS ENUM ('RECHEIO', 'PESO', 'TEMA', 'COR', 'DECORACAO', 'TOPPER', 'MENSAGEM', 'OBSERVACAO');

-- CreateEnum
CREATE TYPE "FormaPagamento" AS ENUM ('PIX', 'DINHEIRO', 'DEBITO', 'CREDITO', 'TRANSFERENCIA', 'OUTROS');

-- CreateEnum
CREATE TYPE "StatusPagamento" AS ENUM ('PENDENTE', 'PARCIALMENTE_PAGO', 'PAGO', 'CANCELADO', 'ESTORNADO');

-- CreateEnum
CREATE TYPE "TipoTransporte" AS ENUM ('UBER', 'MOTOBOY', 'COMBUSTIVEL', 'PROPRIO', 'OUTROS');

-- CreateEnum
CREATE TYPE "TipoCustoPedido" AS ENUM ('INGREDIENTES', 'EMBALAGEM', 'MATERIAL', 'TRANSPORTE', 'TAXA_PAGAMENTO', 'OUTROS');

-- CreateTable
CREATE TABLE "usuario" (
    "id" UUID NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "email" VARCHAR(160) NOT NULL,
    "senha_hash" VARCHAR(100) NOT NULL,
    "perfil" "PerfilUsuario" NOT NULL,
    "status" "StatusCadastro" NOT NULL DEFAULT 'ATIVO',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cliente" (
    "id" UUID NOT NULL,
    "codigo" VARCHAR(12) NOT NULL,
    "nome" VARCHAR(160) NOT NULL,
    "telefone" VARCHAR(20),
    "whatsapp" VARCHAR(20),
    "email" VARCHAR(160),
    "endereco" VARCHAR(300),
    "observacoes" TEXT,
    "status" "StatusCadastro" NOT NULL DEFAULT 'ATIVO',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fornecedor" (
    "id" UUID NOT NULL,
    "codigo" VARCHAR(12) NOT NULL,
    "nome" VARCHAR(160) NOT NULL,
    "telefone" VARCHAR(20),
    "email" VARCHAR(160),
    "observacoes" TEXT,
    "status" "StatusCadastro" NOT NULL DEFAULT 'ATIVO',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fornecedor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categoria_ingrediente" (
    "id" UUID NOT NULL,
    "nome" VARCHAR(80) NOT NULL,
    "status" "StatusCadastro" NOT NULL DEFAULT 'ATIVO',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "categoria_ingrediente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categoria_produto" (
    "id" UUID NOT NULL,
    "nome" VARCHAR(80) NOT NULL,
    "status" "StatusCadastro" NOT NULL DEFAULT 'ATIVO',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "categoria_produto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unidade_medida" (
    "id" UUID NOT NULL,
    "sigla" VARCHAR(10) NOT NULL,
    "nome" VARCHAR(40) NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "unidade_medida_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversao_unidade" (
    "id" UUID NOT NULL,
    "id_unidade_origem" UUID NOT NULL,
    "id_unidade_destino" UUID NOT NULL,
    "fator" DECIMAL(14,6) NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "conversao_unidade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ingrediente" (
    "id" UUID NOT NULL,
    "codigo" VARCHAR(12) NOT NULL,
    "nome" VARCHAR(160) NOT NULL,
    "id_categoria" UUID NOT NULL,
    "id_unidade_compra" UUID NOT NULL,
    "quantidade_por_embalagem" DECIMAL(14,4) NOT NULL,
    "id_unidade_consumo" UUID NOT NULL,
    "estoque_minimo" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "saldo_atual" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "custo_medio_atual" DECIMAL(14,6) NOT NULL DEFAULT 0,
    "status" "StatusCadastro" NOT NULL DEFAULT 'ATIVO',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ingrediente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "compra_ingrediente" (
    "id" UUID NOT NULL,
    "id_ingrediente" UUID NOT NULL,
    "id_fornecedor" UUID,
    "data_compra" TIMESTAMPTZ(3) NOT NULL,
    "quantidade_embalagens" DECIMAL(14,4) NOT NULL,
    "valor_total" DECIMAL(12,2) NOT NULL,
    "quantidade_consumo" DECIMAL(14,4) NOT NULL,
    "custo_unitario" DECIMAL(14,6) NOT NULL,
    "observacoes" TEXT,
    "id_usuario" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "compra_ingrediente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "historico_preco" (
    "id" UUID NOT NULL,
    "id_ingrediente" UUID NOT NULL,
    "id_compra" UUID NOT NULL,
    "data" TIMESTAMPTZ(3) NOT NULL,
    "custo_unitario" DECIMAL(14,6) NOT NULL,
    "custo_medio_resultante" DECIMAL(14,6) NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "historico_preco_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimentacao_estoque" (
    "id" UUID NOT NULL,
    "id_ingrediente" UUID NOT NULL,
    "tipo" "TipoMovimentacao" NOT NULL,
    "quantidade" DECIMAL(14,4) NOT NULL,
    "custo_unitario" DECIMAL(14,6) NOT NULL,
    "saldo_apos" DECIMAL(14,4) NOT NULL,
    "origem_tipo" "OrigemMovimentacao" NOT NULL,
    "origem_id" UUID,
    "data" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "observacoes" TEXT,
    "id_usuario" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "movimentacao_estoque_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "perda_estoque" (
    "id" UUID NOT NULL,
    "id_ingrediente" UUID NOT NULL,
    "quantidade" DECIMAL(14,4) NOT NULL,
    "motivo" VARCHAR(300) NOT NULL,
    "data" TIMESTAMPTZ(3) NOT NULL,
    "id_usuario" UUID NOT NULL,
    "custo_perda" DECIMAL(12,2) NOT NULL,
    "id_movimentacao" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "perda_estoque_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "produto" (
    "id" UUID NOT NULL,
    "codigo" VARCHAR(12) NOT NULL,
    "nome" VARCHAR(160) NOT NULL,
    "id_categoria" UUID NOT NULL,
    "descricao" TEXT,
    "unidade_venda" VARCHAR(20) NOT NULL,
    "status" "StatusCadastro" NOT NULL DEFAULT 'ATIVO',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "produto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "produto_variacao" (
    "id" UUID NOT NULL,
    "id_produto" UUID NOT NULL,
    "nome" VARCHAR(80) NOT NULL,
    "preco_venda" DECIMAL(12,2) NOT NULL,
    "status" "StatusCadastro" NOT NULL DEFAULT 'ATIVO',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "produto_variacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ficha_tecnica" (
    "id" UUID NOT NULL,
    "id_variacao" UUID NOT NULL,
    "rendimento" DECIMAL(14,4) NOT NULL DEFAULT 1,
    "observacoes" TEXT,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ficha_tecnica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ficha_tecnica_item" (
    "id" UUID NOT NULL,
    "id_ficha" UUID NOT NULL,
    "id_ingrediente" UUID NOT NULL,
    "quantidade" DECIMAL(14,4) NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ficha_tecnica_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orcamento" (
    "id" UUID NOT NULL,
    "numero" VARCHAR(12) NOT NULL,
    "id_cliente" UUID NOT NULL,
    "data_criacao" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "data_validade" TIMESTAMPTZ(3) NOT NULL,
    "status" "StatusOrcamento" NOT NULL DEFAULT 'AGUARDANDO_APROVACAO',
    "subtotal" DECIMAL(12,2) NOT NULL,
    "desconto_tipo" "TipoDesconto",
    "desconto_valor" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "entrega_data" DATE,
    "entrega_horario" VARCHAR(5),
    "entrega_endereco" VARCHAR(300),
    "entrega_valor" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "entrega_observacoes" TEXT,
    "total" DECIMAL(12,2) NOT NULL,
    "forma_pagamento" "FormaPagamento",
    "observacoes" TEXT,
    "id_orcamento_origem" UUID,
    "id_usuario" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "orcamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orcamento_item" (
    "id" UUID NOT NULL,
    "id_orcamento" UUID NOT NULL,
    "id_variacao" UUID NOT NULL,
    "quantidade" DECIMAL(14,4) NOT NULL,
    "preco_unitario" DECIMAL(12,2) NOT NULL,
    "valor_personalizacoes" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_item" DECIMAL(12,2) NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "orcamento_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orcamento_item_personalizacao" (
    "id" UUID NOT NULL,
    "id_item" UUID NOT NULL,
    "tipo" "TipoPersonalizacao" NOT NULL,
    "descricao" VARCHAR(300) NOT NULL,
    "valor_adicional" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "orcamento_item_personalizacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria_cancelamento_orcamento" (
    "id" UUID NOT NULL,
    "id_orcamento" UUID NOT NULL,
    "numero_orcamento" VARCHAR(12) NOT NULL,
    "id_cliente" UUID NOT NULL,
    "data_cancelamento" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_usuario" UUID NOT NULL,
    "motivo_cancelamento" VARCHAR(500) NOT NULL,
    "valor_total" DECIMAL(12,2) NOT NULL,
    "data_criacao_orcamento" TIMESTAMPTZ(3) NOT NULL,
    "data_validade" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "auditoria_cancelamento_orcamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pedido" (
    "id" UUID NOT NULL,
    "numero" VARCHAR(12) NOT NULL,
    "id_orcamento" UUID NOT NULL,
    "id_cliente" UUID NOT NULL,
    "status" "StatusPedido" NOT NULL DEFAULT 'AGUARDANDO_PRODUCAO',
    "subtotal" DECIMAL(12,2) NOT NULL,
    "desconto_tipo" "TipoDesconto",
    "desconto_valor" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "entrega_data" DATE,
    "entrega_horario" VARCHAR(5),
    "entrega_endereco" VARCHAR(300),
    "entrega_valor" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "entrega_observacoes" TEXT,
    "total" DECIMAL(12,2) NOT NULL,
    "status_pagamento" "StatusPagamento" NOT NULL DEFAULT 'PENDENTE',
    "observacoes" TEXT,
    "data_inicio_producao" TIMESTAMPTZ(3),
    "data_finalizacao" TIMESTAMPTZ(3),
    "custo_total_congelado" DECIMAL(12,2),
    "lucro_congelado" DECIMAL(12,2),
    "margem_congelada" DECIMAL(7,2),
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "pedido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pedido_item" (
    "id" UUID NOT NULL,
    "id_pedido" UUID NOT NULL,
    "id_variacao" UUID NOT NULL,
    "quantidade" DECIMAL(14,4) NOT NULL,
    "preco_unitario" DECIMAL(12,2) NOT NULL,
    "valor_personalizacoes" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_item" DECIMAL(12,2) NOT NULL,
    "custo_unitario_congelado" DECIMAL(14,6),
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "pedido_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pedido_item_personalizacao" (
    "id" UUID NOT NULL,
    "id_item" UUID NOT NULL,
    "tipo" "TipoPersonalizacao" NOT NULL,
    "descricao" VARCHAR(300) NOT NULL,
    "valor_adicional" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "pedido_item_personalizacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pagamento" (
    "id" UUID NOT NULL,
    "id_pedido" UUID NOT NULL,
    "forma" "FormaPagamento" NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "taxa" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "data_pagamento" TIMESTAMPTZ(3) NOT NULL,
    "status" "StatusPagamento" NOT NULL DEFAULT 'PAGO',
    "observacoes" TEXT,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "pagamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transporte" (
    "id" UUID NOT NULL,
    "id_pedido" UUID NOT NULL,
    "tipo" "TipoTransporte" NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "data" TIMESTAMPTZ(3) NOT NULL,
    "observacoes" TEXT,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "transporte_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custo_pedido" (
    "id" UUID NOT NULL,
    "id_pedido" UUID NOT NULL,
    "tipo" "TipoCustoPedido" NOT NULL,
    "descricao" VARCHAR(300) NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "origem_tipo" VARCHAR(40),
    "origem_id" UUID,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "custo_pedido_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuario_email_key" ON "usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "cliente_codigo_key" ON "cliente"("codigo");

-- CreateIndex
CREATE INDEX "cliente_nome_idx" ON "cliente"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "fornecedor_codigo_key" ON "fornecedor"("codigo");

-- CreateIndex
CREATE INDEX "fornecedor_nome_idx" ON "fornecedor"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "categoria_ingrediente_nome_key" ON "categoria_ingrediente"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "categoria_produto_nome_key" ON "categoria_produto"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "unidade_medida_sigla_key" ON "unidade_medida"("sigla");

-- CreateIndex
CREATE UNIQUE INDEX "conversao_unidade_id_unidade_origem_id_unidade_destino_key" ON "conversao_unidade"("id_unidade_origem", "id_unidade_destino");

-- CreateIndex
CREATE UNIQUE INDEX "ingrediente_codigo_key" ON "ingrediente"("codigo");

-- CreateIndex
CREATE INDEX "ingrediente_nome_idx" ON "ingrediente"("nome");

-- CreateIndex
CREATE INDEX "ingrediente_id_categoria_idx" ON "ingrediente"("id_categoria");

-- CreateIndex
CREATE INDEX "compra_ingrediente_id_ingrediente_data_compra_idx" ON "compra_ingrediente"("id_ingrediente", "data_compra");

-- CreateIndex
CREATE UNIQUE INDEX "historico_preco_id_compra_key" ON "historico_preco"("id_compra");

-- CreateIndex
CREATE INDEX "historico_preco_id_ingrediente_data_idx" ON "historico_preco"("id_ingrediente", "data");

-- CreateIndex
CREATE INDEX "movimentacao_estoque_id_ingrediente_data_idx" ON "movimentacao_estoque"("id_ingrediente", "data");

-- CreateIndex
CREATE INDEX "movimentacao_estoque_origem_tipo_origem_id_idx" ON "movimentacao_estoque"("origem_tipo", "origem_id");

-- CreateIndex
CREATE UNIQUE INDEX "perda_estoque_id_movimentacao_key" ON "perda_estoque"("id_movimentacao");

-- CreateIndex
CREATE INDEX "perda_estoque_id_ingrediente_data_idx" ON "perda_estoque"("id_ingrediente", "data");

-- CreateIndex
CREATE UNIQUE INDEX "produto_codigo_key" ON "produto"("codigo");

-- CreateIndex
CREATE INDEX "produto_nome_idx" ON "produto"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "produto_variacao_id_produto_nome_key" ON "produto_variacao"("id_produto", "nome");

-- CreateIndex
CREATE INDEX "ficha_tecnica_id_variacao_idx" ON "ficha_tecnica"("id_variacao");

-- CreateIndex
CREATE UNIQUE INDEX "ficha_tecnica_item_id_ficha_id_ingrediente_key" ON "ficha_tecnica_item"("id_ficha", "id_ingrediente");

-- CreateIndex
CREATE UNIQUE INDEX "orcamento_numero_key" ON "orcamento"("numero");

-- CreateIndex
CREATE INDEX "orcamento_status_data_validade_idx" ON "orcamento"("status", "data_validade");

-- CreateIndex
CREATE INDEX "orcamento_id_cliente_idx" ON "orcamento"("id_cliente");

-- CreateIndex
CREATE INDEX "orcamento_item_id_orcamento_idx" ON "orcamento_item"("id_orcamento");

-- CreateIndex
CREATE INDEX "orcamento_item_personalizacao_id_item_idx" ON "orcamento_item_personalizacao"("id_item");

-- CreateIndex
CREATE UNIQUE INDEX "auditoria_cancelamento_orcamento_id_orcamento_key" ON "auditoria_cancelamento_orcamento"("id_orcamento");

-- CreateIndex
CREATE UNIQUE INDEX "pedido_numero_key" ON "pedido"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "pedido_id_orcamento_key" ON "pedido"("id_orcamento");

-- CreateIndex
CREATE INDEX "pedido_entrega_data_entrega_horario_idx" ON "pedido"("entrega_data", "entrega_horario");

-- CreateIndex
CREATE INDEX "pedido_status_idx" ON "pedido"("status");

-- CreateIndex
CREATE INDEX "pedido_id_cliente_idx" ON "pedido"("id_cliente");

-- CreateIndex
CREATE INDEX "pedido_item_id_pedido_idx" ON "pedido_item"("id_pedido");

-- CreateIndex
CREATE INDEX "pedido_item_id_variacao_idx" ON "pedido_item"("id_variacao");

-- CreateIndex
CREATE INDEX "pedido_item_personalizacao_id_item_idx" ON "pedido_item_personalizacao"("id_item");

-- CreateIndex
CREATE INDEX "pagamento_id_pedido_idx" ON "pagamento"("id_pedido");

-- CreateIndex
CREATE INDEX "transporte_id_pedido_idx" ON "transporte"("id_pedido");

-- CreateIndex
CREATE INDEX "custo_pedido_id_pedido_idx" ON "custo_pedido"("id_pedido");

-- AddForeignKey
ALTER TABLE "conversao_unidade" ADD CONSTRAINT "conversao_unidade_id_unidade_origem_fkey" FOREIGN KEY ("id_unidade_origem") REFERENCES "unidade_medida"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversao_unidade" ADD CONSTRAINT "conversao_unidade_id_unidade_destino_fkey" FOREIGN KEY ("id_unidade_destino") REFERENCES "unidade_medida"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ingrediente" ADD CONSTRAINT "ingrediente_id_categoria_fkey" FOREIGN KEY ("id_categoria") REFERENCES "categoria_ingrediente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ingrediente" ADD CONSTRAINT "ingrediente_id_unidade_compra_fkey" FOREIGN KEY ("id_unidade_compra") REFERENCES "unidade_medida"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ingrediente" ADD CONSTRAINT "ingrediente_id_unidade_consumo_fkey" FOREIGN KEY ("id_unidade_consumo") REFERENCES "unidade_medida"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compra_ingrediente" ADD CONSTRAINT "compra_ingrediente_id_ingrediente_fkey" FOREIGN KEY ("id_ingrediente") REFERENCES "ingrediente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compra_ingrediente" ADD CONSTRAINT "compra_ingrediente_id_fornecedor_fkey" FOREIGN KEY ("id_fornecedor") REFERENCES "fornecedor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compra_ingrediente" ADD CONSTRAINT "compra_ingrediente_id_usuario_fkey" FOREIGN KEY ("id_usuario") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historico_preco" ADD CONSTRAINT "historico_preco_id_ingrediente_fkey" FOREIGN KEY ("id_ingrediente") REFERENCES "ingrediente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historico_preco" ADD CONSTRAINT "historico_preco_id_compra_fkey" FOREIGN KEY ("id_compra") REFERENCES "compra_ingrediente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimentacao_estoque" ADD CONSTRAINT "movimentacao_estoque_id_ingrediente_fkey" FOREIGN KEY ("id_ingrediente") REFERENCES "ingrediente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimentacao_estoque" ADD CONSTRAINT "movimentacao_estoque_id_usuario_fkey" FOREIGN KEY ("id_usuario") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "perda_estoque" ADD CONSTRAINT "perda_estoque_id_ingrediente_fkey" FOREIGN KEY ("id_ingrediente") REFERENCES "ingrediente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "perda_estoque" ADD CONSTRAINT "perda_estoque_id_usuario_fkey" FOREIGN KEY ("id_usuario") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "perda_estoque" ADD CONSTRAINT "perda_estoque_id_movimentacao_fkey" FOREIGN KEY ("id_movimentacao") REFERENCES "movimentacao_estoque"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produto" ADD CONSTRAINT "produto_id_categoria_fkey" FOREIGN KEY ("id_categoria") REFERENCES "categoria_produto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produto_variacao" ADD CONSTRAINT "produto_variacao_id_produto_fkey" FOREIGN KEY ("id_produto") REFERENCES "produto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_tecnica" ADD CONSTRAINT "ficha_tecnica_id_variacao_fkey" FOREIGN KEY ("id_variacao") REFERENCES "produto_variacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_tecnica_item" ADD CONSTRAINT "ficha_tecnica_item_id_ficha_fkey" FOREIGN KEY ("id_ficha") REFERENCES "ficha_tecnica"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_tecnica_item" ADD CONSTRAINT "ficha_tecnica_item_id_ingrediente_fkey" FOREIGN KEY ("id_ingrediente") REFERENCES "ingrediente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orcamento" ADD CONSTRAINT "orcamento_id_cliente_fkey" FOREIGN KEY ("id_cliente") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orcamento" ADD CONSTRAINT "orcamento_id_usuario_fkey" FOREIGN KEY ("id_usuario") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orcamento" ADD CONSTRAINT "orcamento_id_orcamento_origem_fkey" FOREIGN KEY ("id_orcamento_origem") REFERENCES "orcamento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orcamento_item" ADD CONSTRAINT "orcamento_item_id_orcamento_fkey" FOREIGN KEY ("id_orcamento") REFERENCES "orcamento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orcamento_item" ADD CONSTRAINT "orcamento_item_id_variacao_fkey" FOREIGN KEY ("id_variacao") REFERENCES "produto_variacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orcamento_item_personalizacao" ADD CONSTRAINT "orcamento_item_personalizacao_id_item_fkey" FOREIGN KEY ("id_item") REFERENCES "orcamento_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria_cancelamento_orcamento" ADD CONSTRAINT "auditoria_cancelamento_orcamento_id_orcamento_fkey" FOREIGN KEY ("id_orcamento") REFERENCES "orcamento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria_cancelamento_orcamento" ADD CONSTRAINT "auditoria_cancelamento_orcamento_id_usuario_fkey" FOREIGN KEY ("id_usuario") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedido" ADD CONSTRAINT "pedido_id_orcamento_fkey" FOREIGN KEY ("id_orcamento") REFERENCES "orcamento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedido" ADD CONSTRAINT "pedido_id_cliente_fkey" FOREIGN KEY ("id_cliente") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedido_item" ADD CONSTRAINT "pedido_item_id_pedido_fkey" FOREIGN KEY ("id_pedido") REFERENCES "pedido"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedido_item" ADD CONSTRAINT "pedido_item_id_variacao_fkey" FOREIGN KEY ("id_variacao") REFERENCES "produto_variacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedido_item_personalizacao" ADD CONSTRAINT "pedido_item_personalizacao_id_item_fkey" FOREIGN KEY ("id_item") REFERENCES "pedido_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagamento" ADD CONSTRAINT "pagamento_id_pedido_fkey" FOREIGN KEY ("id_pedido") REFERENCES "pedido"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transporte" ADD CONSTRAINT "transporte_id_pedido_fkey" FOREIGN KEY ("id_pedido") REFERENCES "pedido"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custo_pedido" ADD CONSTRAINT "custo_pedido_id_pedido_fkey" FOREIGN KEY ("id_pedido") REFERENCES "pedido"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
