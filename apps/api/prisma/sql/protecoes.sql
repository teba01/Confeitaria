-- =============================================================================
-- PROTEÇÕES NO BANCO DE DADOS
-- =============================================================================
-- Regras que o Prisma não consegue expressar no schema.prisma.
-- São a segunda camada de proteção: mesmo que o código da aplicação falhe,
-- o banco recusa o dado inválido.
--
-- Já incluído na migração prisma/migrations/*_protecoes (aplicada por `prisma migrate deploy`).
-- Este arquivo é a cópia de referência; ao alterar uma proteção, crie uma nova migração.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Auditoria de cancelamento inalterável (Seção 17 e Regra 38)
--    Qualquer UPDATE ou DELETE na tabela é recusado.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_bloquear_alteracao_auditoria()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Registro de auditoria não pode ser alterado nem excluído.'
    USING ERRCODE = 'P0001';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_auditoria_imutavel ON auditoria_cancelamento_orcamento;
CREATE TRIGGER trg_auditoria_imutavel
  BEFORE UPDATE OR DELETE ON auditoria_cancelamento_orcamento
  FOR EACH ROW EXECUTE FUNCTION fn_bloquear_alteracao_auditoria();

-- -----------------------------------------------------------------------------
-- 2. Tabelas somente inclusão: histórico de preço, compras e movimentações
--    (Seções 5 e 6). Não podem ser alteradas nem excluídas.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_bloquear_alteracao_historico()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Registro histórico (%) não pode ser alterado nem excluído.', TG_TABLE_NAME
    USING ERRCODE = 'P0001';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_historico_preco_imutavel ON historico_preco;
CREATE TRIGGER trg_historico_preco_imutavel
  BEFORE UPDATE OR DELETE ON historico_preco
  FOR EACH ROW EXECUTE FUNCTION fn_bloquear_alteracao_historico();

DROP TRIGGER IF EXISTS trg_compra_imutavel ON compra_ingrediente;
CREATE TRIGGER trg_compra_imutavel
  BEFORE UPDATE OR DELETE ON compra_ingrediente
  FOR EACH ROW EXECUTE FUNCTION fn_bloquear_alteracao_historico();

DROP TRIGGER IF EXISTS trg_movimentacao_imutavel ON movimentacao_estoque;
CREATE TRIGGER trg_movimentacao_imutavel
  BEFORE UPDATE OR DELETE ON movimentacao_estoque
  FOR EACH ROW EXECUTE FUNCTION fn_bloquear_alteracao_historico();

-- -----------------------------------------------------------------------------
-- 3. Custo congelado do pedido (Seção 28)
--    Depois de finalizado (data_finalizacao preenchida), custo, lucro, margem,
--    valores e status do pedido não mudam mais.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_congelar_pedido_finalizado()
RETURNS trigger AS $$
BEGIN
  IF OLD.data_finalizacao IS NOT NULL AND (
       NEW.custo_total_congelado IS DISTINCT FROM OLD.custo_total_congelado
    OR NEW.lucro_congelado       IS DISTINCT FROM OLD.lucro_congelado
    OR NEW.margem_congelada      IS DISTINCT FROM OLD.margem_congelada
    OR NEW.total                 IS DISTINCT FROM OLD.total
    OR NEW.subtotal              IS DISTINCT FROM OLD.subtotal
    OR NEW.status                IS DISTINCT FROM OLD.status
  ) THEN
    RAISE EXCEPTION 'Pedido % já foi finalizado: custo e lucro estão congelados.', OLD.numero
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_pedido_congelado ON pedido;
CREATE TRIGGER trg_pedido_congelado
  BEFORE UPDATE ON pedido
  FOR EACH ROW EXECUTE FUNCTION fn_congelar_pedido_finalizado();

-- -----------------------------------------------------------------------------
-- 4. Apenas uma ficha técnica ativa por variação (Seção 10)
-- -----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS ux_ficha_tecnica_ativa_por_variacao
  ON ficha_tecnica (id_variacao) WHERE ativa = true;

-- -----------------------------------------------------------------------------
-- 5. Restrições de valores (CHECK)
-- -----------------------------------------------------------------------------
ALTER TABLE ingrediente
  ADD CONSTRAINT ck_ingrediente_qtd_embalagem CHECK (quantidade_por_embalagem > 0),
  ADD CONSTRAINT ck_ingrediente_estoque_minimo CHECK (estoque_minimo >= 0),
  ADD CONSTRAINT ck_ingrediente_codigo CHECK (codigo ~ '^ING-[0-9]{6}$');

ALTER TABLE produto
  ADD CONSTRAINT ck_produto_codigo CHECK (codigo ~ '^PRO-[0-9]{6}$');

ALTER TABLE cliente
  ADD CONSTRAINT ck_cliente_codigo CHECK (codigo ~ '^CLI-[0-9]{6}$');

ALTER TABLE fornecedor
  ADD CONSTRAINT ck_fornecedor_codigo CHECK (codigo ~ '^FOR-[0-9]{6}$');

ALTER TABLE conversao_unidade
  ADD CONSTRAINT ck_conversao_fator CHECK (fator > 0);

ALTER TABLE produto_variacao
  ADD CONSTRAINT ck_variacao_preco CHECK (preco_venda >= 0);

ALTER TABLE ficha_tecnica
  ADD CONSTRAINT ck_ficha_rendimento CHECK (rendimento > 0);

ALTER TABLE ficha_tecnica_item
  ADD CONSTRAINT ck_ficha_item_quantidade CHECK (quantidade > 0);

ALTER TABLE compra_ingrediente
  ADD CONSTRAINT ck_compra_valores CHECK (
    quantidade_embalagens > 0 AND valor_total > 0 AND quantidade_consumo > 0 AND custo_unitario > 0
  );

ALTER TABLE perda_estoque
  ADD CONSTRAINT ck_perda_quantidade CHECK (quantidade > 0);

ALTER TABLE orcamento
  ADD CONSTRAINT ck_orcamento_validade CHECK (data_validade > data_criacao),
  ADD CONSTRAINT ck_orcamento_valores CHECK (subtotal >= 0 AND total >= 0 AND desconto_valor >= 0 AND entrega_valor >= 0),
  ADD CONSTRAINT ck_orcamento_numero CHECK (numero ~ '^ORC-[0-9]{6,}$');

ALTER TABLE orcamento_item
  ADD CONSTRAINT ck_orcamento_item_quantidade CHECK (quantidade > 0);

ALTER TABLE pedido
  ADD CONSTRAINT ck_pedido_valores CHECK (subtotal >= 0 AND total >= 0 AND desconto_valor >= 0 AND entrega_valor >= 0),
  ADD CONSTRAINT ck_pedido_numero CHECK (numero ~ '^PED-[0-9]{6,}$');

ALTER TABLE pedido_item
  ADD CONSTRAINT ck_pedido_item_quantidade CHECK (quantidade > 0);

ALTER TABLE pagamento
  ADD CONSTRAINT ck_pagamento_valor CHECK (valor > 0 AND taxa >= 0);

ALTER TABLE transporte
  ADD CONSTRAINT ck_transporte_valor CHECK (valor >= 0);

-- -----------------------------------------------------------------------------
-- 6. Numeração sequencial de orçamentos e pedidos (Seção 15: ORC-000125 → PED-000087)
--    Sequências do PostgreSQL são seguras com vários usuários ao mesmo tempo.
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS seq_numero_orcamento START 1;
CREATE SEQUENCE IF NOT EXISTS seq_numero_pedido START 1;
