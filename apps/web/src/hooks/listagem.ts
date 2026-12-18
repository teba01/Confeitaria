import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, montarQuery } from '../api/cliente-http';
import type { Paginado } from '../api/tipos';

/**
 * Estado e carregamento de uma lista paginada (clientes, ingredientes...).
 *
 * A busca espera o usuário parar de digitar (300 ms) antes de consultar a
 * API, e volta para a página 1 sempre que a busca ou os filtros mudam.
 *
 * @param recurso - Caminho da API, ex.: '/clientes'
 * @param filtrosExtras - Filtros adicionais, ex.: { idCategoria }
 */
export function useListagem<T>(recurso: string, filtrosExtras: Record<string, string | undefined> = {}) {
  const [busca, setBusca] = useState('');
  const [buscaEfetiva, setBuscaEfetiva] = useState('');
  const [inativos, setInativos] = useState(false);
  const [pagina, setPagina] = useState(1);
  const limite = 25;

  useEffect(() => {
    const espera = setTimeout(() => {
      setBuscaEfetiva(busca.trim());
      setPagina(1);
    }, 300);
    return () => clearTimeout(espera);
  }, [busca]);

  const chaveFiltros = JSON.stringify(filtrosExtras);
  useEffect(() => setPagina(1), [inativos, chaveFiltros]);

  const consulta = useQuery({
    queryKey: [recurso, buscaEfetiva, inativos, pagina, chaveFiltros],
    queryFn: () =>
      api<Paginado<T>>(recurso + montarQuery({ busca: buscaEfetiva, inativos, pagina, limite, ...filtrosExtras })),
    placeholderData: keepPreviousData,
  });

  return { busca, setBusca, inativos, setInativos, pagina, setPagina, limite, consulta };
}

/**
 * Gravação (criar ou alterar) que, ao terminar, recarrega as listas do recurso.
 *
 * @param recurso - Caminho base, ex.: '/clientes' (recarrega tudo que começa por ele)
 */
export function useGravacao<TDados, TResposta = unknown>(
  recurso: string,
  executar: (dados: TDados) => Promise<TResposta>,
) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: executar,
    onSuccess: () => cliente.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith(recurso) }),
  });
}
