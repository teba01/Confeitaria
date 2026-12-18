import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, montarQuery } from '../api/cliente-http';
import type { EfeitoEstoque, HistoricoPrecos, ItemEstoque, Movimentacao, Paginado, ResumoEstoque, TipoMovimentacao } from '../api/tipos';
import { useSessao } from '../auth/sessao';
import { FormularioBase } from '../componentes/FormularioBase';
import { Aviso, Botao, CabecalhoPagina, CampoTexto, Carregando, EstadoVazio, Painel, Tabela } from '../componentes/ui';
import { useGravacao } from '../hooks/listagem';
import { custo, data, dataParaApi, hojeParaCampo, lerNumero, moeda, quantidade } from '../utils/formatos';

const NOME_TIPO: Record<TipoMovimentacao, string> = {
  ENTRADA: 'Compra',
  CONSUMO: 'Produção',
  PERDA: 'Perda',
  AJUSTE: 'Ajuste',
  OUTROS: 'Outros',
};

/** Mensagem curta do efeito de uma operação no estoque, com alerta de mínimo/negativo. */
function resumoEfeito(item: ItemEstoque, efeito: EfeitoEstoque): string {
  let texto = `${item.nome}: saldo agora ${quantidade(efeito.saldoApos)} ${item.unidade}.`;
  if (efeito.saldoNegativo) texto += ' Atenção: o saldo ficou negativo.';
  else if (efeito.abaixoDoMinimo) texto += ' Está abaixo do estoque mínimo: hora de comprar.';
  return texto;
}

/** Registro de perda (Seção 7): quantidade e motivo; o custo é calculado pelo custo médio. */
function FormularioPerda({ item, aoConcluir }: { item: ItemEstoque; aoConcluir: (mensagem: string) => void }) {
  const [qtd, setQtd] = useState('');
  const [motivo, setMotivo] = useState('');
  const [dia, setDia] = useState(hojeParaCampo());
  const registrar = useGravacao('/', (corpo: object) => api<{ estoque: EfeitoEstoque; perda: { custo_perda: string } }>('/estoque/perdas', { metodo: 'POST', corpo }));
  const numero = lerNumero(qtd);

  return (
    <FormularioBase
      textoSalvar="Registrar perda"
      aoConcluir={() => undefined}
      aoSalvar={async () => {
        const r = await registrar.mutateAsync({ idIngrediente: item.id, quantidade: numero, motivo, data: dataParaApi(dia) });
        aoConcluir(`Perda registrada (${moeda(r.perda.custo_perda)}). ${resumoEfeito(item, r.estoque)}`);
      }}
    >
      <p className="text-tinta-suave">
        Saldo atual: <strong className="numeros text-tinta">{quantidade(item.saldo)} {item.unidade}</strong>
      </p>
      <CampoTexto rotulo={`Quantidade perdida (${item.unidade})`} inputMode="decimal" obrigatorio value={qtd} onChange={(e) => setQtd(e.target.value)} />
      {numero ? (
        <p className="numeros rounded-lg bg-erro-clara px-4 py-3 text-erro">Custo da perda: {moeda(numero * Number(item.custoMedio))}</p>
      ) : null}
      <CampoTexto rotulo="Motivo" obrigatorio maxLength={300} placeholder="Ex.: queimado, vencido, embalagem danificada, quebra" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <CampoTexto rotulo="Data" type="date" max={hojeParaCampo()} value={dia} onChange={(e) => setDia(e.target.value)} />
    </FormularioBase>
  );
}

/** Ajuste de inventário: a pessoa informa quanto contou; o sistema lança a diferença. */
function FormularioAjuste({ item, aoConcluir }: { item: ItemEstoque; aoConcluir: (mensagem: string) => void }) {
  const [contado, setContado] = useState('');
  const [motivo, setMotivo] = useState('');
  const registrar = useGravacao('/', (corpo: object) => api<EfeitoEstoque>('/estoque/ajustes', { metodo: 'POST', corpo }));
  const numero = lerNumero(contado);
  const diferenca = numero !== undefined ? numero - Number(item.saldo) : undefined;

  return (
    <FormularioBase
      textoSalvar="Ajustar saldo"
      aoConcluir={() => undefined}
      aoSalvar={async () => {
        const r = await registrar.mutateAsync({ idIngrediente: item.id, saldoContado: numero, motivo });
        aoConcluir(`Saldo ajustado. ${resumoEfeito(item, r)}`);
      }}
    >
      <p className="text-tinta-suave">
        O sistema diz que há <strong className="numeros text-tinta">{quantidade(item.saldo)} {item.unidade}</strong>. Conte o que existe de verdade e informe abaixo.
      </p>
      <CampoTexto rotulo={`Quantidade contada (${item.unidade})`} inputMode="decimal" obrigatorio value={contado} onChange={(e) => setContado(e.target.value)} />
      {diferenca !== undefined && diferenca !== 0 && (
        <p className="numeros rounded-lg bg-rose-claro px-4 py-3">
          Diferença: {diferenca > 0 ? '+' : ''}{quantidade(diferenca)} {item.unidade}
        </p>
      )}
      <CampoTexto rotulo="Motivo" obrigatorio maxLength={300} placeholder="Ex.: contagem semanal, compra lançada errada" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
    </FormularioBase>
  );
}

