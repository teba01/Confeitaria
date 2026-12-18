import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FormaPagamento, StatusPedido, TipoCustoPedido, TipoTransporte } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsDate, IsEnum, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxDate, MaxLength, Min, MinLength } from 'class-validator';
import { ParametrosListagemDto } from '../../../comum/listagem/listagem';
import { CampoTextoOpcional } from '../../../comum/validacao/campos';
import { aparar } from '../../../comum/validacao/transformacoes';

const DINHEIRO = { maxDecimalPlaces: 2 };
const MAXIMO = 1_000_000;
/** Datas de pagamento/transporte podem ser de hoje (com folga de 1 dia para fuso) ou do passado. */
const ATE_AMANHA = () => new Date(Date.now() + 24 * 3600 * 1000);

export const SITUACOES_PEDIDO = ['ABERTOS', 'TODOS', ...Object.values(StatusPedido)] as const;

/** Filtros da tela de pedidos (Seção 24). "ABERTOS" = nem finalizados nem cancelados. */
export class ListarPedidosDto extends ParametrosListagemDto {
  @ApiPropertyOptional({ enum: SITUACOES_PEDIDO, default: 'ABERTOS' })
  @IsOptional()
  @IsIn(SITUACOES_PEDIDO, { message: 'Situação inválida.' })
  situacao?: (typeof SITUACOES_PEDIDO)[number];

  @ApiPropertyOptional({ example: '2026-12-24', description: 'Entregas a partir deste dia' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Data inicial inválida.' })
  de?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'Entregas até este dia' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Data final inválida.' })
  ate?: string;
}

/** Leva o pedido para o próximo status (Seção 25). */
export class AvancarPedidoDto {
  @ApiProperty({ enum: StatusPedido })
  @IsEnum(StatusPedido, { message: 'Status inválido.' })
  para: StatusPedido;

  @CampoTextoOpcional(500)
  observacao?: string;
}

/** Cancelamento com motivo obrigatório. */
export class CancelarPedidoDto {
  @ApiProperty({ example: 'Cliente desistiu' })
  @Transform(aparar)
  @IsString()
  @MinLength(3, { message: 'Informe o motivo do cancelamento.' })
  @MaxLength(500, { message: 'Use no máximo 500 caracteres no motivo.' })
  motivo: string;
}

/** Dados de entrega que podem mudar depois da aprovação (Seção 22). */
export class AtualizarEntregaDto {
  @ApiPropertyOptional({ example: '2026-12-24', nullable: true })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Data de entrega inválida.' })
  entregaData?: string | null;

  @ApiPropertyOptional({ example: '15:30', nullable: true })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Horário de entrega inválido (use HH:MM).' })
  entregaHorario?: string | null;

  @CampoTextoOpcional(300)
  entregaEndereco?: string;

  @CampoTextoOpcional(1000)
  entregaObservacoes?: string;

  @CampoTextoOpcional(2000)
  observacoes?: string;
}

/** Pagamento recebido (Seção 32). */
export class RegistrarPagamentoDto {
  @ApiProperty({ enum: FormaPagamento })
  @IsEnum(FormaPagamento, { message: 'Forma de pagamento inválida.' })
  forma: FormaPagamento;

  @ApiProperty({ example: 170.2 })
  @Type(() => Number)
  @IsNumber(DINHEIRO, { message: 'Valor: use até 2 casas decimais.' })
  @Min(0.01, { message: 'O valor do pagamento deve ser maior que zero.' })
  @Max(MAXIMO)
  valor: number;

  @ApiPropertyOptional({ example: 3.4, description: 'Taxa da maquininha/aplicativo (entra no custo do pedido)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber(DINHEIRO, { message: 'Taxa: use até 2 casas decimais.' })
  @Min(0, { message: 'A taxa não pode ser negativa.' })
  @Max(MAXIMO)
  taxa?: number;

  @ApiPropertyOptional({ description: 'Quando foi pago (padrão: agora)' })
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'Data do pagamento inválida.' })
  @MaxDate(ATE_AMANHA, { message: 'A data do pagamento não pode ser no futuro.' })
  data?: Date;

  @CampoTextoOpcional(500)
  observacoes?: string;
}

/** Custo de transporte do pedido (Seção 23). */
export class RegistrarTransporteDto {
  @ApiProperty({ enum: TipoTransporte })
  @IsEnum(TipoTransporte, { message: 'Tipo de transporte inválido.' })
  tipo: TipoTransporte;

  @ApiProperty({ example: 22.5 })
  @Type(() => Number)
  @IsNumber(DINHEIRO, { message: 'Valor: use até 2 casas decimais.' })
  @Min(0, { message: 'O valor não pode ser negativo.' })
  @Max(MAXIMO)
  valor: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'Data inválida.' })
  @MaxDate(ATE_AMANHA, { message: 'A data não pode ser no futuro.' })
  data?: Date;

  @CampoTextoOpcional(500)
  observacoes?: string;
}

/** Outro custo do pedido (Seção 27): embalagem extra, material, taxa, outros. */
export class RegistrarCustoDto {
  @ApiProperty({ enum: TipoCustoPedido })
  @IsEnum(TipoCustoPedido, { message: 'Tipo de custo inválido.' })
  tipo: TipoCustoPedido;

  @ApiProperty({ example: 'Caixa extra' })
  @Transform(aparar)
  @IsString()
  @MinLength(1, { message: 'Descreva o custo.' })
  @MaxLength(300)
  descricao: string;

  @ApiProperty({ example: 6 })
  @Type(() => Number)
  @IsNumber(DINHEIRO, { message: 'Valor: use até 2 casas decimais.' })
  @Min(0, { message: 'O valor não pode ser negativo.' })
  @Max(MAXIMO)
  valor: number;
}
