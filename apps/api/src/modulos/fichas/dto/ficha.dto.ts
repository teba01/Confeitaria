import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TipoCustoFicha } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CampoTextoOpcional } from '../../../comum/validacao/campos';
import { aparar } from '../../../comum/validacao/transformacoes';

/** Um ingrediente da receita, na unidade de consumo dele (g, ml, un…). */
export class ItemFichaDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: 'Ingrediente inválido.' })
  idIngrediente: string;

  @ApiProperty({ example: 395, description: 'Na unidade de consumo do ingrediente' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 }, { message: 'Quantidade: use até 4 casas decimais.' })
  @IsPositive({ message: 'A quantidade do ingrediente deve ser maior que zero.' })
  @Max(1_000_000)
  quantidade: number;
}

/** Custo direto da receita que não sai do estoque (Seção 11). */
export class CustoFichaDto {
  @ApiProperty({ enum: TipoCustoFicha })
  @IsEnum(TipoCustoFicha, { message: 'Tipo de custo inválido.' })
  tipo: TipoCustoFicha;

  @ApiProperty({ example: 'Caixa para bolo 20 cm' })
  @Transform(aparar)
  @IsString()
  @MinLength(1, { message: 'Descreva o custo.' })
  @MaxLength(120, { message: 'Use no máximo 120 caracteres na descrição do custo.' })
  descricao: string;

  @ApiProperty({ example: 8.5, description: 'Valor em reais para a receita inteira' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Valor do custo: use até 2 casas decimais.' })
  @Min(0, { message: 'O valor do custo não pode ser negativo.' })
  @Max(1_000_000)
  valor: number;
}

/**
 * Ficha técnica de uma variação (Seção 10). Salvar cria uma nova versão
 * e guarda a anterior no histórico.
 */
export class SalvarFichaDto {
  @ApiProperty({ example: 1, description: 'Quantas unidades (da venda) a receita rende' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 }, { message: 'Rendimento: use até 4 casas decimais.' })
  @IsPositive({ message: 'O rendimento deve ser maior que zero.' })
  @Max(100_000)
  rendimento: number;

  @ApiProperty({ type: [ItemFichaDto] })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ItemFichaDto)
  itens: ItemFichaDto[];

  @ApiPropertyOptional({ type: [CustoFichaDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => CustoFichaDto)
  custos?: CustoFichaDto[];

  @CampoTextoOpcional(2000, 'Modo de preparo, observações')
  observacoes?: string;
}

/** Filtros da visão de custos e margens. */
export class VisaoCustosDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4', { message: 'Categoria inválida.' })
  idCategoria?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(aparar)
  @IsString()
  @MaxLength(100)
  busca?: string;
}
