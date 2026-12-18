import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, montarQuery } from '../api/cliente-http';
import type { StatusPagamento, StatusPedido } from '../api/tipos';
import { Aviso, Botao, CabecalhoPagina, CampoTexto, Carregando, EstadoVazio } from '../componentes/ui';
import { dataDoDia, hojeParaCampo, moeda, NOME_CUSTO_PEDIDO, NOME_STATUS_PAGAMENTO, NOME_STATUS_PEDIDO } from '../utils/formatos';

interface RelatorioVendas {
  periodo: { de: string; ate: string };
  totais: {
    pedidos: number;
    finalizados: number;
    emAndamento: number;
    cancelados: number;
    semCusto: number;
    faturamento: string;
    recebido: string;
    aReceber: string;
    custo: string;
    lucro: string;
    margem: number | null;
    ticketMedio: string;
    custosPorTipo: Record<string, string>;
  };
  pedidos: {
    id: string;
    numero: string;
    data: string;
    cliente: string;
    status: StatusPedido;
    statusPagamento: StatusPagamento;
    total: string;
    recebido: string;
    custo: string | null;
    lucro: string | null;
    margem: number | null;
    congelado: boolean;
  }[];
  limiteAtingido: boolean;
}

/** 'AAAA-MM-DD' a partir de uma data local. */
const paraDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Períodos prontos, calculados a partir de hoje. */
function periodosProntos() {
  const hoje = new Date();
  const a = hoje.getFullYear();
  const m = hoje.getMonth();
  return {
    mes: { rotulo: 'Este mês', de: paraDia(new Date(a, m, 1)), ate: paraDia(new Date(a, m + 1, 0)) },
    passado: { rotulo: 'Mês passado', de: paraDia(new Date(a, m - 1, 1)), ate: paraDia(new Date(a, m, 0)) },
    trinta: { rotulo: 'Últimos 30 dias', de: paraDia(new Date(a, m, hoje.getDate() - 29)), ate: paraDia(hoje) },
    ano: { rotulo: 'Este ano', de: `${a}-01-01`, ate: `${a}-12-31` },
  };
}

/** Participação em %, com uma casa quando for menor que 1% (para não mostrar "0%"). */
function porcentagem(parte: number, total: number) {
  if (total <= 0) return '0%';
  const p = (parte / total) * 100;
  return `${p < 1 ? p.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : Math.round(p)}%`;
}

/** Número no formato do Excel brasileiro (vírgula decimal, sem milhar). */
const numeroPlanilha = (v: string | number | null) => (v === null ? '' : String(v).replace('.', ','));

/**
 * Baixa o relatório como planilha (CSV com ";" e vírgula decimal, que o
 * Excel em português abre direto; o BOM garante os acentos).
 */
