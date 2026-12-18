-- CreateEnum
CREATE TYPE "TipoCustoFicha" AS ENUM ('EMBALAGEM', 'CAIXA', 'TOPPER', 'DECORACAO', 'OUTROS');

-- CreateTable
CREATE TABLE "ficha_tecnica_custo" (
    "id" UUID NOT NULL,
    "id_ficha" UUID NOT NULL,
    "tipo" "TipoCustoFicha" NOT NULL,
    "descricao" VARCHAR(120) NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ficha_tecnica_custo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ficha_tecnica_custo_id_ficha_idx" ON "ficha_tecnica_custo"("id_ficha");

-- AddForeignKey
ALTER TABLE "ficha_tecnica_custo" ADD CONSTRAINT "ficha_tecnica_custo_id_ficha_fkey" FOREIGN KEY ("id_ficha") REFERENCES "ficha_tecnica"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Valor de custo direto não pode ser negativo (Seção 11).
ALTER TABLE ficha_tecnica_custo ADD CONSTRAINT ck_ficha_custo_valor CHECK (valor >= 0);
