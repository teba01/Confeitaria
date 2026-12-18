import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

/** Período do relatório, por data de entrega. */
export class PeriodoDto {
  @ApiProperty({ example: '2026-12-01' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Data inicial inválida.' })
  de: string;

  @ApiProperty({ example: '2026-12-31' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Data final inválida.' })
  ate: string;
}
