import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StatusCadastro } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CampoEmail, CampoTelefone, CampoTextoOpcional } from '../../../comum/validacao/campos';
import { aparar } from '../../../comum/validacao/transformacoes';

/** Dados para cadastrar um cliente (Seção 12). O código CLI-xxxxxx é gerado pelo sistema. */
export class CriarClienteDto {
  @ApiProperty({ example: 'Maria Oliveira' })
  @Transform(aparar)
  @IsString({ message: 'Informe o nome do cliente.' })
  @MinLength(2, { message: 'O nome deve ter pelo menos 2 caracteres.' })
  @MaxLength(160)
  nome: string;

  @CampoTelefone('(11) 3333-4444')
  telefone?: string;

  @CampoTelefone('(11) 98765-4321')
  whatsapp?: string;

  @CampoEmail('maria@email.com')
  email?: string;

  @CampoTextoOpcional(300, 'Rua das Flores, 123 — Centro, São Paulo/SP')
  endereco?: string;

  @CampoTextoOpcional(2000, 'Prefere bolos menos doces.')
  observacoes?: string;
}

/** Dados para alterar um cliente. Todos opcionais; status INATIVO inativa. */
export class AtualizarClienteDto {
  @ApiPropertyOptional({ example: 'Maria Oliveira Santos' })
  @IsOptional()
  @Transform(aparar)
  @IsString()
  @MinLength(2, { message: 'O nome deve ter pelo menos 2 caracteres.' })
  @MaxLength(160)
  nome?: string;

  @CampoTelefone()
  telefone?: string;

  @CampoTelefone()
  whatsapp?: string;

  @CampoEmail()
  email?: string;

  @CampoTextoOpcional(300)
  endereco?: string;

  @CampoTextoOpcional(2000)
  observacoes?: string;

  @ApiPropertyOptional({ enum: StatusCadastro })
  @IsOptional()
  @IsEnum(StatusCadastro, { message: 'Status inválido.' })
  status?: StatusCadastro;
}
