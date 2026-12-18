import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerfilUsuario } from '@prisma/client';
import { Perfis } from '../auth/decorators';
import { AtualizarProdutoDto, AtualizarVariacaoDto, CriarProdutoDto, ListarProdutosDto, VariacaoDto } from './dto/produto.dto';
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
