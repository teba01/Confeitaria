import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { aparar, minusculo, somenteDigitos } from './transformacoes';

/**
 * Decorators prontos para campos que se repetem em vários cadastros
 * (clientes, fornecedores). Mantêm as mesmas regras em todo o sistema.
 */

/**
 * Telefone opcional: aceita qualquer formatação e guarda só os dígitos.
 * Exige DDD + número (10 ou 11 dígitos).
 */
export function CampoTelefone(exemplo = '(11) 98765-4321') {
  return applyDecorators(
    ApiPropertyOptional({ example: exemplo, description: 'Com DDD. Guardado só com os dígitos.' }),
    IsOptional(),
    Transform(somenteDigitos),
    Matches(/^\d{10,11}$/, { message: 'Telefone deve ter DDD e número (10 ou 11 dígitos).' }),
  );
}

/** E-mail opcional, guardado em minúsculas. */
export function CampoEmail(exemplo = 'contato@exemplo.com') {
  return applyDecorators(
    ApiPropertyOptional({ example: exemplo }),
    IsOptional(),
    Transform(minusculo),
    IsEmail({}, { message: 'Informe um e-mail válido.' }),
    MaxLength(160),
  );
}

/** Texto livre opcional, com espaços das pontas removidos. */
export function CampoTextoOpcional(tamanhoMaximo: number, exemplo?: string) {
  return applyDecorators(
    ApiPropertyOptional({ example: exemplo }),
    IsOptional(),
    Transform(aparar),
    IsString(),
    MaxLength(tamanhoMaximo, { message: `Use no máximo ${tamanhoMaximo} caracteres.` }),
  );
}
