import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ErroApi } from '../api/cliente-http';
import type { Produto, Status, Variacao } from '../api/tipos';
import { useSessao } from '../auth/sessao';
import { FormularioBase } from '../componentes/FormularioBase';
import {
  Aviso,
  BarraFiltros,
  Botao,
  CabecalhoPagina,
  CampoAreaTexto,
  CampoSelecao,
  CampoTexto,
  Carregando,
  EstadoVazio,
  Etiqueta,
  Paginacao,
  Painel,
  SeloStatus,
} from '../componentes/ui';
import { useCategorias } from '../hooks/apoio';
import { useGravacao, useListagem } from '../hooks/listagem';
import { lerNumero, moeda, paraCampo } from '../utils/formatos';
import { FotoProduto, SecaoFotoProduto } from '../componentes/FotoProduto';

/** Linha de variação no formulário de criação. */
interface LinhaVariacao {
  nome: string;
  preco: string;
}

/** Dados principais do produto (sem as variações). */
function CamposProduto({
  dados,
  aoMudar,
}: {
  dados: { nome: string; idCategoria: string; unidadeVenda: string; descricao: string };
  aoMudar: (dados: { nome: string; idCategoria: string; unidadeVenda: string; descricao: string }) => void;
}) {
  const categorias = useCategorias('produto');
  return (
    <>
      {categorias.data?.length === 0 && (
        <Aviso>
          Cadastre antes uma categoria de produto em <Link to="/categorias" className="font-bold underline">Categorias</Link>.
        </Aviso>
      )}
      <CampoTexto rotulo="Nome" obrigatorio maxLength={160} placeholder="Ex.: Bolo de chocolate" value={dados.nome} onChange={(e) => aoMudar({ ...dados, nome: e.target.value })} />
      <div className="grid gap-5 sm:grid-cols-2">
        <CampoSelecao rotulo="Categoria" obrigatorio value={dados.idCategoria} onChange={(e) => aoMudar({ ...dados, idCategoria: e.target.value })}>
          <option value="">Escolha…</option>
          {categorias.data?.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </CampoSelecao>
        <CampoTexto rotulo="Vendido por" obrigatorio maxLength={20} placeholder="unidade, kg, cento" value={dados.unidadeVenda} onChange={(e) => aoMudar({ ...dados, unidadeVenda: e.target.value })} />
      </div>
      <CampoAreaTexto rotulo="Descrição" maxLength={2000} value={dados.descricao} onChange={(e) => aoMudar({ ...dados, descricao: e.target.value })} />
    </>
  );
}

/** Cadastro de produto novo, já com as variações de tamanho e preço. */
function FormularioNovoProduto({ aoConcluir }: { aoConcluir: () => void }) {
  const [dados, setDados] = useState({ nome: '', idCategoria: '', unidadeVenda: 'unidade', descricao: '' });
  const [variacoes, setVariacoes] = useState<LinhaVariacao[]>([{ nome: 'Padrão', preco: '' }]);
  const criar = useGravacao('/produtos', (corpo: object) => api('/produtos', { metodo: 'POST', corpo }));

  const mudarLinha = (i: number, linha: Partial<LinhaVariacao>) =>
    setVariacoes(variacoes.map((v, j) => (j === i ? { ...v, ...linha } : v)));

  return (
    <FormularioBase
      textoSalvar="Cadastrar produto"
      aoConcluir={aoConcluir}
      aoSalvar={() =>
        criar.mutateAsync({
          ...dados,
          variacoes: variacoes.map((v) => ({ nome: v.nome, precoVenda: lerNumero(v.preco) })),
        })
      }
    >
      <CamposProduto dados={dados} aoMudar={setDados} />
      <fieldset className="space-y-3 rounded-xl border border-linha bg-superficie p-4">
        <legend className="px-1 font-bold">Tamanhos e preços</legend>
        <p className="text-sm text-tinta-suave">
          Um produto pode ter vários tamanhos, cada um com seu preço (ex.: 1 kg, 2 kg). Sem tamanhos, deixe só "Padrão".
        </p>
        {variacoes.map((v, i) => (
          <div key={i} className="flex items-end gap-2">
            <div className="flex-1"><CampoTexto rotulo="Tamanho" maxLength={80} value={v.nome} onChange={(e) => mudarLinha(i, { nome: e.target.value })} /></div>
            <div className="w-32"><CampoTexto rotulo="Preço (R$)" inputMode="decimal" placeholder="90,00" value={v.preco} onChange={(e) => mudarLinha(i, { preco: e.target.value })} /></div>
            <button
              type="button"
              onClick={() => setVariacoes(variacoes.filter((_, j) => j !== i))}
              disabled={variacoes.length === 1}
              className="mb-1 rounded-lg p-2 text-tinta-suave hover:bg-erro-clara hover:text-erro disabled:invisible"
              aria-label={`Remover tamanho ${v.nome}`}
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
        <Botao type="button" variante="discreto" icone={<Plus className="size-4" />} onClick={() => setVariacoes([...variacoes, { nome: '', preco: '' }])}>
          Adicionar tamanho
        </Botao>
      </fieldset>
    </FormularioBase>
  );
}

/** Uma variação existente: mostra a etiqueta e permite mudar preço, nome ou situação. */
function LinhaVariacaoExistente({ produto, variacao }: { produto: Produto; variacao: Variacao }) {
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(variacao.nome);
  const [preco, setPreco] = useState(paraCampo(variacao.preco_venda));
  const [erro, setErro] = useState('');
  const alterar = useGravacao('/produtos', (corpo: object) =>
    api(`/produtos/${produto.id}/variacoes/${variacao.id}`, { metodo: 'PATCH', corpo }),
  );

  async function gravar(corpo: object) {
    setErro('');
    try {
      await alterar.mutateAsync(corpo);
      setEditando(false);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.textoCompleto : 'Não foi possível salvar.');
    }
  }

  const inativa = variacao.status === 'INATIVO';
  return (
    <li className="py-3">
      {erro && <div className="mb-2"><Aviso>{erro}</Aviso></div>}
      {editando ? (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void gravar({ nome, precoVenda: lerNumero(preco) });
          }}
          className="flex flex-wrap items-end gap-2"
        >
          <div className="min-w-32 flex-1"><CampoTexto rotulo="Tamanho" value={nome} onChange={(e) => setNome(e.target.value)} /></div>
          <div className="w-32"><CampoTexto rotulo="Preço (R$)" inputMode="decimal" value={preco} onChange={(e) => setPreco(e.target.value)} /></div>
          <Botao type="submit" carregando={alterar.isPending}>Salvar</Botao>
          <Botao type="button" variante="discreto" onClick={() => setEditando(false)}>Cancelar</Botao>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Etiqueta nome={variacao.nome} valor={moeda(variacao.preco_venda)} inativa={inativa} />
          <span className="flex gap-1">
            {!inativa && (
              <Link to={`/fichas?variacao=${variacao.id}`} className="rounded-lg px-2 py-1 text-sm font-bold text-botao hover:bg-rose-claro">
                Ficha técnica
              </Link>
            )}
            <Botao variante="discreto" className="px-2 py-1" onClick={() => setEditando(true)}>Alterar preço</Botao>
            <Botao variante="discreto" className="px-2 py-1" carregando={alterar.isPending} onClick={() => void gravar({ status: inativa ? 'ATIVO' : 'INATIVO' })}>
              {inativa ? 'Voltar a vender' : 'Parar de vender'}
            </Botao>
          </span>
        </div>
      )}
    </li>
  );
}

/** Edição de produto existente: dados principais e gestão das variações. */
function EdicaoProduto({ idProduto, aoConcluir }: { idProduto: string; aoConcluir: () => void }) {
  const consulta = useQuery({ queryKey: ['/produtos', idProduto], queryFn: () => api<Produto>(`/produtos/${idProduto}`) });
  const produto = consulta.data;

  const [dados, setDados] = useState<{ nome: string; idCategoria: string; unidadeVenda: string; descricao: string } | null>(null);
  const [novaVariacao, setNovaVariacao] = useState({ nome: '', preco: '' });
  const [erroVariacao, setErroVariacao] = useState('');

  const salvar = useGravacao('/produtos', (corpo: object) => api(`/produtos/${idProduto}`, { metodo: 'PATCH', corpo }));
  const mudarStatus = useGravacao('/produtos', (status: Status) => api(`/produtos/${idProduto}`, { metodo: 'PATCH', corpo: { status } }));
  const adicionar = useGravacao('/produtos', (corpo: object) => api(`/produtos/${idProduto}/variacoes`, { metodo: 'POST', corpo }));

  if (!produto) return <Carregando />;
  const formulario = dados ?? {
    nome: produto.nome,
    idCategoria: produto.id_categoria,
    unidadeVenda: produto.unidade_venda,
    descricao: produto.descricao ?? '',
  };

  async function aoAdicionar(e: FormEvent) {
    e.preventDefault();
    setErroVariacao('');
    try {
      await adicionar.mutateAsync({ nome: novaVariacao.nome, precoVenda: lerNumero(novaVariacao.preco) });
      setNovaVariacao({ nome: '', preco: '' });
    } catch (erro) {
      setErroVariacao(erro instanceof ErroApi ? erro.textoCompleto : 'Não foi possível adicionar.');
    }
  }

  return (
    <div className="space-y-8">
      <SecaoFotoProduto produto={produto} />

      <section>
        <h3 className="mb-1 font-titulo text-lg font-bold">Tamanhos e preços</h3>
        <p className="mb-2 text-sm text-tinta-suave">
          Preço novo vale para os próximos orçamentos. Orçamentos e pedidos já feitos mantêm o preço da época.
        </p>
        <ul className="divide-y divide-linha">
          {produto.variacoes.map((v) => <LinhaVariacaoExistente key={v.id} produto={produto} variacao={v} />)}
        </ul>
        <form onSubmit={aoAdicionar} className="mt-3 space-y-2 rounded-xl border border-dashed border-linha p-3">
          {erroVariacao && <Aviso>{erroVariacao}</Aviso>}
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-32 flex-1"><CampoTexto rotulo="Novo tamanho" placeholder="Ex.: 4 kg" value={novaVariacao.nome} onChange={(e) => setNovaVariacao({ ...novaVariacao, nome: e.target.value })} /></div>
            <div className="w-32"><CampoTexto rotulo="Preço (R$)" inputMode="decimal" value={novaVariacao.preco} onChange={(e) => setNovaVariacao({ ...novaVariacao, preco: e.target.value })} /></div>
            <Botao type="submit" variante="secundario" carregando={adicionar.isPending} disabled={!novaVariacao.nome.trim()}>Adicionar</Botao>
          </div>
        </form>
      </section>

      <section>
        <h3 className="mb-3 font-titulo text-lg font-bold">Dados do produto</h3>
        <FormularioBase
          textoSalvar="Salvar alterações"
          status={produto.status}
          aoMudarStatus={(s) => mudarStatus.mutateAsync(s)}
          aoConcluir={aoConcluir}
          aoSalvar={() => salvar.mutateAsync(formulario)}
        >
          <p className="numeros text-sm text-tinta-suave">Código {produto.codigo}</p>
          <CamposProduto dados={formulario} aoMudar={setDados} />
        </FormularioBase>
      </section>
    </div>
  );
}

/** Tela de produtos: cada produto aparece com as etiquetas de preço dos seus tamanhos. */
export function Produtos() {
  const { pode } = useSessao();
  const [idCategoria, setIdCategoria] = useState('');
  const categorias = useCategorias('produto');
  const lista = useListagem<Produto>('/produtos', { idCategoria: idCategoria || undefined });
  const [painel, setPainel] = useState<{ produto?: Produto } | null>(null);
  const podeEditar = pode('ADMINISTRADOR');
  const dados = lista.consulta.data;

  return (
    <div>
      <CabecalhoPagina
        titulo="Produtos"
        descricao="O que a confeitaria vende. Cada tamanho tem seu preço e, na próxima fase, sua ficha técnica com o custo."
        acao={podeEditar && <Botao icone={<Plus className="size-4" />} onClick={() => setPainel({})}>Novo produto</Botao>}
      />
      <BarraFiltros busca={lista.busca} aoBuscar={lista.setBusca} inativos={lista.inativos} aoMudarInativos={lista.setInativos}>
        <select
          value={idCategoria}
          onChange={(e) => setIdCategoria(e.target.value)}
          aria-label="Filtrar por categoria"
          className="rounded-lg border border-linha bg-superficie px-3 py-2.5"
        >
          <option value="">Todas as categorias</option>
          {categorias.data?.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </BarraFiltros>

      {lista.consulta.isLoading && <Carregando />}
      {dados && dados.total === 0 && (
        <EstadoVazio
          titulo={lista.busca || idCategoria ? 'Nenhum produto encontrado' : 'Nenhum produto cadastrado'}
          texto={lista.busca || idCategoria ? 'Confira a busca e o filtro de categoria.' : 'Cadastre os bolos, doces e kits que você vende, com o preço de cada tamanho.'}
          acao={podeEditar && !lista.busca && !idCategoria && <Botao onClick={() => setPainel({})}>Cadastrar o primeiro produto</Botao>}
        />
      )}
      {dados && dados.total > 0 && (
        <>
          <ul className="divide-y divide-linha overflow-hidden rounded-xl border border-linha bg-superficie">
            {dados.itens.map((p) => (
              <li key={p.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                <FotoProduto produto={p} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    {podeEditar ? (
                      <button className="text-left font-titulo text-lg font-bold text-botao hover:underline" onClick={() => setPainel({ produto: p })}>
                        {p.nome}
                      </button>
                    ) : (
                      <span className="font-titulo text-lg font-bold">{p.nome}</span>
                    )}
                    <span className="numeros text-sm text-tinta-suave">{p.codigo}</span>
                    {p.status === 'INATIVO' && <SeloStatus status={p.status} />}
                  </div>
                  <p className="text-sm text-tinta-suave">{p.categoria.nome} · vendido por {p.unidade_venda}</p>
                </div>
                </div>
                <div className="flex flex-wrap gap-2 sm:justify-end">
                  {p.variacoes
                    .filter((v) => v.status === 'ATIVO' || lista.inativos)
                    .map((v) => (
                      <Etiqueta key={v.id} nome={v.nome} valor={moeda(v.preco_venda)} inativa={v.status === 'INATIVO'} />
                    ))}
                </div>
              </li>
            ))}
          </ul>
          <Paginacao pagina={dados.pagina} limite={dados.limite} total={dados.total} aoMudar={lista.setPagina} />
        </>
      )}

      <Painel aberto={!!painel} titulo={painel?.produto ? painel.produto.nome : 'Novo produto'} aoFechar={() => setPainel(null)}>
        {painel &&
          (painel.produto ? (
            <EdicaoProduto key={painel.produto.id} idProduto={painel.produto.id} aoConcluir={() => setPainel(null)} />
          ) : (
            <FormularioNovoProduto aoConcluir={() => setPainel(null)} />
          ))}
      </Painel>
    </div>
  );
}
