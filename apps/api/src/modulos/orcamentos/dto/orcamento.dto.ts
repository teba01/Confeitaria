import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FormaPagamento, TipoDesconto, TipoPersonalizacao } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDate,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinDate,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ParametrosListagemDto } from '../../../comum/listagem/listagem';
import { CampoTextoOpcional } from '../../../comum/validacao/campos';
import { aparar } from '../../../comum/validacao/transformacoes';

const DINHEIRO = { maxDecimalPlaces: 2 };
const MAXIMO = 1_000_000;

/** Uma personalização do item (Seção 20), com valor adicional opcional (Decisão 7). */
export class PersonalizacaoDto {
  @ApiProperty({ enum: TipoPersonalizacao, example: TipoPersonalizacao.TOPPER })
  @IsEnum(TipoPersonalizacao, { message: 'Tipo de personalização inválido.' })
  tipo: TipoPersonalizacao;

  @ApiProperty({ example: 'Topper "Feliz Natal" dourado' })
  @Transform(aparar)
  @IsString()
  @MinLength(1, { message: 'Descreva a personalização.' })
  @MaxLength(300, { message: 'Use no máximo 300 caracteres na personalização.' })
  descricao: string;

  @ApiPropertyOptional({ example: 15, default: 0, description: 'Valor somado ao item, uma vez' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber(DINHEIRO, { message: 'Valor da personalização: use até 2 casas decimais.' })
  @Min(0, { message: 'O valor da personalização não pode ser negativo.' })
  @Max(MAXIMO)
  valorAdicional?: number;
}

/** Um produto do orçamento: a variação (tamanho/sabor) e a quantidade. O preço vem do cadastro. */
export class ItemOrcamentoDto {
  @ApiProperty({ format: 'uuid', description: 'Variação do produto' })
  @IsUUID('4', { message: 'Produto inválido.' })
  idVariacao: string;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 }, { message: 'Quantidade: use um número com até 4 casas decimais.' })
  @IsPositive({ message: 'A quantidade deve ser maior que zero.' })
  @Max(100_000)
  quantidade: number;

  @ApiPropertyOptional({ type: [PersonalizacaoDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PersonalizacaoDto)
  personalizacoes?: PersonalizacaoDto[];
}

/** Validade e condições comuns ao criar, alterar e reutilizar. */
class CondicoesOrcamentoDto {
  @ApiProperty({ example: '2026-12-25T23:59:00-03:00', description: 'Data/hora em que o orçamento vence' })
  @Type(() => Date)
  @IsDate({ message: 'Validade inválida.' })
  @MinDate(() => new Date(), { message: 'A validade precisa ser uma data/hora no futuro.' })
  dataValidade: Date;
}

/** Dados de um orçamento (Seção 13). Subtotal e total são calculados pela API. */
export class CriarOrcamentoDto extends CondicoesOrcamentoDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: 'Cliente inválido.' })
  idCliente: string;

  @ApiProperty({ type: [ItemOrcamentoDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Inclua pelo menos um produto.' })
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ItemOrcamentoDto)
  itens: ItemOrcamentoDto[];

  @ApiPropertyOptional({ enum: TipoDesconto })
  @IsOptional()
  @IsEnum(TipoDesconto, { message: 'Tipo de desconto inválido.' })
  descontoTipo?: TipoDesconto;

  @ApiPropertyOptional({ example: 10, description: 'Porcentagem (PERCENTUAL) ou reais (VALOR)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber(DINHEIRO, { message: 'Desconto: use até 2 casas decimais.' })
  @Min(0, { message: 'O desconto não pode ser negativo.' })
  @Max(MAXIMO)
  descontoValor?: number;

  @ApiPropertyOptional({ example: '2026-12-24' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Data de entrega inválida.' })
  entregaData?: string;

  @ApiPropertyOptional({ example: '15:30' })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Horário de entrega inválido (use HH:MM).' })
  entregaHorario?: string;

  @CampoTextoOpcional(300, 'Rua das Flores, 120 — Centro')
  entregaEndereco?: string;

  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber(DINHEIRO, { message: 'Valor da entrega: use até 2 casas decimais.' })
  @Min(0, { message: 'O valor da entrega não pode ser negativo.' })
  @Max(MAXIMO)
  entregaValor?: number;

  @CampoTextoOpcional(1000)
  entregaObservacoes?: string;

  @ApiPropertyOptional({ enum: FormaPagamento })
  @IsOptional()
  @IsEnum(FormaPagamento, { message: 'Forma de pagamento inválida.' })
  formaPagamento?: FormaPagamento;

  @CampoTextoOpcional(2000)
  observacoes?: string;
}

/** Cancelamento: o motivo vai para a auditoria (Seção 17). */
export class CancelarOrcamentoDto {
  @ApiProperty({ example: 'Cliente desistiu da encomenda' })
  @Transform(aparar)
  @IsString()
  @MinLength(3, { message: 'Informe o motivo do cancelamento.' })
  @MaxLength(500, { message: 'Use no máximo 500 caracteres no motivo.' })
  motivo: string;
}

/** Reutilização de orçamento vencido (Seção 19): itens escolhidos + nova validade. */
export class ReutilizarOrcamentoDto extends CondicoesOrcamentoDto {
  @ApiProperty({ type: [String], description: 'Ids dos itens do orçamento vencido que serão reaproveitados' })
  @IsArray()
  @ArrayMinSize(1, { message: 'Escolha pelo menos um item para reutilizar.' })
  @IsUUID('4', { each: true, message: 'Item inválido.' })
  idsItens: string[];
}

export const SITUACOES_FILTRO = ['ATIVOS', 'VENCIDOS', 'APROVADOS', 'CANCELADOS', 'TODOS'] as const;
export type SituacaoFiltro = (typeof SITUACOES_FILTRO)[number];

/** Filtros da lista de orçamentos. "ATIVOS" = aguardando e dentro da validade (Seções 15 e 16). */
export class ListarOrcamentosDto extends ParametrosListagemDto {
  @ApiPropertyOptional({ enum: SITUACOES_FILTRO, default: 'ATIVOS' })
  @IsOptional()
  @IsIn(SITUACOES_FILTRO, { message: 'Situação inválida.' })
  situacao?: SituacaoFiltro;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4', { message: 'Cliente inválido.' })
  idCliente?: string;
}
