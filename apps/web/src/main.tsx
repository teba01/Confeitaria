import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ProvedorSessao } from './auth/sessao';
import './estilos.css';

/**
 * Ponto de entrada das telas.
 * - QueryClient: guarda em memória as listas já carregadas da API.
 * - ProvedorSessao: guarda quem está logado.
 */
const clienteConsultas = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (tentativas, erro) => tentativas < 2 && (erro as { status?: number }).status === 0,
      refetchOnWindowFocus: false,
    },
  },
});

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <QueryClientProvider client={clienteConsultas}>
      <ProvedorSessao>
        <App />
      </ProvedorSessao>
    </QueryClientProvider>
  </StrictMode>,
);
