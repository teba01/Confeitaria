import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, definirAoExpirarSessao, gravarToken, lerToken } from '../api/cliente-http';
import type { Perfil, UsuarioLogado } from '../api/tipos';

/** O que a aplicação sabe sobre o login atual. */
interface Sessao {
  /** Usuário logado, ou null. */
  usuario: UsuarioLogado | null;
  /** true enquanto confere um login guardado de uma visita anterior. */
  carregando: boolean;
  entrar(email: string, senha: string): Promise<void>;
  sair(): void;
  /** true se o usuário for administrador ou tiver um dos perfis informados. */
  pode(...perfis: Perfil[]): boolean;
}

const ContextoSessao = createContext<Sessao | null>(null);

/**
 * Guarda o login para toda a aplicação.
 *
 * Ao abrir o sistema, se houver um token guardado, confere com a API
 * (GET /auth/eu) se ele ainda vale. Se a API responder 401 em qualquer
 * momento, o login é desfeito e a pessoa volta para a tela de entrada.
 */
export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioLogado | null>(null);
  const [carregando, setCarregando] = useState(true);

  const sair = useCallback(() => {
    gravarToken(null);
    setUsuario(null);
  }, []);

  useEffect(() => {
    definirAoExpirarSessao(sair);
    if (!lerToken()) {
      setCarregando(false);
      return;
    }
    api<UsuarioLogado>('/auth/eu')
      .then(setUsuario)
      .catch(() => gravarToken(null))
      .finally(() => setCarregando(false));
  }, [sair]);

  const entrar = useCallback(async (email: string, senha: string) => {
    const resposta = await api<{ token: string; usuario: UsuarioLogado }>('/auth/login', {
      metodo: 'POST',
      corpo: { email, senha },
    });
    gravarToken(resposta.token);
    setUsuario(resposta.usuario);
  }, []);

  const pode = useCallback(
    (...perfis: Perfil[]) => !!usuario && (usuario.perfil === 'ADMINISTRADOR' || perfis.includes(usuario.perfil)),
    [usuario],
  );

  const valor = useMemo(() => ({ usuario, carregando, entrar, sair, pode }), [usuario, carregando, entrar, sair, pode]);
  return <ContextoSessao.Provider value={valor}>{children}</ContextoSessao.Provider>;
}

/** Acessa a sessão em qualquer tela. */
export function useSessao(): Sessao {
  const sessao = useContext(ContextoSessao);
  if (!sessao) throw new Error('useSessao precisa estar dentro de ProvedorSessao.');
  return sessao;
}
