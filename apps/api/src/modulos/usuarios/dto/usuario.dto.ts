import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PerfilUsuario, StatusCadastro } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

/**
 * Regra de senha: mínimo de 8 caracteres, com pelo menos uma letra e um número.
 */
const REGRA_SENHA = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;
const MENSAGEM_SENHA = 'A senha deve ter de 8 a 128 caracteres, com letras e números.';

/** Remove espaços das pontas de textos. */
const aparar = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Dados para criar um usuário (somente administrador). */
export class CriarUsuarioDto {
  @ApiProperty({ example: 'Ana Souza' })
  @Transform(aparar)
  @IsString()
  @MinLength(2, { message: 'O nome deve ter pelo menos 2 caracteres.' })
  @MaxLength(120)
  nome: string;

  @ApiProperty({ example: 'ana@confeitaria.local' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(160)
  email: string;

  @ApiProperty({ example: 'Senha1234' })
  @IsString()
  @Matches(REGRA_SENHA, { message: MENSAGEM_SENHA })
  senha: string;

  @ApiProperty({ enum: PerfilUsuario, example: PerfilUsuario.PRODUCAO })
  @IsEnum(PerfilUsuario, { message: 'Perfil inválido.' })
  perfil: PerfilUsuario;
}

/** Dados para alterar um usuário (somente administrador). Todos opcionais. */
export class AtualizarUsuarioDto {
  @ApiPropertyOptional({ example: 'Ana Souza' })
  @IsOptional()
  @Transform(aparar)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nome?: string;

  @ApiPropertyOptional({ enum: PerfilUsuario })
  @IsOptional()
  @IsEnum(PerfilUsuario, { message: 'Perfil inválido.' })
  perfil?: PerfilUsuario;

  @ApiPropertyOptional({ enum: StatusCadastro })
  @IsOptional()
  @IsEnum(StatusCadastro, { message: 'Status inválido.' })
  status?: StatusCadastro;
}

/** Troca da própria senha. */
export class AlterarSenhaDto {
  @ApiProperty()
  @IsString()
  senhaAtual: string;

  @ApiProperty({ example: 'NovaSenha2026' })
  @IsString()
  @Matches(REGRA_SENHA, { message: MENSAGEM_SENHA })
  novaSenha: string;
}

/** Nova senha definida pelo administrador para outro usuário (ex.: esqueceu a senha). */
export class RedefinirSenhaDto {
  @ApiProperty({ example: 'Provisoria2026' })
  @IsString()
  @Matches(REGRA_SENHA, { message: MENSAGEM_SENHA })
  novaSenha: string;
}

/** Usuário como devolvido pela API (nunca inclui a senha). */
export class UsuarioRespostaDto {
  @ApiProperty() id: string;
  @ApiProperty() nome: string;
  @ApiProperty() email: string;
  @ApiProperty({ enum: PerfilUsuario }) perfil: PerfilUsuario;
  @ApiProperty({ enum: StatusCadastro }) status: StatusCadastro;
  @ApiProperty() criado_em: Date;
  @ApiProperty() atualizado_em: Date;
}
