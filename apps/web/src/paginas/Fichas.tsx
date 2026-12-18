import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Copy, Plus, Search, Trash2 } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, ErroApi, montarQuery } from '../api/cliente-http';
import type { FichaDaVariacao, FichaTecnica, Ingrediente, LinhaCusto, Paginado, TipoCustoFicha, VisaoCustos } from '../api/tipos';
import { useSessao } from '../auth/sessao';
import { FotoProduto } from '../componentes/FotoProduto';
import { Aviso, Botao, CabecalhoPagina, CampoAreaTexto, CampoSelecao, CampoTexto, Carregando, EstadoVazio, Painel } from '../componentes/ui';
import { useCategorias } from '../hooks/apoio';
import { custo, dataHora, lerNumero, moeda, paraCampo, quantidade } from '../utils/formatos';

const NOME_CUSTO: Record<TipoCustoFicha, string> = {
  EMBALAGEM: 'Embalagem',
  CAIXA: 'Caixa',
  TOPPER: 'Topper',
  DECORACAO: 'Decoração',
  OUTROS: 'Outros',
};

/**
 * Cor da margem: negativa (prejuízo) em vermelho, abaixo de 30% em rosa
 * (atenção), a partir de 30% em verde. 30% é só uma referência visual.
 */
function corMargem(margem: number) {
  if (margem < 0) return 'bg-erro-clara text-erro';
  if (margem < 30) return 'bg-rose-claro text-botao-escuro';
  return 'bg-pistache-clara text-pistache';
}

function SeloMargem({ margem }: { margem: number | null }) {
  if (margem === null) return null;
  return <span className={`numeros inline-block rounded-full px-2.5 py-0.5 text-sm font-bold ${corMargem(margem)}`}>{margem.toLocaleString('pt-BR')}%</span>;
}

// ---------------------------------------------------------------------------
// Editor da ficha
// ---------------------------------------------------------------------------

type LinhaIngrediente = { chave: number; idIngrediente: string; quantidade: string };
type LinhaCustoDireto = { chave: number; tipo: TipoCustoFicha; descricao: string; valor: string };

let proximaChave = 1;
const novaChave = () => proximaChave++;

/** Converte uma ficha salva nas linhas do formulário (usado ao abrir e ao copiar de outra). */
function paraFormulario(ficha: FichaTecnica) {
  return {
    rendimento: paraCampo(ficha.rendimento),
    observacoes: ficha.observacoes ?? '',
    itens: ficha.itens.map((i) => ({ chave: novaChave(), idIngrediente: i.ingrediente.id, quantidade: paraCampo(i.quantidade) })),
    custos: ficha.custos.map((c) => ({ chave: novaChave(), tipo: c.tipo, descricao: c.descricao, valor: paraCampo(c.valor) })),
  };
}

/**
 * Editor da ficha técnica de um tamanho/sabor (Seções 10 e 11).
 *
 * As quantidades são na unidade de USO do ingrediente (g, ml, un), a mesma
 * do estoque. O custo ao lado usa o custo médio atual — a API recalcula ao salvar.
 */
