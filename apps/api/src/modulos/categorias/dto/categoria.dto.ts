import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StatusCadastro } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { aparar } from '../../../comum/validacao/transformacoes';

/** Dados para criar uma categoria (de ingrediente ou de produto). */
export class CriarCategoriaDto {
  @ApiProperty({ example: 'Laticínios' })
  @Transform(aparar)
  @IsString({ message: 'Informe o nome da categoria.' })
  @MinLength(2, { message: 'O nome deve ter pelo menos 2 caracteres.' })
  @MaxLength(80)
  nome: string;
}

/** Dados para alterar uma categoria. Use status INATIVO para inativar. */
export class AtualizarCategoriaDto {
  @ApiPropertyOptional({ example: 'Laticínios e derivados' })
  @IsOptional()
  @Transform(aparar)
  @IsString()
  @MinLength(2, { message: 'O nome deve ter pelo menos 2 caracteres.' })
  @MaxLength(80)
  nome?: string;

  @ApiPropertyOptional({ enum: StatusCadastro })
  @IsOptional()
  @IsEnum(StatusCadastro, { message: 'Status inválido.' })
  status?: StatusCadastro;
}
