import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StatusCadastro } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ParametrosListagemDto } from '../../../comum/listagem/listagem';
import { CampoTextoOpcional } from '../../../comum/validacao/campos';
import { aparar } from '../../../comum/validacao/transformacoes';

/** Preço em reais: até 2 casas decimais, de 0 a 1 milhão. */
const PRECO = { maxDecimalPlaces: 2 };
const PRECO_MAXIMO = 1_000_000;

/** Uma variação do produto: nome e preço de venda (Seção 9). */
export class VariacaoDto {
  @ApiProperty({ example: '1 kg', description: 'Ex.: "1 kg", "Cento", "Padrão"' })
  @Transform(aparar)
  @IsString({ message: 'Informe o nome da variação.' })
  @MinLength(1)
  @MaxLength(80)
  nome: string;

  @ApiProperty({ example: 90, description: 'Preço de venda em reais' })
  @Type(() => Number)
  @IsNumber(PRECO, { message: 'Preço: use um número com até 2 casas decimais.' })
  @Min(0, { message: 'O preço não pode ser negativo.' })
  @Max(PRECO_MAXIMO)
  precoVenda: number;
}

/**
 * Dados para cadastrar um produto vendido (Seção 8).
 * O código PRO-xxxxxx é gerado pelo sistema. Precisa de ao menos uma
 * variação; para produtos sem tamanhos, use uma variação "Padrão" (Decisão 3).
 */
export class CriarProdutoDto {
  @ApiProperty({ example: 'Bolo de chocolate' })
  @Transform(aparar)
  @IsString({ message: 'Informe o nome do produto.' })
  @MinLength(2, { message: 'O nome deve ter pelo menos 2 caracteres.' })
  @MaxLength(160)
  nome: string;

  @ApiProperty({ description: 'Id da categoria de produto', format: 'uuid' })
  @IsUUID('4', { message: 'Categoria inválida.' })
  idCategoria: string;

  @CampoTextoOpcional(2000, 'Massa de chocolate com recheio de brigadeiro.')
  descricao?: string;

  @ApiProperty({ example: 'unidade', description: 'Como é vendido: unidade, kg, cento, kit...' })
  @Transform(aparar)
  @IsString({ message: 'Informe a unidade de venda.' })
  @MinLength(1)
  @MaxLength(20)
  unidadeVenda: string;

  @ApiProperty({
    type: [VariacaoDto],
    example: [
      { nome: '1 kg', precoVenda: 90 },
      { nome: '2 kg', precoVenda: 150 },
      { nome: '3 kg', precoVenda: 210 },
    ],
  })
  @IsArray({ message: 'Informe as variações do produto.' })
  @ArrayMinSize(1, { message: 'O produto precisa de ao menos uma variação (use "Padrão" se não tiver tamanhos).' })
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => VariacaoDto)
  variacoes: VariacaoDto[];
}

/** Dados para alterar um produto. As variações têm rotas próprias. */
export class AtualizarProdutoDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(aparar)
  @IsString()
  @MinLength(2, { message: 'O nome deve ter pelo menos 2 caracteres.' })
  @MaxLength(160)
  nome?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4', { message: 'Categoria inválida.' })
  idCategoria?: string;

  @CampoTextoOpcional(2000)
  descricao?: string;

  @ApiPropertyOptional({ example: 'unidade' })
  @IsOptional()
  @Transform(aparar)
  @IsString()
  @MaxLength(20)
  unidadeVenda?: string;

  @ApiPropertyOptional({ enum: StatusCadastro })
  @IsOptional()
  @IsEnum(StatusCadastro, { message: 'Status inválido.' })
  status?: StatusCadastro;
}

/** Dados para alterar uma variação. Status INATIVO tira a variação de venda. */
export class AtualizarVariacaoDto {
  @ApiPropertyOptional({ example: '1,5 kg' })
  @IsOptional()
  @Transform(aparar)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  nome?: string;

  @ApiPropertyOptional({ example: 120 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber(PRECO, { message: 'Preço: use um número com até 2 casas decimais.' })
  @Min(0, { message: 'O preço não pode ser negativo.' })
  @Max(PRECO_MAXIMO)
  precoVenda?: number;

  @ApiPropertyOptional({ enum: StatusCadastro })
  @IsOptional()
  @IsEnum(StatusCadastro, { message: 'Status inválido.' })
  status?: StatusCadastro;
}

/** Filtros da listagem de produtos. */
export class ListarProdutosDto extends ParametrosListagemDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Só desta categoria' })
  @IsOptional()
  @IsUUID('4', { message: 'Categoria inválida.' })
  idCategoria?: string;
}

/** Foto do produto em data URL. O navegador reduz a foto antes de enviar. */
export class ImagemProdutoDto {
  @ApiProperty({ example: 'data:image/jpeg;base64,/9j/4AAQ...', description: 'JPG, PNG ou WebP, até 1,5 MB' })
  @IsString({ message: 'Envie a foto.' })
  @MaxLength(2_200_000, { message: 'A foto é grande demais (máximo 1,5 MB).' })
  imagem: string;
}
