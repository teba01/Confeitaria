import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StatusCadastro } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsPositive, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { ParametrosListagemDto } from '../../../comum/listagem/listagem';
import { aparar } from '../../../comum/validacao/transformacoes';

/** Até 4 casas decimais (ex.: 0,5 g; 1,25 L) e no máximo 1 milhão. */
const QUANTIDADE = { maxDecimalPlaces: 4 };
const QUANTIDADE_MAXIMA = 1_000_000;

/**
 * Dados para cadastrar um ingrediente ou material (Seção 2).
 * O código ING-xxxxxx é gerado pelo sistema; saldo e custo vêm das compras (Fase 2).
 */
export class CriarIngredienteDto {
  @ApiProperty({ example: 'Ovo branco' })
  @Transform(aparar)
  @IsString({ message: 'Informe o nome do ingrediente.' })
  @MinLength(2, { message: 'O nome deve ter pelo menos 2 caracteres.' })
  @MaxLength(160)
  nome: string;

  @ApiProperty({ description: 'Id da categoria de ingrediente', format: 'uuid' })
  @IsUUID('4', { message: 'Categoria inválida.' })
  idCategoria: string;

  @ApiProperty({ example: 'pl', description: 'Sigla da unidade em que é comprado (GET /unidades)' })
  @Transform(aparar)
  @IsString({ message: 'Informe a unidade de compra.' })
  unidadeCompra: string;

  @ApiProperty({ example: 'un', description: 'Sigla da unidade em que é usado nas receitas e no estoque' })
  @Transform(aparar)
  @IsString({ message: 'Informe a unidade de consumo.' })
  unidadeConsumo: string;

  @ApiPropertyOptional({
    example: 30,
    description:
      'Quantas unidades de consumo vêm em 1 unidade de compra (ex.: 30 ovos por placa). ' +
      'Pode ficar vazio quando a conversão é automática (kg → g, L → ml, mesma unidade).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber(QUANTIDADE, { message: 'Quantidade por embalagem: use um número com até 4 casas decimais.' })
  @IsPositive({ message: 'Quantidade por embalagem deve ser maior que zero.' })
  @Max(QUANTIDADE_MAXIMA)
  quantidadePorEmbalagem?: number;

  @ApiPropertyOptional({ example: 12, description: 'Na unidade de consumo. Abaixo disso, o sistema alerta.' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber(QUANTIDADE, { message: 'Estoque mínimo: use um número com até 4 casas decimais.' })
  @Min(0, { message: 'Estoque mínimo não pode ser negativo.' })
  @Max(QUANTIDADE_MAXIMA)
  estoqueMinimo?: number;
}

/** Dados para alterar um ingrediente. Todos opcionais; status INATIVO inativa. */
export class AtualizarIngredienteDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(aparar)
  @IsString()
  @MinLength(2, { message: 'O nome deve ter pelo menos 2 caracteres.' })
  @MaxLength(160)
  nome?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4', { message: 'Categoria inválida.' })
  idCategoria?: string;

  @ApiPropertyOptional({ example: 'cx' })
  @IsOptional()
  @Transform(aparar)
  @IsString()
  unidadeCompra?: string;

  @ApiPropertyOptional({ example: 'un' })
  @IsOptional()
  @Transform(aparar)
  @IsString()
  unidadeConsumo?: string;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber(QUANTIDADE, { message: 'Quantidade por embalagem: use um número com até 4 casas decimais.' })
  @IsPositive({ message: 'Quantidade por embalagem deve ser maior que zero.' })
  @Max(QUANTIDADE_MAXIMA)
  quantidadePorEmbalagem?: number;

  @ApiPropertyOptional({ example: 24 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber(QUANTIDADE, { message: 'Estoque mínimo: use um número com até 4 casas decimais.' })
  @Min(0, { message: 'Estoque mínimo não pode ser negativo.' })
  @Max(QUANTIDADE_MAXIMA)
  estoqueMinimo?: number;

  @ApiPropertyOptional({ enum: StatusCadastro })
  @IsOptional()
  @IsEnum(StatusCadastro, { message: 'Status inválido.' })
  status?: StatusCadastro;
}

/** Filtros da listagem de ingredientes. */
export class ListarIngredientesDto extends ParametrosListagemDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Só desta categoria' })
  @IsOptional()
  @IsUUID('4', { message: 'Categoria inválida.' })
  idCategoria?: string;
}
