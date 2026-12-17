import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

/** Dados enviados na tela de login. */
export class LoginDto {
  @ApiProperty({ example: 'admin@confeitaria.local' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  email: string;

  @ApiProperty({ example: 'TroqueEstaSenha123!' })
  @IsString()
  @MinLength(1, { message: 'Informe a senha.' })
  @MaxLength(128)
  senha: string;
}

/** Resposta do login: token para as próximas requisições e dados do usuário. */
export class RespostaLoginDto {
  @ApiProperty({ description: 'Enviar em Authorization: Bearer <token>' })
  token: string;

  @ApiProperty({ example: { id: 'uuid', nome: 'Administrador', email: 'admin@confeitaria.local', perfil: 'ADMINISTRADOR' } })
  usuario: { id: string; nome: string; email: string; perfil: string };
}