/** Detalhe de um ingrediente: evolução do preço (Seção 5) e últimas movimentações (Seção 6). */
function DetalheIngrediente({ item }: { item: ItemEstoque }) {
  const historico = useQuery({
    queryKey: ['/estoque/historico-precos', item.id],
    queryFn: () => api<HistoricoPrecos>(`/estoque/historico-precos/${item.id}`),
  });
  const movimentacoes = useQuery({
    queryKey: ['/estoque/movimentacoes', item.id],
    queryFn: () => api<Paginado<Movimentacao>>(`/estoque/movimentacoes${montarQuery({ idIngrediente: item.id, limite: 15 })}`),
  });
  const h = historico.data;

  return (
    <div className="space-y-8">
      <dl className="grid grid-cols-2 gap-4">
        <div className="rounded-xl border border-linha bg-superficie p-4">
          <dt className="text-sm text-tinta-suave">Saldo</dt>
          <dd className="numeros font-titulo text-2xl font-bold">{quantidade(item.saldo)} {item.unidade}</dd>
        </div>
        <div className="rounded-xl border border-linha bg-superficie p-4">
          <dt className="text-sm text-tinta-suave">Custo médio</dt>
          <dd className="numeros font-titulo text-2xl font-bold">{custo(item.custoMedio)}</dd>
        </div>
      </dl>

      <section>
        <h3 className="mb-1 font-titulo text-xl font-bold">Evolução do preço</h3>
        {h && h.variacaoTotal !== null && (
          <p className="mb-3 text-sm text-tinta-suave">
            Desde a primeira compra, o preço {h.variacaoTotal >= 0 ? 'subiu' : 'caiu'} {Math.abs(h.variacaoTotal)}%.
          </p>
        )}
        {historico.isLoading && <Carregando />}
        {h?.pontos.length === 0 && <p className="text-tinta-suave">Nenhuma compra registrada ainda.</p>}
        {h && h.pontos.length > 0 && (
          <ul className="divide-y divide-linha rounded-xl border border-linha bg-superficie">
            {[...h.pontos].reverse().map((p, i) => (
              <li key={i} className="flex items-center justify-between gap-3 px-4 py-3">
                <span>
                  <span className="numeros block">{data(p.data)}</span>
                  <span className="text-sm text-tinta-suave">{p.fornecedor ?? 'Sem fornecedor'} · {moeda(p.valorTotal)}</span>
                </span>
                <span className="text-right">
                  <span className="numeros block font-bold">{custo(p.custoUnitario)} / {item.unidade}</span>
                  {p.variacaoPercentual !== null && p.variacaoPercentual !== 0 && (
                    <span className={`numeros inline-flex items-center gap-0.5 text-sm ${p.variacaoPercentual > 0 ? 'text-erro' : 'text-pistache'}`}>
                      {p.variacaoPercentual > 0 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
                      {Math.abs(p.variacaoPercentual)}%
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="mb-3 font-titulo text-xl font-bold">Últimas movimentações</h3>
        {movimentacoes.data?.itens.length === 0 && <p className="text-tinta-suave">Nenhuma movimentação ainda.</p>}
        <ul className="divide-y divide-linha">
          {movimentacoes.data?.itens.map((m) => (
            <li key={m.id} className="flex items-start justify-between gap-3 py-3">
              <span>
                <span className="font-bold">{NOME_TIPO[m.tipo]}</span>
                <span className="block text-sm text-tinta-suave">{data(m.data)} · {m.usuario.nome}</span>
                {m.observacoes && <span className="block text-sm text-tinta-suave">{m.observacoes}</span>}
              </span>
              <span className="numeros text-right">
                <span className={`block font-bold ${Number(m.quantidade) > 0 ? 'text-pistache' : 'text-erro'}`}>
                  {Number(m.quantidade) > 0 ? '+' : ''}{quantidade(m.quantidade)}
                </span>
                <span className="text-sm text-tinta-suave">saldo {quantidade(m.saldo_apos)}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

type Acao = { tipo: 'detalhe' | 'perda' | 'ajuste'; item: ItemEstoque };

/** Tela de estoque: saldo, custo e valor parado de cada ingrediente, com perdas e ajustes. */
export function Estoque() {
  const { pode } = useSessao();
  const [busca, setBusca] = useState('');
  const [buscaEfetiva, setBuscaEfetiva] = useState('');
  const [soAbaixo, setSoAbaixo] = useState(false);
  const [acao, setAcao] = useState<Acao | null>(null);
  const [mensagem, setMensagem] = useState('');
  const podeMovimentar = pode('PRODUCAO');

  useEffect(() => {
    const espera = setTimeout(() => setBuscaEfetiva(busca.trim()), 300);
    return () => clearTimeout(espera);
  }, [busca]);

  const consulta = useQuery({
    queryKey: ['/estoque/resumo', buscaEfetiva, soAbaixo],
    queryFn: () => api<ResumoEstoque>('/estoque/resumo' + montarQuery({ busca: buscaEfetiva, abaixoDoMinimo: soAbaixo || undefined })),
  });
  const r = consulta.data;

  const concluir = (texto: string) => {
    setMensagem(texto);
    setAcao(null);
  };

  return (
    <div>
      <CabecalhoPagina titulo="Estoque" descricao="Quanto há de cada ingrediente, na unidade em que é usado, e quanto isso vale pelo custo médio." />

      {r && (
        <dl className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-linha bg-superficie p-4">
            <dt className="text-sm text-tinta-suave">Valor em estoque</dt>
            <dd className="numeros font-titulo text-3xl font-bold">{moeda(r.totais.valorEmEstoque)}</dd>
          </div>
          <button
            onClick={() => setSoAbaixo(!soAbaixo)}
            className={`rounded-xl border p-4 text-left ${r.totais.abaixoDoMinimo > 0 ? 'border-erro/40 bg-erro-clara' : 'border-linha bg-superficie'}`}
          >
            <span className="block text-sm text-tinta-suave">Abaixo do mínimo</span>
            <span className={`numeros block font-titulo text-3xl font-bold ${r.totais.abaixoDoMinimo > 0 ? 'text-erro' : ''}`}>{r.totais.abaixoDoMinimo}</span>
            {r.totais.abaixoDoMinimo > 0 && <span className="text-sm text-erro">{soAbaixo ? 'Mostrar todos' : 'Ver quais'}</span>}
          </button>
          <div className="rounded-xl border border-linha bg-superficie p-4">
            <dt className="text-sm text-tinta-suave">Ingredientes ativos</dt>
            <dd className="numeros font-titulo text-3xl font-bold">{r.totais.ingredientes}</dd>
          </div>
        </dl>
      )}

      {mensagem && <div className="mb-4"><Aviso tipo="sucesso">{mensagem}</Aviso></div>}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tinta-suave" aria-hidden />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar ingrediente"
            aria-label="Buscar ingrediente"
            className="w-full rounded-lg border border-linha bg-superficie py-2.5 pl-9 pr-3 focus:border-botao focus:outline-none"
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-botao" checked={soAbaixo} onChange={(e) => setSoAbaixo(e.target.checked)} />
          Só abaixo do mínimo
        </label>
      </div>

      {consulta.isLoading && <Carregando />}
      {r && r.itens.length === 0 && (
        <EstadoVazio
          titulo={soAbaixo ? 'Nada abaixo do mínimo' : 'Nenhum ingrediente'}
          texto={soAbaixo ? 'Todos os ingredientes estão com estoque suficiente.' : 'Cadastre ingredientes e registre compras para formar o estoque.'}
        />
      )}
      {r && r.itens.length > 0 && (
        <Tabela cabecalho={['Ingrediente', 'Saldo', 'Mínimo', 'Custo médio', 'Valor', ...(podeMovimentar ? [''] : [])]}>
          {r.itens.map((i) => (
            <tr key={i.id} className="hover:bg-fundo">
              <td className="px-4 py-3">
                <button className="text-left font-bold text-botao hover:underline" onClick={() => setAcao({ tipo: 'detalhe', item: i })}>
                  {i.nome}
                </button>
                <span className="block text-sm text-tinta-suave">{i.categoria}</span>
              </td>
              <td className={`numeros px-4 py-3 ${i.abaixoDoMinimo ? 'font-bold text-erro' : ''}`}>
                {quantidade(i.saldo)} {i.unidade}
                {i.negativo && <span className="block text-xs">negativo</span>}
                {!i.negativo && i.abaixoDoMinimo && <span className="block text-xs">abaixo do mínimo</span>}
              </td>
              <td className="numeros px-4 py-3 text-tinta-suave">{quantidade(i.estoqueMinimo)} {i.unidade}</td>
              <td className="numeros px-4 py-3">{custo(i.custoMedio)} / {i.unidade}</td>
              <td className="numeros px-4 py-3">{moeda(i.valorEmEstoque)}</td>
              {podeMovimentar && (
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <Botao variante="discreto" className="px-2 py-1" onClick={() => { setMensagem(''); setAcao({ tipo: 'perda', item: i }); }}>Perda</Botao>
                  <Botao variante="discreto" className="px-2 py-1" onClick={() => { setMensagem(''); setAcao({ tipo: 'ajuste', item: i }); }}>Ajustar</Botao>
                </td>
              )}
            </tr>
          ))}
        </Tabela>
      )}

      <Painel
        aberto={!!acao}
        titulo={acao ? `${acao.tipo === 'perda' ? 'Registrar perda — ' : acao.tipo === 'ajuste' ? 'Ajustar saldo — ' : ''}${acao.item.nome}` : ''}
        aoFechar={() => setAcao(null)}
      >
        {acao?.tipo === 'detalhe' && <DetalheIngrediente item={acao.item} />}
        {acao?.tipo === 'perda' && <FormularioPerda item={acao.item} aoConcluir={concluir} />}
        {acao?.tipo === 'ajuste' && <FormularioAjuste item={acao.item} aoConcluir={concluir} />}
      </Painel>
    </div>
  );
}
