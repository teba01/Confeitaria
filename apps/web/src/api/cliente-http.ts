/**
 * Comunicação com a API.
 *
 * Toda chamada passa por `api()`, que:
 * - monta o endereço completo (VITE_API_URL + caminho);
 * - envia o token de login guardado no navegador;
 * - converte a resposta de erro da API em ErroApi, com a mensagem em português;
 * - avisa a aplicação quando a sessão expira (401), para voltar ao login.
 */

/** Endereço da API, definido no build (ver .env.example). */
export const URL_API = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');

/** Onde o token de login fica guardado no navegador. */
const CHAVE_TOKEN = 'confeitaria.token';

/** Formato do corpo de erro que a API devolve (ver FiltroExcecoes na API). */
interface CorpoErro {
  statusCode: number;
  erro: string;
  mensagem: string;
  detalhes?: string[] | Record<string, unknown>;
}

/** Erro de uma chamada à API, com a mensagem pronta para mostrar ao usuário. */
export class ErroApi extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
    readonly detalhes: string[] = [],
  ) {
    super(mensagem);
    this.name = 'ErroApi';
  }

  /** Mensagem completa: a principal e, se houver, cada campo inválido. */
  get textoCompleto(): string {
    return this.detalhes.length > 0 ? `${this.message} ${this.detalhes.join(' ')}` : this.message;
  }
}

/** Lê o token guardado. O try/catch cobre navegadores que bloqueiam o armazenamento. */
export function lerToken(): string | null {
  try {
    return localStorage.getItem(CHAVE_TOKEN);
  } catch {
    return null;
  }
}

/** Guarda (ou apaga, com null) o token de login. */
export function gravarToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(CHAVE_TOKEN, token);
    else localStorage.removeItem(CHAVE_TOKEN);
  } catch {
    // Sem armazenamento: o login vale só enquanto a aba estiver aberta.
  }
}

/** Função chamada quando a API responde 401 (sessão expirada). Definida pelo AuthProvider. */
let aoExpirarSessao: () => void = () => undefined;
export function definirAoExpirarSessao(funcao: () => void): void {
  aoExpirarSessao = funcao;
}

/**
 * Converte o corpo de erro da API em ErroApi.
 * Exportada para ser testada sem precisar de rede.
 */
export function montarErro(status: number, corpo: unknown): ErroApi {
  const dados = (typeof corpo === 'object' && corpo !== null ? corpo : {}) as Partial<CorpoErro>;
  const detalhes = Array.isArray(dados.detalhes) ? dados.detalhes.map(String) : [];
  if (dados.mensagem) return new ErroApi(status, dados.mensagem, detalhes);
  if (status === 0) return new ErroApi(0, 'Sem conexão com o servidor. Confira a internet e tente de novo.');
  return new ErroApi(status, 'O servidor não respondeu como esperado. Tente de novo em instantes.');
}

/**
 * Faz uma chamada à API.
 *
 * @param caminho - Ex.: '/clientes?busca=maria'
 * @param opcoes - método e corpo (objeto, enviado como JSON)
 * @returns O corpo da resposta já convertido de JSON (undefined em 204)
 * @throws ErroApi com a mensagem da API
 *
 * @example
 * const clientes = await api<Paginado<Cliente>>('/clientes?pagina=2');
 * await api('/clientes', { metodo: 'POST', corpo: { nome: 'Maria' } });
 */
export async function api<T>(caminho: string, opcoes: { metodo?: string; corpo?: unknown } = {}): Promise<T> {
  const token = lerToken();
  let resposta: Response;
  try {
    resposta = await fetch(`${URL_API}${caminho}`, {
      method: opcoes.metodo ?? 'GET',
      headers: {
        ...(opcoes.corpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : undefined,
    });
  } catch {
    throw montarErro(0, null);
  }

  if (resposta.status === 204) return undefined as T;
  const corpo = await resposta.json().catch(() => null);

  if (!resposta.ok) {
    if (resposta.status === 401 && token) aoExpirarSessao();
    throw montarErro(resposta.status, corpo);
  }
  return corpo as T;
}

/**
 * Monta a query string, ignorando valores vazios.
 * @example montarQuery({ busca: 'ana', pagina: 2, inativos: false }) // => '?busca=ana&pagina=2&inativos=false'
 */
export function montarQuery(parametros: Record<string, string | number | boolean | undefined | null>): string {
  const pares = Object.entries(parametros).filter(([, valor]) => valor !== undefined && valor !== null && valor !== '');
  if (pares.length === 0) return '';
  return '?' + pares.map(([chave, valor]) => `${encodeURIComponent(chave)}=${encodeURIComponent(String(valor))}`).join('&');
}
