import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TipoMovimentacao } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxDate,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ParametrosListagemDto } from '../../../comum/listagem/listagem';
import { CampoTextoOpcional } from '../../../comum/validacao/campos';
import { aparar, paraBooleano } from '../../../comum/validacao/transformacoes';

const QUANTIDADE = { maxDecimalPlaces: 4 };
const DINHEIRO = { maxDecimalPlaces: 2 };
const MAXIMO = 1_000_000;

/**
 * Data opcional (texto ISO, ex.: '2026-12-18') convertida em Date.
 * Datas futuras são recusadas: compra e perda registram o que já aconteceu.
 */
function CampoDataPassada() {
  return applyDecorators(
    IsOptional(),
    Type(() => Date),
    IsDate({ message: 'Data inválida.' }),
    MaxDate(() => new Date(Date.now() + 60_000), { message: 'A data não pode ser no futuro.' }),
  );
}

/** Dados de uma compra (Seção 5). O sistema calcula a quantidade e o custo unitário. */
export class RegistrarCompraDto {
  @ApiProperty({ format: 'uuid', description: 'Ingrediente comprado' })
  @IsUUID('4', { message: 'Ingrediente inválido.' })
  idIngrediente: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Fornecedor (opcional)' })
  @IsOptional()
  @IsUUID('4', { message: 'Fornecedor inválido.' })
  idFornecedor?: string;

  @ApiProperty({ example: 2, description: 'Quantas unidades de compra (ex.: 2 placas, 3 kg)' })
  @Type(() => Number)
  @IsNumber(QUANTIDADE, { message: 'Quantidade comprada: use um número com até 4 casas decimais.' })
  @IsPositive({ message: 'A quantidade comprada deve ser maior que zero.' })
  @Max(MAXIMO)
  quantidadeEmbalagens: number;

  @ApiProperty({ example: 48, description: 'Valor total pago, em reais' })
  @Type(() => Number)
  @IsNumber(DINHEIRO, { message: 'Valor: use até 2 casas decimais.' })
  @IsPositive({ message: 'O valor da compra deve ser maior que zero.' })
  @Max(MAXIMO)
  valorTotal: number;

  @ApiPropertyOptional({ example: '2026-12-18', description: 'Padrão: agora' })
  @CampoDataPassada()
  dataCompra?: Date;

  @CampoTextoOpcional(500, 'Nota fiscal 1234')
  observacoes?: string;
}

/** Dados de uma perda (Seção 7). */
export class RegistrarPerdaDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: 'Ingrediente inválido.' })
  idIngrediente: string;

  @ApiProperty({ example: 3, description: 'Quantidade perdida, na unidade de consumo' })
  @Type(() => Number)
  @IsNumber(QUANTIDADE, { message: 'Quantidade: use até 4 casas decimais.' })
  @IsPositive({ message: 'A quantidade perdida deve ser maior que zero.' })
  @Max(MAXIMO)
  quantidade: number;

  @ApiProperty({ example: 'Ovos quebrados na entrega' })
  @Transform(aparar)
  @IsString({ message: 'Informe o motivo da perda.' })
  @MinLength(3, { message: 'Descreva o motivo com pelo menos 3 caracteres.' })
  @MaxLength(300)
  motivo: string;

  @ApiPropertyOptional({ example: '2026-12-18', description: 'Padrão: agora' })
  @CampoDataPassada()
  data?: Date;
}

/**
 * Ajuste de inventário. Informe a quantidade contada na prateleira
 * (saldoContado): o sistema lança a diferença.
 */
export class RegistrarAjusteDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: 'Ingrediente inválido.' })
  idIngrediente: string;

  @ApiProperty({ example: 42, description: 'Quantidade real contada, na unidade de consumo' })
  @Type(() => Number)
  @IsNumber(QUANTIDADE, { message: 'Quantidade contada: use até 4 casas decimais.' })
  @Min(0, { message: 'A quantidade contada não pode ser negativa.' })
  @Max(MAXIMO)
  saldoContado: number;

  @ApiProperty({ example: 'Contagem de fim de mês' })
  @Transform(aparar)
  @IsString({ message: 'Informe o motivo do ajuste.' })
  @MinLength(3, { message: 'Descreva o motivo com pelo menos 3 caracteres.' })
  @MaxLength(300)
  motivo: string;
}

/** Filtros da listagem de movimentações. */
export class ListarMovimentacoesDto extends ParametrosListagemDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4', { message: 'Ingrediente inválido.' })
  idIngrediente?: string;

  @ApiPropertyOptional({ enum: TipoMovimentacao })
  @IsOptional()
  @IsEnum(TipoMovimentacao, { message: 'Tipo inválido.' })
  tipo?: TipoMovimentacao;
}

/** Filtros da listagem de compras e perdas. */
export class ListarPorIngredienteDto extends ParametrosListagemDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4', { message: 'Ingrediente inválido.' })
  idIngrediente?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4', { message: 'Fornecedor inválido.' })
  idFornecedor?: string;
}

/** Filtros do resumo do estoque. */
export class ResumoEstoqueDto extends ParametrosListagemDto {
  @ApiPropertyOptional({ description: 'Só os que estão abaixo do mínimo' })
  @IsOptional()
  @Transform(paraBooleano)
  @IsBoolean()
  abaixoDoMinimo?: boolean;
}
