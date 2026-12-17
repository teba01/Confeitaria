import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Publico } from '../../modulos/auth/decorators';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Verificação de saúde da API, usada pelo Render para saber se o serviço
 * está no ar e por você para testar a conexão com o banco.
 */
@ApiTags('Saúde')
@Controller('saude')
export class SaudeController {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Responde se a API está no ar e se o banco responde.
   * @returns status "ok" e "banco": "ok" | "indisponivel"
   */
  @Publico()
  @SkipThrottle()
  @Get()
  @ApiOperation({ summary: 'API e banco estão funcionando?' })
  async verificar(): Promise<{ status: string; banco: string; data: string }> {
    let banco = 'ok';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      banco = 'indisponivel';
    }
    return { status: 'ok', banco, data: new Date().toISOString() };
  }
}
