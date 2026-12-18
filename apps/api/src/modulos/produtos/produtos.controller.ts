import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerfilUsuario } from '@prisma/client';
import { Perfis, Publico } from '../auth/decorators';
import { AtualizarProdutoDto, AtualizarVariacaoDto, CriarProdutoDto, ImagemProdutoDto, ListarProdutosDto, VariacaoDto } from './dto/produto.dto';
import { ProdutosService } from './produtos.service';

/**
 * Rotas de produtos e variações.
 * Leitura: qualquer usuário. Criar e alterar (inclusive preços): somente ADMINISTRADOR.
 */
@ApiTags('Produtos e variações')
@ApiBearerAuth()
@Controller('produtos')
export class ProdutosController {
  constructor(private readonly produtos: ProdutosService) {}

  @Get()
  @ApiOperation({ summary: 'Listar produtos com variações' })
  listar(@Query() parametros: ListarProdutosDto) {
    return this.produtos.listar(parametros);
  }

  /**
   * Foto do produto. Pública (é a foto do cardápio) para poder ser usada em <img>,
   * que não envia o token. Cache longo: a tela pede com ?v=<data da foto>,
   * então uma foto nova muda o endereço.
   */
  @Publico()
  @SkipThrottle()
  @Get(':id/imagem')
  @ApiOperation({ summary: 'Foto do produto (pública, com cache)' })
  async imagem(@Param('id', ParseUUIDPipe) id: string, @Res() resposta: Response) {
    const imagem = await this.produtos.buscarImagem(id);
    resposta
      .set({
        'Content-Type': imagem.tipo,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'X-Content-Type-Options': 'nosniff',
      })
      .send(Buffer.from(imagem.conteudo));
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Put(':id/imagem')
  @ApiOperation({ summary: 'Enviar ou trocar a foto do produto' })
  salvarImagem(@Param('id', ParseUUIDPipe) id: string, @Body() dados: ImagemProdutoDto) {
    return this.produtos.salvarImagem(id, dados.imagem);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Delete(':id/imagem')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remover a foto do produto' })
  async removerImagem(@Param('id', ParseUUIDPipe) id: string) {
    await this.produtos.removerImagem(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar produto com variações' })
  buscar(@Param('id', ParseUUIDPipe) id: string) {
    return this.produtos.buscarPorId(id);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Post()
  @ApiOperation({ summary: 'Cadastrar produto com variações (código PRO gerado automaticamente)' })
  criar(@Body() dados: CriarProdutoDto) {
    return this.produtos.criar(dados);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Patch(':id')
  @ApiOperation({ summary: 'Alterar ou inativar produto' })
  atualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dados: AtualizarProdutoDto) {
    return this.produtos.atualizar(id, dados);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Post(':id/variacoes')
  @ApiOperation({ summary: 'Adicionar variação ao produto' })
  adicionarVariacao(@Param('id', ParseUUIDPipe) id: string, @Body() dados: VariacaoDto) {
    return this.produtos.adicionarVariacao(id, dados);
  }

  @Perfis(PerfilUsuario.ADMINISTRADOR)
  @Patch(':id/variacoes/:idVariacao')
  @ApiOperation({ summary: 'Alterar preço, nome ou status de uma variação' })
  atualizarVariacao(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('idVariacao', ParseUUIDPipe) idVariacao: string,
    @Body() dados: AtualizarVariacaoDto,
  ) {
    return this.produtos.atualizarVariacao(id, idVariacao, dados);
  }
}
