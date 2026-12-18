import { useQuery } from '@tanstack/react-query';
import { api } from '../api/cliente-http';
import type { Categoria, Unidade } from '../api/tipos';

/**
 * Dados de apoio usados nos formulários (listas de opções).
 * Mudam pouco, então ficam guardados por 5 minutos.
 */

const CINCO_MINUTOS = 5 * 60_000;

/** Unidades de medida (kg, g, un, pl...). */
export function useUnidades() {
  return useQuery({ queryKey: ['/unidades'], queryFn: () => api<Unidade[]>('/unidades'), staleTime: CINCO_MINUTOS });
}

/** Conversões fixas entre unidades (kg → g = 1000). */
export function useConversoes() {
  return useQuery({
    queryKey: ['/unidades/conversoes'],
    queryFn: () =>
      api<Array<{ fator: string; unidade_origem: { sigla: string }; unidade_destino: { sigla: string } }>>('/unidades/conversoes'),
    staleTime: CINCO_MINUTOS,
  });
}

/** Categorias ativas de ingrediente ou de produto. */
export function useCategorias(tipo: 'ingrediente' | 'produto') {
  const recurso = `/categorias-${tipo}`;
  return useQuery({ queryKey: [recurso, false], queryFn: () => api<Categoria[]>(recurso), staleTime: CINCO_MINUTOS });
}