function baixarPlanilha(r: RelatorioVendas) {
  const cabecalho = ['Data', 'Pedido', 'Cliente', 'Status', 'Pagamento', 'Total', 'Recebido', 'Custo', 'Lucro', 'Margem (%)', 'Resultado'];
  const linhas = r.pedidos.map((p) => {
    const cancelado = p.status === 'CANCELADO';
    return [
    dataDoDia(p.data),
    p.numero,
    p.cliente,
    NOME_STATUS_PEDIDO[p.status],
    NOME_STATUS_PAGAMENTO[p.statusPagamento],
    numeroPlanilha(p.total),
    numeroPlanilha(p.recebido),
    cancelado ? '' : numeroPlanilha(p.custo),
    cancelado ? '' : numeroPlanilha(p.lucro),
    cancelado ? '' : numeroPlanilha(p.margem),
    cancelado ? 'Cancelado' : p.custo === null ? 'Sem custo (produção não começou)' : p.congelado ? 'Congelado' : 'Prévia',
  ];
  });
  const escapar = (c: string) => (/[";\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
  const csv = '\uFEFF' + [cabecalho, ...linhas].map((l) => l.map((c) => escapar(String(c))).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `Vendas e lucro ${r.periodo.de} a ${r.periodo.ate}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function Cartao({ rotulo, valor, detalhe, destaque }: { rotulo: string; valor: string; detalhe?: string; destaque?: 'bom' | 'ruim' }) {
  const cor = destaque === 'ruim' ? 'text-erro' : destaque === 'bom' ? 'text-pistache' : '';
  return (
    <div className="rounded-xl border border-linha bg-superficie p-4">
      <dt className="text-sm text-tinta-suave">{rotulo}</dt>
      <dd className={`numeros font-titulo text-3xl font-bold ${cor}`}>{valor}</dd>
      {detalhe && <dd className="text-sm text-tinta-suave">{detalhe}</dd>}
    </div>
  );
}

/** Relatório de vendas e lucro por período (somente administrador). */
export function Relatorios() {
  const prontos = periodosProntos();
  const [de, setDe] = useState(prontos.mes.de);
  const [ate, setAte] = useState(prontos.mes.ate);
  const consulta = useQuery({
    queryKey: ['/relatorios/vendas', de, ate],
    queryFn: () => api<RelatorioVendas>('/relatorios/vendas' + montarQuery({ de, ate })),
    enabled: Boolean(de && ate && de <= ate),
  });
  const r = consulta.data;
  const t = r?.totais;
  const custos = t ? Object.entries(t.custosPorTipo).sort(([, a], [, b]) => Number(b) - Number(a)) : [];
  const maiorCusto = custos.length ? Number(custos[0][1]) : 0;

  return (
    <div>
      <CabecalhoPagina
        titulo="Vendas e lucro"
        descricao="Quanto a confeitaria vendeu, recebeu, gastou e lucrou no período, pela data de entrega dos pedidos."
        acao={r && r.pedidos.length > 0 && <Botao variante="secundario" icone={<Download className="size-4" />} onClick={() => baixarPlanilha(r)}>Baixar planilha</Botao>}
      />

      <div className="mb-6 flex flex-wrap items-end gap-3">
        {Object.values(prontos).map((p) => (
          <button key={p.rotulo} onClick={() => { setDe(p.de); setAte(p.ate); }} aria-pressed={de === p.de && ate === p.ate}
            className={`rounded-full border px-3 py-1.5 text-sm font-bold ${de === p.de && ate === p.ate ? 'border-botao bg-botao text-white' : 'border-linha bg-superficie text-tinta-suave hover:text-tinta'}`}>
            {p.rotulo}
          </button>
        ))}
        <div className="flex items-end gap-2">
          <div className="w-40"><CampoTexto rotulo="De" type="date" value={de} max={ate || undefined} onChange={(e) => setDe(e.target.value)} /></div>
          <div className="w-40"><CampoTexto rotulo="Até" type="date" value={ate} min={de || undefined} onChange={(e) => setAte(e.target.value)} /></div>
        </div>
      </div>

      {de > ate && <Aviso>A data final deve ser depois da inicial.</Aviso>}
      {consulta.isLoading && <Carregando />}
      {consulta.isError && <Aviso>Não foi possível carregar o relatório. Tente de novo.</Aviso>}

      {t && r && (
        <>
          <dl className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Cartao rotulo="Faturamento" valor={moeda(t.faturamento)} detalhe={`${t.pedidos} pedidos · ticket médio ${moeda(t.ticketMedio)}`} />
            <Cartao rotulo="Recebido" valor={moeda(t.recebido)} detalhe={Number(t.aReceber) > 0 ? `Falta receber ${moeda(t.aReceber)}` : 'Tudo recebido'} />
            <Cartao rotulo="Custos" valor={moeda(t.custo)} detalhe="Ingredientes, embalagens, transporte e taxas" />
            <Cartao
              rotulo="Lucro"
              valor={moeda(t.lucro)}
              detalhe={t.margem === null ? undefined : `Margem de ${t.margem.toLocaleString('pt-BR')}%`}
              destaque={Number(t.lucro) < 0 ? 'ruim' : Number(t.lucro) > 0 ? 'bom' : undefined}
            />
          </dl>
          <p className="mb-6 text-sm text-tinta-suave">
            {t.finalizados} finalizados (lucro congelado) · {t.emAndamento} em andamento (lucro previsto com os custos lançados até agora)
            {t.cancelados > 0 && ` · ${t.cancelados} cancelados (fora das contas)`}.
            {t.semCusto > 0 && ` ${t.semCusto} pedido(s) ainda não entraram em produção: estão no faturamento, mas fora do custo e do lucro.`}
          </p>

          {custos.length > 0 && (
            <section className="mb-8 rounded-xl border border-linha bg-superficie p-5">
              <h2 className="mb-4 font-titulo text-xl font-bold">De onde vem o custo</h2>
              <ul className="space-y-3">
                {custos.map(([tipo, valor]) => (
                  <li key={tipo}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span>{NOME_CUSTO_PEDIDO[tipo] ?? tipo}</span>
                      <span className="numeros font-bold">
                        {moeda(valor)} <span className="font-normal text-tinta-suave">· {porcentagem(Number(valor), Number(t.custo))}</span>
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-rose-claro">
                      <div className="h-2.5 rounded-full bg-botao" style={{ width: `${maiorCusto > 0 ? (Number(valor) / maiorCusto) * 100 : 0}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {r.limiteAtingido && <div className="mb-4"><Aviso>O período tem muitos pedidos: mostrando os 2.000 primeiros. Escolha um período menor.</Aviso></div>}
          {r.pedidos.length === 0 ? (
            <EstadoVazio titulo="Nenhum pedido no período" texto="Os pedidos entram pela data de entrega. Escolha outro período." />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-linha bg-superficie">
              <table className="w-full text-left">
                <thead className="border-b border-linha text-xs text-tinta-suave">
                  <tr>
                    {['Entrega', 'Pedido', 'Cliente', 'Status', 'Total', 'Recebido', 'Custo', 'Lucro', 'Margem'].map((c, i) => (
                      <th key={c} className={`px-4 py-2.5 font-bold ${i >= 4 ? 'text-right' : ''}`}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha">
                  {r.pedidos.map((p) => {
                    const cancelado = p.status === 'CANCELADO';
                    return (
                      <tr key={p.id} className={cancelado ? 'text-tinta-suave' : ''}>
                        <td className="numeros whitespace-nowrap px-4 py-2.5">{dataDoDia(p.data)}</td>
                        <td className="numeros whitespace-nowrap px-4 py-2.5"><Link to={`/pedidos?pedido=${p.id}`} className="font-bold text-botao hover:underline">{p.numero}</Link></td>
                        <td className="px-4 py-2.5">{p.cliente}</td>
                        <td className="px-4 py-2.5 text-sm">
                          {NOME_STATUS_PEDIDO[p.status]}
                          {!cancelado && <span className="block text-xs text-tinta-suave">{p.custo === null ? 'sem custo ainda' : p.congelado ? 'congelado' : 'prévia'}</span>}
                        </td>
                        <td className={`numeros whitespace-nowrap px-4 py-2.5 text-right ${cancelado ? 'line-through' : ''}`}>{moeda(p.total)}</td>
                        <td className="numeros whitespace-nowrap px-4 py-2.5 text-right">{moeda(p.recebido)}</td>
                        <td className="numeros whitespace-nowrap px-4 py-2.5 text-right">{cancelado || p.custo === null ? '—' : moeda(p.custo)}</td>
                        <td className={`numeros whitespace-nowrap px-4 py-2.5 text-right font-bold ${!cancelado && p.lucro !== null && Number(p.lucro) < 0 ? 'text-erro' : ''}`}>
                          {cancelado || p.lucro === null ? '—' : moeda(p.lucro)}
                        </td>
                        <td className="numeros whitespace-nowrap px-4 py-2.5 text-right">{cancelado || p.margem === null ? '—' : `${p.margem.toLocaleString('pt-BR')}%`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-xs text-tinta-suave">Atualizado em {new Date().toLocaleString('pt-BR')} · período {dataDoDia(r.periodo.de)} a {dataDoDia(r.periodo.ate)} · hoje é {dataDoDia(hojeParaCampo())}</p>
        </>
      )}
    </div>
  );
}
