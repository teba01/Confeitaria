/**
 * Valida as variáveis de ambiente na inicialização da API.
 *
 * Falhar cedo, com mensagem clara, evita que a API suba "meio configurada"
 * e quebre só quando alguém tenta fazer login ou gravar algo.
 *
 * @param ambiente - Variáveis lidas do .env / do painel do Render
 * @returns As mesmas variáveis, se estiverem válidas
 * @throws Error listando todas as variáveis obrigatórias que faltam
 */
export function validarAmbiente(ambiente: Record<string, unknown>): Record<string, unknown> {
  const obrigatorias = ['DATABASE_URL', 'JWT_SEGREDO'];
  const faltando = obrigatorias.filter((nome) => !ambiente[nome]);

  if (faltando.length > 0) {
    throw new Error(`Variáveis de ambiente obrigatórias ausentes: ${faltando.join(', ')}`);
  }

  const segredo = String(ambiente.JWT_SEGREDO);
  if (segredo.length < 32) {
    throw new Error('JWT_SEGREDO deve ter pelo menos 32 caracteres.');
  }

  return ambiente;
}
