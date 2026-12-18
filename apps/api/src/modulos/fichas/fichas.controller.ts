import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerfilUsuario } from '@prisma/client';
import { Perfis, UsuarioAtual, UsuarioAutenticado } from '../auth/decorators';
import { SalvarFichaDto, VisaoCustosDto } from './dto/ficha.dto';
import { FichasService } from './fichas.service';

/** Só o administrador vê lucro e margem; a produção vê receitas e custos. */
const veMargens = (usuario: UsuarioAutenticado) => usuario.perfil === PerfilUsuario.ADMINISTRADOR;

/** Tira lucro e margem do cálculo de uma ficha (para quem não é administrador). */
function semMargem<T extends { calculo: { lucro: unknown; margem: unknown } }>(ficha: T): T {
  return { ...ficha, calculo: { ...ficha.calculo, lucro: null, margem: null } };
}

/**
 * Ficha técnica e custos (Seções 10 e 11).
 * ADMINISTRADOR e PRODUÇÃO montam as receitas; lucro e margem aparecem só para o administrador.
 */
@ApiTags('Ficha técnica')
@ApiBearerAuth()
@Controller('fichas-tecnicas')
export class FichasController {
  constructor(private readonly fichas: FichasService) {}

  @Perfis(PerfilUsuario.PRODUCAO)
  @Get('custos')
  @ApiOperation({ summary: 'Custo (e, para o administrador, lucro e margem) de cada tamanho/sabor ativo' })
  async visaoCustos(@Query() filtros: VisaoCustosDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    const visao = await this.fichas.visaoCustos(filtros);
    if (veMargens(usuario)) return visao;
    return {
      linhas: visao.linhas.map((l) => ({ ...l, lucro: null, margem: null })),
      totais: { ...visao.totais, margemMedia: null },
    };
  }

  @Perfis(PerfilUsuario.PRODUCAO)
  @Get('variacao/:idVariacao')
  @ApiOperation({ summary: 'Ficha ativa da variação, com custo calculado agora' })
  async buscar(@Param('idVariacao', ParseUUIDPipe) idVariacao: string, @UsuarioAtual() usuario: UsuarioAutenticado) {
    const r = await this.fichas.buscarDaVariacao(idVariacao);
    return veMargens(usuario) || !r.ficha ? r : { ...r, ficha: semMargem(r.ficha) };
  }

  @Perfis(PerfilUsuario.PRODUCAO)
  @Get('variacao/:idVariacao/versoes')
  @ApiOperation({ summary: 'Histórico de versões da ficha' })
  async versoes(@Param('idVariacao', ParseUUIDPipe) idVariacao: string, @UsuarioAtual() usuario: UsuarioAutenticado) {
    const versoes = await this.fichas.versoes(idVariacao);
    return veMargens(usuario) ? versoes : versoes.map(semMargem);
  }

  @Perfis(PerfilUsuario.PRODUCAO)
  @Put('variacao/:idVariacao')
  @ApiOperation({ summary: 'Salvar a ficha (cria nova versão; a anterior vai para o histórico)' })
  async salvar(@Param('idVariacao', ParseUUIDPipe) idVariacao: string, @Body() dados: SalvarFichaDto, @UsuarioAtual() usuario: UsuarioAutenticado) {
    const r = await this.fichas.salvar(idVariacao, dados);
    return veMargens(usuario) || !r.ficha ? r : { ...r, ficha: semMargem(r.ficha) };
  }
}
