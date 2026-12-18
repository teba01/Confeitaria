-- CreateTable
CREATE TABLE "produto_imagem" (
    "id_produto" UUID NOT NULL,
    "conteudo" BYTEA NOT NULL,
    "tipo" VARCHAR(20) NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "produto_imagem_pkey" PRIMARY KEY ("id_produto")
);

-- AddForeignKey
ALTER TABLE "produto_imagem" ADD CONSTRAINT "produto_imagem_id_produto_fkey" FOREIGN KEY ("id_produto") REFERENCES "produto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
