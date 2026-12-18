import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { api, ErroApi, montarQuery } from '../api/cliente-http';
import type { Categoria } from '../api/tipos';
import { useSessao } from '../auth/sessao';
import { Aviso, Botao, CabecalhoPagina, Carregando, SeloStatus } from '../componentes/ui';
import { useGravacao } from '../hooks/listagem';

type Tipo = 'ingrediente' | 'produto';

/**
 * Lista de categorias de um tipo, com criação, renomeação e
 * inativação direto na lista (sem abrir painel).
 */
function ListaCategorias({ tipo, podeEditar }: { tipo: Tipo; podeEditar: boolean }) {
  const recurso = `/categorias-${tipo}`;
  const [inativas, setInativas] = useState(false);
  const [novoNome, setNovoNome] = useState('');
  const [editando, setEditando] = useState<{ id: string; nome: string } | null>(null);
  const [erro, setErro] = useState('');

  const consulta = useQuery({
    queryKey: [recurso, inativas],
    queryFn: () => api<Categoria[]>(recurso + montarQuery({ inativos: inativas })),
  });
  const criar = useGravacao(recurso, (nome: string) => api(recurso, { metodo: 'POST', corpo: { nome } }));
  const alterar = useGravacao(recurso, ({ id, ...corpo }: { id: string; nome?: string; status?: string }) =>
    api(`${recurso}/${id}`, { metodo: 'PATCH', corpo }),
  );

  /** Executa a gravação e mostra o erro da API, se houver. */
  async function executar(acao: () => Promise<unknown>) {
    setErro('');
    try {
      await acao();
      return true;
    } catch (e) {
      setErro(e instanceof ErroApi ? e.textoCompleto : 'Não foi possível salvar.');
      return false;
    }
  }

  async function aoCriar(evento: FormEvent) {
    evento.preventDefault();
    if (await executar(() => criar.mutateAsync(novoNome))) setNovoNome('');
  }

  async function aoRenomear(evento: FormEvent) {
    evento.preventDefault();
    if (editando && (await executar(() => alterar.mutateAsync(editando)))) setEditando(null);
  }

  const titulo = tipo === 'ingrediente' ? 'Ingredientes e materiais' : 'Produtos';
  const exemplo = tipo === 'ingrediente' ? 'Ex.: Laticínios, Embalagens' : 'Ex.: Bolos, Doces, Kits festa';

  return (
    <section className="rounded-xl border border-linha bg-superficie p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-titulo text-xl font-bold">{titulo}</h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-amora" checked={inativas} onChange={(e) => setInativas(e.target.checked)} />
          Mostrar inativas
        </label>
      </div>

      {erro && <div className="mb-4"><Aviso>{erro}</Aviso></div>}

      {podeEditar && (
        <form onSubmit={aoCriar} className="mb-4 flex gap-2">
          <input
            value={novoNome}
            onChange={(e) => setNovoNome(e.target.value)}
            placeholder={exemplo}
            aria-label={`Nova categoria de ${tipo}`}
            className="min-w-0 flex-1 rounded-lg border border-linha px-3 py-2 focus:border-amora focus:outline-none"
          />
          <Botao type="submit" carregando={criar.isPending} disabled={!novoNome.trim()} icone={<Plus className="size-4" />}>
            Adicionar
          </Botao>
        </form>
      )}

      {consulta.isLoading && <Carregando />}
      {consulta.data?.length === 0 && <p className="py-4 text-ameixa-suave">Nenhuma categoria ainda.</p>}
      <ul className="divide-y divide-linha">
        {consulta.data?.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            {editando?.id === c.id ? (
              <form onSubmit={aoRenomear} className="flex flex-1 gap-2">
                <input
                  autoFocus
                  value={editando.nome}
                  onChange={(e) => setEditando({ ...editando, nome: e.target.value })}
                  aria-label="Novo nome"
                  className="min-w-0 flex-1 rounded-lg border border-amora px-3 py-1.5 focus:outline-none"
                />
                <Botao type="submit" carregando={alterar.isPending}>Salvar</Botao>
                <Botao type="button" variante="discreto" onClick={() => setEditando(null)}>Cancelar</Botao>
              </form>
            ) : (
              <>
                <span className={c.status === 'INATIVO' ? 'text-ameixa-suave' : 'font-bold'}>{c.nome}</span>
                <span className="flex items-center gap-3">
                  {c.status === 'INATIVO' && <SeloStatus status={c.status} />}
                  {podeEditar && (
                    <>
                      <Botao variante="discreto" className="px-2 py-1" onClick={() => setEditando({ id: c.id, nome: c.nome })}>
                        Renomear
                      </Botao>
                      <Botao
                        variante="discreto"
                        className="px-2 py-1"
                        onClick={() => void executar(() => alterar.mutateAsync({ id: c.id, status: c.status === 'ATIVO' ? 'INATIVO' : 'ATIVO' }))}
                      >
                        {c.status === 'ATIVO' ? 'Inativar' : 'Reativar'}
                      </Botao>
                    </>
                  )}
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Tela de categorias: as duas listas lado a lado no computador. */
export function Categorias() {
  const { pode } = useSessao();
  return (
    <div>
      <CabecalhoPagina
        titulo="Categorias"
        descricao="Agrupam ingredientes e produtos para facilitar a busca e os relatórios. Uma categoria com itens ativos não pode ser inativada."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <ListaCategorias tipo="ingrediente" podeEditar={pode('PRODUCAO')} />
        <ListaCategorias tipo="produto" podeEditar={pode('ADMINISTRADOR')} />
      </div>
    </div>
  );
}
