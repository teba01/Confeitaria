import { ApiPropertyOptional } from '@nestjs/swagger';
import { StatusCadastro } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { aparar, paraBooleano } from '../validacao/transformacoes';

/** Limite máximo de itens por página, para nenhuma consulta pesar demais. */
export const LIMITE_MAXIMO = 100;

/**
 * Parâmetros comuns das telas de listagem (busca, inativos e paginação),
 * lidos da URL. Ex.: GET /clientes?busca=maria&pagina=2&limite=20
 */
export class ParametrosListagemDto {
  @ApiPropertyOptional({ description: 'Texto procurado no nome ou no código' })
  @IsOptional()
  @Transform(aparar)
  @IsString()
  @MaxLength(100)
  busca?: string;

  @ApiPropertyOptional({ description: 'Incluir registros inativos', default: false })
  @IsOptional()
  @Transform(paraBooleano)
  @IsBoolean({ message: 'inativos deve ser true ou false.' })
  inativos?: boolean;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pagina deve ser um número inteiro.' })
  @Min(1)
  pagina?: number;

  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: LIMITE_MAXIMO })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limite deve ser um número inteiro.' })
  @Min(1)
  @Max(LIMITE_MAXIMO)
  limite?: number;
}

/** Resposta padrão de toda listagem paginada. */
export interface ResultadoPaginado<T> {
  itens: T[];
  total: number;
  pagina: number;
  limite: number;
}

/**
 * Calcula os valores de paginação para o Prisma.
 *
 * @param parametros - Parâmetros recebidos da URL
 * @returns pagina e limite efetivos, mais skip/take para o Prisma
 *
 * @example
 * calcularPaginacao({ pagina: 3, limite: 20 }) // => { pagina: 3, limite: 20, skip: 40, take: 20 }
 */
export function calcularPaginacao(parametros: Pick<ParametrosListagemDto, 'pagina' | 'limite'>) {
  const pagina = parametros.pagina ?? 1;
  const limite = Math.min(parametros.limite ?? 50, LIMITE_MAXIMO);
  return { pagina, limite, skip: (pagina - 1) * limite, take: limite };
}

/**
 * Filtro de status: por padrão só ATIVO; com `inativos=true`, todos.
 * @param incluirInativos - Valor do parâmetro `inativos`
 */
export function filtroStatus(incluirInativos?: boolean): { status?: StatusCadastro } {
  return incluirInativos ? {} : { status: StatusCadastro.ATIVO };
}
