-- AlterTable
ALTER TABLE "pedido" ADD COLUMN     "data_cancelamento" TIMESTAMPTZ(3),
ADD COLUMN     "motivo_cancelamento" TEXT;

-- CreateTable
CREATE TABLE "pedido_historico" (
    "id" UUID NOT NULL,
    "id_pedido" UUID NOT NULL,
    "status_de" "StatusPedido",
    "status_para" "StatusPedido" NOT NULL,
    "id_usuario" UUID NOT NULL,
    "observacao" TEXT,
    "data" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pedido_historico_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pedido_historico_id_pedido_data_idx" ON "pedido_historico"("id_pedido", "data");

-- AddForeignKey
ALTER TABLE "pedido_historico" ADD CONSTRAINT "pedido_historico_id_pedido_fkey" FOREIGN KEY ("id_pedido") REFERENCES "pedido"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedido_historico" ADD CONSTRAINT "pedido_historico_id_usuario_fkey" FOREIGN KEY ("id_usuario") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Histórico de status do pedido: só inserção (Seção 25 — rastreabilidade).
CREATE OR REPLACE FUNCTION fn_pedido_historico_imutavel()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'O histórico do pedido não pode ser alterado nem apagado.' USING ERRCODE = 'P0001';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_pedido_historico_imutavel
  BEFORE UPDATE OR DELETE ON pedido_historico
  FOR EACH ROW EXECUTE FUNCTION fn_pedido_historico_imutavel();

-- Custos do pedido não podem ser negativos (o transporte já tinha essa regra).
ALTER TABLE custo_pedido ADD CONSTRAINT ck_custo_pedido_valor CHECK (valor >= 0);

-- Pedidos aprovados antes desta versão ganham o registro inicial no histórico.
INSERT INTO pedido_historico (id, id_pedido, status_de, status_para, id_usuario, observacao, data)
SELECT gen_random_uuid(), p.id, NULL, p.status, o.id_usuario, 'Pedido criado na aprovação do orçamento', p.criado_em
FROM pedido p JOIN orcamento o ON o.id = p.id_orcamento;
