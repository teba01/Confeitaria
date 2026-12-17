import { HttpStatus } from '@nestjs/common';

/**
 * Erros de negócio do sistema.
 *
 * Os services lançam estes erros; o FiltroExcecoes os converte em respostas
 * HTTP com mensagem em português. Assim, nenhum service precisa conhecer
 * detalhes de HTTP.
 */

/** Classe base de todos os erros conhecidos do sistema. */
export abstract class ErroSistema extends Error {
  /** Código HTTP que a API devolve para este erro. */
  abstract readonly statusHttp: HttpStatus;

  /**
   * @param mensagem - Texto mostrado ao usuário, em português
   * @param detalhes - Informações extras opcionais (ex.: campos inválidos)
   */
  constructor(
    mensagem: string,
    readonly detalhes?: Record<string, unknown>,
  ) {
    super(mensagem);
    this.name = new.target.name;
  }
}

/** Dado de entrada inválido (HTTP 400). Ex.: quantidade zero. */
export class ErroValidacao extends ErroSistema {
  readonly statusHttp = HttpStatus.BAD_REQUEST;
}

/** Login ausente ou inválido (HTTP 401). */
export class ErroAutenticacao extends ErroSistema {
  readonly statusHttp = HttpStatus.UNAUTHORIZED;
}

/** Usuário sem permissão para a ação (HTTP 403). */
export class ErroPermissao extends ErroSistema {
  readonly statusHttp = HttpStatus.FORBIDDEN;
}

/** Registro não encontrado (HTTP 404). */
export class ErroNaoEncontrado extends ErroSistema {
  readonly statusHttp = HttpStatus.NOT_FOUND;
}

/** Conflito com dado existente (HTTP 409). Ex.: e-mail já cadastrado. */
export class ErroConflito extends ErroSistema {
  readonly statusHttp = HttpStatus.CONFLICT;
}

/**
 * Operação válida no formato, mas proibida pela regra de negócio (HTTP 422).
 * Ex.: aprovar orçamento vencido, alterar pedido finalizado.
 */
export class ErroRegraNegocio extends ErroSistema {
  readonly statusHttp = HttpStatus.UNPROCESSABLE_ENTITY;
}
