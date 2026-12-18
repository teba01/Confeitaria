import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ErroSistema } from './erros';
import { ehErroPrisma, extrairMensagemTrigger } from './prisma-erros';

/**
 * Traduz as mensagens padrão do class-validator que não têm texto próprio
 * nos DTOs (ex.: campo enviado que o DTO não aceita).
 *
 * @param mensagem - Mensagem original do validador
 * @returns A mensagem em português, ou a original se já estiver traduzida
 *
 * @example
 * traduzirMensagemValidacao('property admin should not exist') // => 'Campo não permitido: admin.'
 */
export function traduzirMensagemValidacao(mensagem: string): string {
  const campoExtra = /^property (.+) should not exist$/.exec(mensagem);
  if (campoExtra) return `Campo não permitido: ${campoExtra[1]}.`;
  if (/^Validation failed \(uuid/.test(mensagem)) return 'Identificador inválido.';
  if (/^Validation failed \(boolean/.test(mensagem)) return 'Use true ou false.';
  return mensagem;
}

/** Formato padrão de toda resposta de erro da API. */
export interface RespostaErro {
  statusCode: number;
  erro: string;
  mensagem: string;
  detalhes?: Record<string, unknown> | string[];
  caminho: string;
  data: string;
}

/**
 * Tratamento centralizado de erros.
 *
 * Converte qualquer erro em uma resposta JSON padronizada, em português:
 * - ErroSistema (erros de negócio) → status e mensagem do próprio erro;
 * - HttpException do Nest (ex.: validação de DTO) → status e mensagens do Nest;
 * - Erros do Prisma/banco → status adequado, sem expor detalhes internos;
 * - Qualquer outro → 500, com o erro completo registrado no log.
 */
@Catch()
export class FiltroExcecoes implements ExceptionFilter {
  private readonly logger = new Logger(FiltroExcecoes.name);

  /**
   * Chamado pelo Nest para todo erro não tratado em controllers e services.
   * @param excecao - O erro lançado
   * @param host - Contexto da requisição HTTP
   */
  catch(excecao: unknown, host: ArgumentsHost): void {
    const contexto = host.switchToHttp();
    const resposta = contexto.getResponse<Response>();
    const requisicao = contexto.getRequest<Request>();

    const corpo = this.montarResposta(excecao, requisicao.url);

    if (corpo.statusCode >= 500) {
      this.logger.error({ err: excecao, caminho: requisicao.url }, 'Erro interno não tratado');
    }

    resposta.status(corpo.statusCode).json(corpo);
  }

  /**
   * Monta o corpo da resposta de erro conforme o tipo do erro.
   * Pública para poder ser testada diretamente.
   */
  montarResposta(excecao: unknown, caminho: string): RespostaErro {
    const base = { caminho, data: new Date().toISOString() };

    if (excecao instanceof ErroSistema) {
      return {
        ...base,
        statusCode: excecao.statusHttp,
        erro: excecao.name,
        mensagem: excecao.message,
        detalhes: excecao.detalhes,
      };
    }

    if (excecao instanceof HttpException) {
      const status = excecao.getStatus();
      const conteudo = excecao.getResponse();
      const mensagens =
        typeof conteudo === 'object' && conteudo !== null && 'message' in conteudo
          ? (conteudo as { message: string | string[] }).message
          : excecao.message;
      return {
        ...base,
        statusCode: status,
        erro: status === HttpStatus.BAD_REQUEST ? 'ErroValidacao' : excecao.name,
        mensagem: Array.isArray(mensagens) ? 'Dados inválidos.' : traduzirMensagemValidacao(String(mensagens)),
        detalhes: Array.isArray(mensagens) ? mensagens.map(traduzirMensagemValidacao) : undefined,
      };
    }

    // Corpo da requisição acima do limite (ex.: foto grande demais), barrado antes do Nest.
    if (typeof excecao === 'object' && excecao !== null && (excecao as { type?: string }).type === 'entity.too.large') {
      return { ...base, statusCode: HttpStatus.PAYLOAD_TOO_LARGE, erro: 'ErroValidacao', mensagem: 'O envio é grande demais. Se for uma foto, use uma imagem menor.' };
    }

    const mensagemTrigger = extrairMensagemTrigger(excecao);
    if (mensagemTrigger) {
      // Exceção levantada por trigger: a mensagem já foi escrita em português no SQL.
      return { ...base, statusCode: HttpStatus.UNPROCESSABLE_ENTITY, erro: 'ErroRegraNegocio', mensagem: mensagemTrigger };
    }

    if (ehErroPrisma(excecao)) {
      return { ...base, ...this.traduzirErroPrisma(excecao.code) };
    }

    return {
      ...base,
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      erro: 'ErroInterno',
      mensagem: 'Ocorreu um erro inesperado. Tente novamente; se persistir, avise o suporte.',
    };
  }

  /**
   * Traduz códigos de erro do Prisma para status HTTP e mensagens amigáveis,
   * sem expor nomes de tabelas ou colunas.
   * @param codigo - Código do erro (ex.: P2002)
   */
  private traduzirErroPrisma(codigo: string): Pick<RespostaErro, 'statusCode' | 'erro' | 'mensagem'> {
    switch (codigo) {
      case 'P2002':
        return { statusCode: HttpStatus.CONFLICT, erro: 'ErroConflito', mensagem: 'Já existe um registro com esse valor.' };
      case 'P2003':
        return { statusCode: HttpStatus.CONFLICT, erro: 'ErroConflito', mensagem: 'Registro relacionado não existe ou está em uso.' };
      case 'P2025':
        return { statusCode: HttpStatus.NOT_FOUND, erro: 'ErroNaoEncontrado', mensagem: 'Registro não encontrado.' };
      default:
        return { statusCode: HttpStatus.INTERNAL_SERVER_ERROR, erro: 'ErroBancoDados', mensagem: 'Falha ao acessar o banco de dados.' };
    }
  }
}