function EditorFicha({ idVariacao, outras, aoSalvar }: { idVariacao: string; outras: LinhaCusto[]; aoSalvar: (texto: string) => void }) {
  const { pode } = useSessao();
  const veMargem = pode('ADMINISTRADOR');
  const cliente = useQueryClient();
  const consulta = useQuery({ queryKey: ['/fichas-tecnicas', idVariacao], queryFn: () => api<FichaDaVariacao>(`/fichas-tecnicas/variacao/${idVariacao}`) });
  const versoes = useQuery({ queryKey: ['/fichas-tecnicas', idVariacao, 'versoes'], queryFn: () => api<FichaTecnica[]>(`/fichas-tecnicas/variacao/${idVariacao}/versoes`) });
  const ingredientes = useQuery({
    queryKey: ['/ingredientes', 'ficha'],
    queryFn: () => api<Paginado<Ingrediente>>('/ingredientes?limite=100').then((r) => r.itens),
  });

  const [carregado, setCarregado] = useState(false);
  const [rendimento, setRendimento] = useState('1');
  const [observacoes, setObservacoes] = useState('');
  const [itens, setItens] = useState<LinhaIngrediente[]>([]);
  const [custos, setCustos] = useState<LinhaCustoDireto[]>([]);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [mensagemCopia, setMensagemCopia] = useState('');

  // Preenche o formulário com a ficha atual (uma vez, ao abrir).
  useEffect(() => {
    if (carregado || !consulta.data) return;
    if (consulta.data.ficha) {
      const f = paraFormulario(consulta.data.ficha);
      setRendimento(f.rendimento);
      setObservacoes(f.observacoes);
      setItens(f.itens);
      setCustos(f.custos);
    } else {
      setItens([{ chave: novaChave(), idIngrediente: '', quantidade: '' }]);
    }
    setCarregado(true);
  }, [consulta.data, carregado]);

  const porId = useMemo(() => new Map((ingredientes.data ?? []).map((i) => [i.id, i])), [ingredientes.data]);

  /** Mesma conta da API, para mostrar enquanto a pessoa digita. */
  const previa = useMemo(() => {
    const custoIngredientes = itens.reduce((s, l) => s + Number(porId.get(l.idIngrediente)?.custo_medio_atual ?? 0) * (lerNumero(l.quantidade) ?? 0), 0);
    const custoDireto = custos.reduce((s, c) => s + (lerNumero(c.valor) ?? 0), 0);
    const receita = custoIngredientes + custoDireto;
    const rend = lerNumero(rendimento) ?? 0;
    const unitario = rend > 0 ? receita / rend : 0;
    const preco = Number(consulta.data?.variacao.preco_venda ?? 0);
    const lucro = preco - unitario;
    const margem = preco > 0 ? Math.round((lucro / preco) * 1000) / 10 : null;
    return { custoIngredientes, custoDireto, receita, unitario, preco, lucro, margem };
  }, [itens, custos, rendimento, porId, consulta.data]);

  const semCusto = itens.map((l) => porId.get(l.idIngrediente)).filter((i): i is Ingrediente => !!i && Number(i.custo_medio_atual) === 0);

  async function copiarDe(idOutra: string) {
    if (!idOutra) return;
    const outra = await api<FichaDaVariacao>(`/fichas-tecnicas/variacao/${idOutra}`);
    if (!outra.ficha) return;
    const f = paraFormulario(outra.ficha);
    setRendimento(f.rendimento);
    setObservacoes(f.observacoes);
    setItens(f.itens);
    setCustos(f.custos);
    setMensagemCopia(`Copiado de ${outra.variacao.produto.nome} · ${outra.variacao.nome}. Ajuste o que mudar e salve.`);
  }

  async function aoEnviar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    setSalvando(true);
    try {
      await api(`/fichas-tecnicas/variacao/${idVariacao}`, {
        metodo: 'PUT',
        corpo: {
          rendimento: lerNumero(rendimento),
          observacoes,
          itens: itens.filter((l) => l.idIngrediente).map((l) => ({ idIngrediente: l.idIngrediente, quantidade: lerNumero(l.quantidade) })),
          custos: custos.filter((c) => c.descricao.trim() || c.valor).map((c) => ({ tipo: c.tipo, descricao: c.descricao || NOME_CUSTO[c.tipo], valor: lerNumero(c.valor) ?? 0 })),
        },
      });
      await cliente.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('/fichas-tecnicas') });
      const v = consulta.data!.variacao;
      aoSalvar(`Ficha de ${v.produto.nome} · ${v.nome} salva. Custo por ${v.produto.unidade_venda}: ${custo(previa.unitario)}.`);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.textoCompleto : 'Não foi possível salvar a ficha.');
    } finally {
      setSalvando(false);
    }
  }

  if (consulta.isLoading || !consulta.data || !carregado) return <Carregando />;
  const { variacao } = consulta.data;
  const copiaveis = outras.filter((o) => o.temFicha && o.idVariacao !== idVariacao);
  const mudarItem = (chave: number, m: Partial<LinhaIngrediente>) => setItens((l) => l.map((x) => (x.chave === chave ? { ...x, ...m } : x)));
  const mudarCusto = (chave: number, m: Partial<LinhaCustoDireto>) => setCustos((l) => l.map((x) => (x.chave === chave ? { ...x, ...m } : x)));

  return (
    <form onSubmit={aoEnviar} className="space-y-7">
      <p className="text-tinta-suave">
        Preço de venda: <strong className="numeros text-tinta">{moeda(variacao.preco_venda)}</strong> por {variacao.produto.unidade_venda}
      </p>
      {erro && <Aviso>{erro}</Aviso>}
      {mensagemCopia && <Aviso tipo="sucesso">{mensagemCopia}</Aviso>}

      {copiaveis.length > 0 && (
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <CampoSelecao rotulo="Copiar a receita de outro produto" ajuda="Útil para sabores parecidos: copie e ajuste só o que muda." defaultValue="" onChange={(e) => void copiarDe(e.target.value)}>
              <option value="">Escolha…</option>
              {copiaveis.map((o) => <option key={o.idVariacao} value={o.idVariacao}>{o.produto.nome} · {o.variacao}</option>)}
            </CampoSelecao>
          </div>
          <Copy className="mb-3 size-5 text-tinta-suave" aria-hidden />
        </div>
      )}

      <CampoTexto
        rotulo={`Rendimento (em ${variacao.produto.unidade_venda})`}
        ajuda={`Quantos ${variacao.produto.unidade_venda === 'unidade' ? 'itens' : variacao.produto.unidade_venda + 's'} desta venda a receita abaixo rende. Ex.: receita de brigadeiro que dá 50 docinhos → 50; um bolo → 1.`}
        inputMode="decimal"
        obrigatorio
        value={rendimento}
        onChange={(e) => setRendimento(e.target.value)}
      />

      <section className="space-y-3">
        <h3 className="font-titulo text-xl font-bold">Ingredientes da receita</h3>
        {ingredientes.data?.length === 0 && <Aviso>Cadastre os ingredientes antes, em <Link to="/ingredientes" className="font-bold underline">Ingredientes</Link>.</Aviso>}
        {itens.map((l) => {
          const ing = porId.get(l.idIngrediente);
          const custoLinha = ing ? Number(ing.custo_medio_atual) * (lerNumero(l.quantidade) ?? 0) : 0;
          return (
            <div key={l.chave} className="grid items-end gap-2 rounded-xl border border-linha bg-superficie p-3 sm:grid-cols-[1fr_9rem_6.5rem_auto]">
              <CampoSelecao rotulo="Ingrediente" value={l.idIngrediente} onChange={(e) => mudarItem(l.chave, { idIngrediente: e.target.value })}>
                <option value="">Escolha…</option>
                {ingredientes.data?.map((i) => <option key={i.id} value={i.id}>{i.nome} ({i.unidade_consumo.sigla})</option>)}
              </CampoSelecao>
              <CampoTexto rotulo={`Quantidade${ing ? ` (${ing.unidade_consumo.sigla})` : ''}`} inputMode="decimal" value={l.quantidade} onChange={(e) => mudarItem(l.chave, { quantidade: e.target.value })} />
              <div className="pb-2.5 text-right">
                <span className="block text-xs text-tinta-suave">Custo</span>
                <span className="numeros font-bold">{custo(custoLinha)}</span>
              </div>
              <Botao type="button" variante="discreto" aria-label="Remover ingrediente" onClick={() => setItens(itens.filter((x) => x.chave !== l.chave))}>
                <Trash2 className="size-4" />
              </Botao>
            </div>
          );
        })}
        <Botao type="button" variante="secundario" icone={<Plus className="size-4" />} onClick={() => setItens([...itens, { chave: novaChave(), idIngrediente: '', quantidade: '' }])}>
          Adicionar ingrediente
        </Botao>
        {semCusto.length > 0 && (
          <Aviso>
            Sem custo ainda (nenhuma compra registrada): {semCusto.map((i) => i.nome).join(', ')}. O custo do produto fica menor do que o real até você registrar a compra em <Link to="/compras" className="font-bold underline">Compras</Link>.
          </Aviso>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="font-titulo text-xl font-bold">Outros custos</h3>
          <p className="text-sm text-tinta-suave">Embalagem, caixa, topper, decoração… valor para a receita inteira. Itens que você controla no estoque podem entrar como ingrediente.</p>
        </div>
        {custos.map((c) => (
          <div key={c.chave} className="grid items-end gap-2 sm:grid-cols-[9rem_1fr_7rem_auto]">
            <CampoSelecao rotulo="Tipo" value={c.tipo} onChange={(e) => mudarCusto(c.chave, { tipo: e.target.value as TipoCustoFicha })}>
              {Object.entries(NOME_CUSTO).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </CampoSelecao>
            <CampoTexto rotulo="Descrição" maxLength={120} placeholder="Ex.: Caixa para bolo 20 cm" value={c.descricao} onChange={(e) => mudarCusto(c.chave, { descricao: e.target.value })} />
            <CampoTexto rotulo="Valor (R$)" inputMode="decimal" placeholder="0,00" value={c.valor} onChange={(e) => mudarCusto(c.chave, { valor: e.target.value })} />
            <Botao type="button" variante="discreto" aria-label="Remover custo" onClick={() => setCustos(custos.filter((x) => x.chave !== c.chave))}>
              <Trash2 className="size-4" />
            </Botao>
          </div>
        ))}
        <Botao type="button" variante="secundario" icone={<Plus className="size-4" />} onClick={() => setCustos([...custos, { chave: novaChave(), tipo: 'EMBALAGEM', descricao: '', valor: '' }])}>
          Adicionar custo
        </Botao>
      </section>

      <CampoAreaTexto rotulo="Modo de preparo / observações" maxLength={2000} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />

      <dl className="numeros space-y-1 rounded-xl bg-superficie p-4">
        <div className="flex justify-between"><dt>Ingredientes</dt><dd>{custo(previa.custoIngredientes)}</dd></div>
        <div className="flex justify-between"><dt>Outros custos</dt><dd>{moeda(previa.custoDireto)}</dd></div>
        <div className="flex justify-between"><dt>Custo da receita</dt><dd>{custo(previa.receita)}</dd></div>
        <div className="flex justify-between border-t border-linha pt-2 font-titulo text-2xl font-bold">
          <dt>Custo por {variacao.produto.unidade_venda}</dt><dd>{custo(previa.unitario)}</dd>
        </div>
        {veMargem && (
          <div className="flex items-center justify-between pt-1">
            <dt>Lucro por {variacao.produto.unidade_venda} (preço {moeda(previa.preco)})</dt>
            <dd className="flex items-center gap-2">{moeda(previa.lucro)} <SeloMargem margem={previa.margem} /></dd>
          </div>
        )}
      </dl>

      <Botao type="submit" carregando={salvando}>Salvar ficha</Botao>

      {versoes.data && versoes.data.length > 1 && (
        <details className="rounded-xl border border-linha bg-superficie p-4">
          <summary className="cursor-pointer font-bold">Versões anteriores ({versoes.data.length - 1})</summary>
          <p className="mt-2 text-sm text-tinta-suave">Custo de cada versão calculado com os preços de hoje, para comparar as receitas.</p>
          <ul className="mt-2 divide-y divide-linha">
            {versoes.data.map((v) => (
              <li key={v.id} className="flex justify-between gap-3 py-2 text-sm">
                <span>{dataHora(v.criado_em)}{v.ativa && <strong> · atual</strong>} · rende {quantidade(v.rendimento)} · {v.itens.length} ingredientes</span>
                <span className="numeros">{custo(v.calculo.custoUnitario)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Tela
// ---------------------------------------------------------------------------

/**
 * Fichas e custos: cada tamanho/sabor com seu custo pela ficha técnica e,
 * para o administrador, lucro e margem pelo preço de tabela.
 * Abrir com ?variacao=<id> abre direto a ficha daquela variação.
 */
export function Fichas() {
  const { pode } = useSessao();
  const veMargem = pode('ADMINISTRADOR');
  const categorias = useCategorias('produto');
  const [parametros, setParametros] = useSearchParams();
  const [busca, setBusca] = useState('');
  const [buscaEfetiva, setBuscaEfetiva] = useState('');
  const [idCategoria, setIdCategoria] = useState('');
  const [soSemFicha, setSoSemFicha] = useState(false);
  const [mensagem, setMensagem] = useState('');
  const aberta = parametros.get('variacao');

  useEffect(() => {
    const espera = setTimeout(() => setBuscaEfetiva(busca.trim()), 300);
    return () => clearTimeout(espera);
  }, [busca]);

  const consulta = useQuery({
    queryKey: ['/fichas-tecnicas/custos', buscaEfetiva, idCategoria],
    queryFn: () => api<VisaoCustos>('/fichas-tecnicas/custos' + montarQuery({ busca: buscaEfetiva, idCategoria })),
  });
  const todas = useQuery({ queryKey: ['/fichas-tecnicas/custos', 'todas'], queryFn: () => api<VisaoCustos>('/fichas-tecnicas/custos') });
  const v = consulta.data;
  const linhas = (v?.linhas ?? []).filter((l) => !soSemFicha || !l.temFicha);
  const linhaAberta = todas.data?.linhas.find((l) => l.idVariacao === aberta);

  // Agrupa as linhas por produto, mantendo a ordem.
  const grupos = useMemo(() => {
    const mapa = new Map<string, LinhaCusto[]>();
    for (const l of linhas) mapa.set(l.produto.id, [...(mapa.get(l.produto.id) ?? []), l]);
    return [...mapa.values()];
  }, [linhas]);

  const abrir = (id: string | null) => {
    setParametros(id ? { variacao: id } : {}, { replace: true });
  };

  return (
    <div>
      <CabecalhoPagina
        titulo="Fichas e custos"
        descricao={veMargem ? 'A receita de cada produto, quanto custa fazer e quanto sobra pelo preço de venda. O custo acompanha o preço das compras.' : 'A receita de cada produto e quanto custa fazer. O custo acompanha o preço das compras.'}
      />
      {mensagem && <div className="mb-4"><Aviso tipo="sucesso">{mensagem}</Aviso></div>}

      {v && (
        <dl className={`mb-6 grid gap-4 ${veMargem ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          <div className="rounded-xl border border-linha bg-superficie p-4">
            <dt className="text-sm text-tinta-suave">Tamanhos e sabores ativos</dt>
            <dd className="numeros font-titulo text-3xl font-bold">{v.totais.variacoes}</dd>
          </div>
          <button onClick={() => setSoSemFicha(!soSemFicha)} className={`rounded-xl border p-4 text-left ${v.totais.semFicha > 0 ? 'border-rose bg-rose-claro' : 'border-linha bg-superficie'}`}>
            <span className="block text-sm text-tinta-suave">Sem ficha técnica</span>
            <span className="numeros block font-titulo text-3xl font-bold">{v.totais.semFicha}</span>
            {v.totais.semFicha > 0 && <span className="text-sm text-botao-escuro">{soSemFicha ? 'Mostrar todos' : 'Ver quais'}</span>}
          </button>
          {veMargem && (
            <div className="rounded-xl border border-linha bg-superficie p-4">
              <dt className="text-sm text-tinta-suave">Margem média (com ficha)</dt>
              <dd className="numeros font-titulo text-3xl font-bold">{v.totais.margemMedia === null ? '—' : `${v.totais.margemMedia.toLocaleString('pt-BR')}%`}</dd>
            </div>
          )}
        </dl>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tinta-suave" aria-hidden />
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar produto" aria-label="Buscar produto"
            className="w-full rounded-lg border border-linha bg-superficie py-2.5 pl-9 pr-3 focus:border-botao focus:outline-none" />
        </div>
        <select value={idCategoria} onChange={(e) => setIdCategoria(e.target.value)} aria-label="Categoria" className="rounded-lg border border-linha bg-superficie px-3 py-2.5">
          <option value="">Todas as categorias</option>
          {categorias.data?.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-botao" checked={soSemFicha} onChange={(e) => setSoSemFicha(e.target.checked)} />
          Só sem ficha
        </label>
      </div>

      {consulta.isLoading && <Carregando />}
      {v && grupos.length === 0 && <EstadoVazio titulo="Nada encontrado" texto={soSemFicha ? 'Todos os produtos têm ficha técnica.' : 'Confira a busca ou a categoria.'} />}
      <ul className="space-y-4">
        {grupos.map((grupo) => {
          const p = grupo[0].produto;
          return (
            <li key={p.id} className="overflow-hidden rounded-xl border border-linha bg-superficie">
              <div className="flex items-center gap-3 border-b border-linha px-4 py-3">
                <FotoProduto produto={p} tamanho="size-12" />
                <div>
                  <h2 className="font-titulo text-xl font-bold">{p.nome}</h2>
                  <p className="text-sm text-tinta-suave">{p.categoria.nome}</p>
                </div>
              </div>
              <table className="w-full table-fixed text-left">
                <thead className="sr-only sm:not-sr-only">
                  <tr className="text-xs text-tinta-suave">
                    <th className="px-4 pt-2 font-bold">Tamanho / sabor</th>
                    <th className="w-24 px-4 pt-2 text-right font-bold sm:w-32">Preço</th>
                    <th className="w-24 px-4 pt-2 text-right font-bold sm:w-32">Custo</th>
                    {veMargem && <th className="hidden w-32 px-4 pt-2 text-right font-bold sm:table-cell">Lucro</th>}
                    {veMargem && <th className="w-24 px-4 pt-2 text-right font-bold sm:w-28">Margem</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha">
                  {grupo.map((l) => (
                    <tr key={l.idVariacao} className="cursor-pointer hover:bg-fundo" onClick={() => { setMensagem(''); abrir(l.idVariacao); }}>
                      <td className="px-4 py-3">
                        <button type="button" className="text-left font-bold text-botao hover:underline">{l.variacao}</button>
                        {!l.temFicha && <span className="block text-sm text-botao-escuro">Sem ficha: clique para montar a receita</span>}
                        {l.avisos.length > 0 && (
                          <span className="flex items-center gap-1 text-sm text-erro"><AlertTriangle className="size-3.5" /> {l.avisos[0]}</span>
                        )}
                      </td>
                      <td className="numeros px-4 py-3 text-right">{moeda(l.preco)}</td>
                      <td className="numeros px-4 py-3 text-right">{l.custoUnitario === null ? '—' : custo(l.custoUnitario)}</td>
                      {veMargem && <td className="numeros hidden px-4 py-3 text-right sm:table-cell">{l.lucro === null ? '—' : moeda(l.lucro)}</td>}
                      {veMargem && <td className="px-4 py-3 text-right"><SeloMargem margem={l.margem} /></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </li>
          );
        })}
      </ul>

      <Painel
        aberto={!!aberta}
        largo
        titulo={linhaAberta ? `Ficha técnica — ${linhaAberta.produto.nome} · ${linhaAberta.variacao}` : 'Ficha técnica'}
        aoFechar={() => abrir(null)}
      >
        {aberta && (
          <EditorFicha
            key={aberta}
            idVariacao={aberta}
            outras={todas.data?.linhas ?? []}
            aoSalvar={(texto) => { setMensagem(texto); abrir(null); }}
          />
        )}
      </Painel>
    </div>
  );
}
