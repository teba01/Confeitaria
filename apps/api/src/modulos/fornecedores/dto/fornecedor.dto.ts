import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StatusCadastro } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CampoEmail, CampoTelefone, CampoTextoOpcional } from '../../../comum/validacao/campos';
import { aparar } from '../../../comum/validacao/transformacoes';

/** Dados para cadastrar um fornecedor. O código FOR-xxxxxx é gerado pelo sistema. */
export class CriarFornecedorDto {
  @ApiProperty({ example: 'Atacadão Doce Ltda.' })
  @Transform(aparar)
  @IsString({ message: 'Informe o nome do fornecedor.' })
  @MinLength(2, { message: 'O nome deve ter pelo menos 2 caracteres.' })
  @MaxLength(160)
  nome: string;

  @CampoTelefone('(11) 3333-4444')
  telefone?: string;

  @CampoEmail('vendas@atacadaodoce.com.br')
  email?: string;

  @CampoTextoOpcional(2000, 'Entrega às terças e sextas.')
  observacoes?: string;
}

/** Dados para alterar um fornecedor. Todos opcionais; status INATIVO inativa. */
export class AtualizarFornecedorDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(aparar)
  @IsString()
  @MinLength(2, { message: 'O nome deve ter pelo menos 2 caracteres.' })
  @MaxLength(160)
  nome?: string;

  @CampoTelefone()
  telefone?: string;

  @CampoEmail()
  email?: string;

  @CampoTextoOpcional(2000)
  observacoes?: string;

  @ApiPropertyOptional({ enum: StatusCadastro })
  @IsOptional()
  @IsEnum(StatusCadastro, { message: 'Status inválido.' })
  status?: StatusCadastro;
}
