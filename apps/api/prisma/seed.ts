/**
 * Dados iniciais do sistema (seed).
 *
 * Cria, sem duplicar se rodar de novo:
 * - As unidades de medida usadas na conversão (Seção 4 dos requisitos);
 * - As conversões padrão (kg → g, L → ml);
 * - O usuário administrador inicial (e-mail e senha do arquivo .env).
 *
 * Como executar: `npm run prisma:seed` dentro de apps/api.
 */
import { PrismaClient, PerfilUsuario } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

/** Unidades de medida padrão: sigla e nome por extenso. */
const UNIDADES: Array<{ sigla: string; nome: string }> = [
  { sigla: 'kg', nome: 'Quilograma' },
  { sigla: 'g', nome: 'Grama' },
  { sigla: 'L', nome: 'Litro' },
  { sigla: 'ml', nome: 'Mililitro' },
  { sigla: 'un', nome: 'Unidade' },
  { sigla: 'cx', nome: 'Caixa' },
  { sigla: 'pct', nome: 'Pacote' },
  { sigla: 'bdj', nome: 'Bandeja' },
  { sigla: 'pl', nome: 'Placa' },
  { sigla: 'lt', nome: 'Lata' },
];

/**
 * Conversões padrão: 1 unidade de origem = fator unidades de destino.
 * Caixa, pacote, bandeja e placa não têm fator fixo: a quantidade vem do
 * campo "quantidade por embalagem" de cada ingrediente.
 */
const CONVERSOES: Array<{ origem: string; destino: string; fator: string }> = [
  { origem: 'kg', destino: 'g', fator: '1000' },
  { origem: 'L', destino: 'ml', fator: '1000' },
];

/** Cria as unidades que ainda não existem. */
async function criarUnidades(): Promise<void> {
  for (const unidade of UNIDADES) {
    await prisma.unidadeMedida.upsert({
      where: { sigla: unidade.sigla },
      update: {},
      create: unidade,
    });
  }
}

/** Cria as conversões padrão que ainda não existem. */
async function criarConversoes(): Promise<void> {
  for (const conversao of CONVERSOES) {
    const origem = await prisma.unidadeMedida.findUniqueOrThrow({ where: { sigla: conversao.origem } });
    const destino = await prisma.unidadeMedida.findUniqueOrThrow({ where: { sigla: conversao.destino } });
    await prisma.conversaoUnidade.upsert({
      where: {
        id_unidade_origem_id_unidade_destino: {
          id_unidade_origem: origem.id,
          id_unidade_destino: destino.id,
        },
      },
      update: {},
      create: {
        id_unidade_origem: origem.id,
        id_unidade_destino: destino.id,
        fator: conversao.fator,
      },
    });
  }
}

/**
 * Cria o administrador inicial, se ainda não existir.
 * @throws Error se ADMIN_EMAIL ou ADMIN_SENHA não estiverem no .env
 */
async function criarAdministrador(): Promise<void> {
  const email = process.env.ADMIN_EMAIL;
  const senha = process.env.ADMIN_SENHA;
  if (!email || !senha) {
    throw new Error('Defina ADMIN_EMAIL e ADMIN_SENHA no arquivo .env antes de rodar o seed.');
  }
  const existente = await prisma.usuario.findUnique({ where: { email } });
  if (existente) return;

  await prisma.usuario.create({
    data: {
      nome: 'Administrador',
      email,
      senha_hash: await bcrypt.hash(senha, 12),
      perfil: PerfilUsuario.ADMINISTRADOR,
    },
  });
}

async function main(): Promise<void> {
  await criarUnidades();
  await criarConversoes();
  await criarAdministrador();
  console.log('Seed concluído: unidades, conversões e administrador criados.');
}

main()
  .catch((erro) => {
    console.error('Falha no seed:', erro);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
