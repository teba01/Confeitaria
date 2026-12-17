/**
 * Funções para reconhecer erros do Prisma/PostgreSQL sem depender das
 * classes internas do Prisma (facilita os testes).
 *
 * Códigos usados:
 * - P2002: violação de UNIQUE
 * - P2003: violação de chave estrangeira
 * - P2025: registro não encontrado
 * - P0001: exceção lançada por trigger do banco (prisma/sql/protecoes.sql)
 */

/** Formato mínimo de um erro conhecido do Prisma. */
interface ErroPrismaConhecido {
  code: string;
  meta?: { target?: string[] | string; field_name?: string; message?: string };
  message: string;
}

/**
 * Verifica se o valor é um erro conhecido do Prisma (tem `code` no formato Pxxxx).
 * @param erro - Qualquer valor capturado em um catch
 */
export function ehErroPrisma(erro: unknown): erro is ErroPrismaConhecido {
  return (
    typeof erro === 'object' &&
    erro !== null &&
    typeof (erro as { code?: unknown }).code === 'string' &&
    /^P\d{4}$/.test((erro as { code: string }).code)
  );
}

/**
 * Extrai a mensagem de uma exceção lançada por trigger do banco (código P0001).
 *
 * O Prisma não converte esses erros em `code`; ele os entrega como erro
 * desconhecido com a mensagem do PostgreSQL embutida no texto, por exemplo:
 * `PostgresError { code: "P0001", message: "Registro de auditoria não pode..." }`.
 *
 * @param erro - Erro capturado
 * @returns O texto escrito no RAISE EXCEPTION, ou null se não for erro de trigger
 */
export function extrairMensagemTrigger(erro: unknown): string | null {
  if (typeof erro !== 'object' || erro === null) return null;
  const mensagem = (erro as { message?: unknown }).message;
  if (typeof mensagem !== 'string' || !mensagem.includes('P0001')) return null;
  const correspondencia = /code: "P0001", message: "([^"]+)"/.exec(mensagem);
  return correspondencia?.[1] ?? 'Operação recusada por uma regra do banco de dados.';
}

/**
 * Verifica se o erro é uma violação de UNIQUE, opcionalmente num campo específico.
 *
 * @param erro - Erro capturado
 * @param campo - Nome da coluna (ex.: 'codigo'). Se omitido, qualquer UNIQUE.
 * @returns true se for violação de unicidade (no campo, quando informado)
 *
 * @example
 * ehViolacaoUnicidade(erro, 'codigo') // true quando o código gerado já existe
 */
export function ehViolacaoUnicidade(erro: unknown, campo?: string): boolean {
  if (!ehErroPrisma(erro) || erro.code !== 'P2002') return false;
  if (!campo) return true;
  const alvo = erro.meta?.target;
  if (Array.isArray(alvo)) return alvo.includes(campo);
  if (typeof alvo === 'string') return alvo.includes(campo);
  return false;
}
