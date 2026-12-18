import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarDays, MapPin, MessageCircle, Trash2 } from 'lucide-react';
import { FormEvent, ReactNode, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, ErroApi } from '../api/cliente-http';
import type { FormaPagamento, Pedido, PedidoResumo, StatusPagamento, StatusPedido, TipoCustoPedido, TipoTransporte } from '../api/tipos';
import { useSessao } from '../auth/sessao';
import { FotoProduto } from '../componentes/FotoProduto';
import { Aviso, Botao, CabecalhoPagina, CampoAreaTexto, CampoSelecao, CampoTexto, Carregando, EstadoVazio, Paginacao, Painel } from '../componentes/ui';
import { useListagem } from '../hooks/listagem';
import {
  dataDoDia,
  dataHora,
  hojeParaCampo,
  lerNumero,
  moeda,
  NOME_CUSTO_PEDIDO,
  NOME_PAGAMENTO,
  NOME_PERSONALIZACAO,
  NOME_STATUS_PAGAMENTO,
  NOME_STATUS_PEDIDO,
  NOME_TRANSPORTE,
  quantidade,
  telefone,
  tituloDoDia,
} from '../utils/formatos';

// ---------------------------------------------------------------------------
// Selos e textos
// ---------------------------------------------------------------------------

const COR_STATUS: Record<StatusPedido, string> = {
  AGUARDANDO_PRODUCAO: 'bg-creme text-tinta',
  EM_PRODUCAO: 'bg-rose-claro text-botao-escuro',
  PRONTO: 'bg-pistache-clara text-pistache',
  SAIU_PARA_ENTREGA: 'bg-tinta text-fundo',
  ENTREGUE: 'bg-pistache text-white',
  FINALIZADO: 'bg-fundo text-tinta-suave border border-linha',
  CANCELADO: 'bg-erro-clara text-erro',
};

function SeloStatusPedido({ status }: { status: StatusPedido }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-bold ${COR_STATUS[status]}`}>{NOME_STATUS_PEDIDO[status]}</span>;
}

function SeloPagamento({ status }: { status: StatusPagamento }) {
  const cor = status === 'PAGO' ? 'text-pistache' : status === 'PARCIALMENTE_PAGO' ? 'text-botao-escuro' : 'text-erro';
  return <span className={`whitespace-nowrap text-sm font-bold ${cor}`}>{NOME_STATUS_PAGAMENTO[status]}</span>;
}

/** Texto do botão que leva o pedido ao próximo status. */
const ACAO_PARA: Record<StatusPedido, string> = {
  AGUARDANDO_PRODUCAO: '',
  EM_PRODUCAO: 'Começar a produção',
  PRONTO: 'Marcar como pronto',
  SAIU_PARA_ENTREGA: 'Saiu para entrega',
  ENTREGUE: 'Marcar como entregue',
  FINALIZADO: 'Finalizar pedido',
  CANCELADO: '',
};

/** Explicação mostrada antes de confirmar os passos que têm efeito além do status. */
function explicacaoDoPasso(para: StatusPedido, pedido: Pedido): string | null {
  if (para === 'EM_PRODUCAO') return 'O estoque dos ingredientes será baixado agora, pela ficha técnica de cada produto. Isso não pode ser desfeito: se o pedido for cancelado depois, o que foi usado vira perda.';
  if (para === 'ENTREGUE' && pedido.status === 'PRONTO') return 'Use quando o cliente retirar na confeitaria (sem passar por "saiu para entrega").';
  if (para === 'FINALIZADO') {
    const falta = Number(pedido.total) - Number(pedido.valorPago);
    return `O custo, o lucro e a margem ficam congelados e o pedido não pode mais ser alterado.${falta > 0 ? ` Atenção: ainda faltam ${moeda(falta)} para receber.` : ''}`;
  }
  return null;
}

/** Link do WhatsApp do cliente (wa.me). */
function linkCliente(c: { whatsapp: string | null; telefone: string | null }) {
  const numero = c.whatsapp || c.telefone;
  return numero ? `https://wa.me/55${numero}` : null;
}

// ---------------------------------------------------------------------------
// Ações (com erro e atualização das listas)
// ---------------------------------------------------------------------------

function useAcaoPedido() {
  const cliente = useQueryClient();
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function executar<T>(acao: () => Promise<T>): Promise<T | undefined> {
    setErro('');
    setOcupado(true);
    try {
      const r = await acao();
      await cliente.invalidateQueries({ predicate: (q) => ['/pedidos', '/estoque', '/fichas-tecnicas'].some((p) => String(q.queryKey[0]).startsWith(p)) });
      return r;
    } catch (e) {
      setErro(e instanceof ErroApi ? e.textoCompleto : 'Não foi possível concluir. Tente de novo.');
    } finally {
      setOcupado(false);
    }
  }
  return { erro, ocupado, executar, setErro };
}

/** Bloco de seção do detalhe. */
function Secao({ titulo, children, acao }: { titulo: string; children: ReactNode; acao?: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-titulo text-xl font-bold">{titulo}</h3>
        {acao}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Próximo passo
// ---------------------------------------------------------------------------

function ProximoPasso({ pedido }: { pedido: Pedido }) {
  const { erro, ocupado, executar } = useAcaoPedido();
  const [confirmando, setConfirmando] = useState<StatusPedido | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);

  async function levar(para: StatusPedido) {
    const r = await executar(() => api<{ avisos: string[] }>(`/pedidos/${pedido.id}/status`, { metodo: 'POST', corpo: { para } }));
    if (r) {
      setAvisos(r.avisos);
      setConfirmando(null);
    }
  }

  if (pedido.proximosStatus.length === 0 && avisos.length === 0) return null;
  return (
    <div className="space-y-3 rounded-xl border border-linha bg-superficie p-4">
      {erro && <Aviso>{erro}</Aviso>}
      {avisos.length > 0 && (
        <div className="space-y-1 rounded-lg bg-rose-claro p-3 text-sm">
          {avisos.map((a, i) => <p key={i} className="flex gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-erro" />{a}</p>)}
        </div>
      )}
      {confirmando ? (
        <div className="space-y-3">
          <p>{explicacaoDoPasso(confirmando, pedido)}</p>
          <div className="flex flex-wrap gap-2">
            <Botao carregando={ocupado} onClick={() => void levar(confirmando)}>Confirmar: {ACAO_PARA[confirmando].toLowerCase()}</Botao>
            <Botao variante="secundario" onClick={() => setConfirmando(null)}>Voltar</Botao>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {pedido.proximosStatus.map((s, i) => {
            const rotulo = s === 'ENTREGUE' && pedido.status === 'PRONTO' ? 'Cliente retirou' : ACAO_PARA[s];
            return (
              <Botao key={s} variante={i === 0 ? 'principal' : 'secundario'} carregando={ocupado && !confirmando}
                onClick={() => (explicacaoDoPasso(s, pedido) ? setConfirmando(s) : void levar(s))}>
                {rotulo}
              </Botao>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pagamentos, transporte e custos (administrador)
// ---------------------------------------------------------------------------

function Pagamentos({ pedido, admin }: { pedido: Pedido; admin: boolean }) {
  const falta = Math.max(0, Number(pedido.total) - Number(pedido.valorPago));
  const { erro, ocupado, executar } = useAcaoPedido();
  const [forma, setForma] = useState<FormaPagamento>(pedido.orcamento.forma_pagamento ?? 'PIX');
  const [valor, setValor] = useState('');
  const [taxa, setTaxa] = useState('');
  const [dia, setDia] = useState(hojeParaCampo());
  const [aberto, setAberto] = useState(false);

  async function aoEnviar(e: FormEvent) {
    e.preventDefault();
    const r = await executar(() =>
      api(`/pedidos/${pedido.id}/pagamentos`, {
        metodo: 'POST',
        corpo: { forma, valor: lerNumero(valor), taxa: lerNumero(taxa) ?? 0, data: new Date(`${dia}T12:00:00`).toISOString() },
      }),
    );
    if (r) {
      setAberto(false);
      setValor('');
      setTaxa('');
    }
  }

  return (
    <Secao titulo="Pagamento" acao={<SeloPagamento status={pedido.status_pagamento} />}>
      <dl className="numeros grid grid-cols-3 gap-3 text-center">
        <div className="rounded-lg bg-superficie p-3"><dt className="text-xs text-tinta-suave">Total</dt><dd className="font-bold">{moeda(pedido.total)}</dd></div>
        <div className="rounded-lg bg-superficie p-3"><dt className="text-xs text-tinta-suave">Recebido</dt><dd className="font-bold text-pistache">{moeda(pedido.valorPago)}</dd></div>
        <div className="rounded-lg bg-superficie p-3"><dt className="text-xs text-tinta-suave">Falta</dt><dd className={`font-bold ${falta > 0 ? 'text-erro' : ''}`}>{moeda(falta)}</dd></div>
      </dl>
      {erro && <Aviso>{erro}</Aviso>}
      {pedido.pagamentos.length > 0 && (
        <ul className="divide-y divide-linha rounded-xl border border-linha bg-superficie">
          {pedido.pagamentos.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <span className={p.status === 'ESTORNADO' ? 'text-tinta-suave line-through' : ''}>
                {NOME_PAGAMENTO[p.forma]} · {dataDoDia(p.data_pagamento)}
                {admin && p.taxa && Number(p.taxa) > 0 && <span className="block text-sm text-tinta-suave">Taxa {moeda(p.taxa)}</span>}
              </span>
              <span className="flex items-center gap-2">
                <span className="numeros font-bold">{moeda(p.valor)}</span>
                {p.status === 'ESTORNADO' && <span className="text-sm text-erro">estornado</span>}
                {admin && p.status === 'PAGO' && (
                  <Botao variante="discreto" className="px-2 py-1 text-sm" disabled={ocupado}
                    onClick={() => window.confirm(`Estornar o pagamento de ${moeda(p.valor)}? Ele deixa de contar como recebido.`) && void executar(() => api(`/pedidos/${pedido.id}/pagamentos/${p.id}/estornar`, { metodo: 'POST' }))}>
                    Estornar
                  </Botao>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {admin && pedido.status !== 'CANCELADO' && falta > 0 && (
        aberto ? (
          <form onSubmit={aoEnviar} className="space-y-3 rounded-xl border border-linha bg-superficie p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <CampoSelecao rotulo="Forma" value={forma} onChange={(e) => setForma(e.target.value as FormaPagamento)}>
                {Object.entries(NOME_PAGAMENTO).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
              </CampoSelecao>
              <CampoTexto rotulo="Valor (R$)" inputMode="decimal" obrigatorio placeholder={moeda(falta)} value={valor} onChange={(e) => setValor(e.target.value)} />
              <CampoTexto rotulo="Taxa da maquininha/app (R$)" ajuda="Entra no custo do pedido." inputMode="decimal" placeholder="0,00" value={taxa} onChange={(e) => setTaxa(e.target.value)} />
              <CampoTexto rotulo="Data" type="date" max={hojeParaCampo()} value={dia} onChange={(e) => setDia(e.target.value)} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Botao type="submit" carregando={ocupado}>Registrar pagamento</Botao>
              <Botao type="button" variante="discreto" onClick={() => setValor(String(falta.toFixed(2)).replace('.', ','))}>Valor que falta</Botao>
              <Botao type="button" variante="discreto" onClick={() => setAberto(false)}>Cancelar</Botao>
            </div>
          </form>
        ) : (
          <Botao variante="secundario" onClick={() => setAberto(true)}>Registrar pagamento</Botao>
        )
      )}
    </Secao>
  );
}

function CustosEResultado({ pedido }: { pedido: Pedido }) {
  const { erro, ocupado, executar } = useAcaoPedido();
  const emAberto = pedido.status !== 'FINALIZADO' && pedido.status !== 'CANCELADO';
  const [form, setForm] = useState<'transporte' | 'custo' | null>(null);
  const [tipoTransporte, setTipoTransporte] = useState<TipoTransporte>('UBER');
  const [tipoCusto, setTipoCusto] = useState<TipoCustoPedido>('EMBALAGEM');
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const r = pedido.resultado;

  async function aoEnviar(e: FormEvent) {
    e.preventDefault();
    const feito = await executar(() =>
      form === 'transporte'
        ? api(`/pedidos/${pedido.id}/transportes`, { metodo: 'POST', corpo: { tipo: tipoTransporte, valor: lerNumero(valor), observacoes: descricao } })
        : api(`/pedidos/${pedido.id}/custos`, { metodo: 'POST', corpo: { tipo: tipoCusto, descricao, valor: lerNumero(valor) } }),
    );
    if (feito) {
      setForm(null);
      setDescricao('');
      setValor('');
    }
  }

  const linhas = [
    ...(pedido.custos ?? []).map((c) => ({ id: c.id, rotulo: c.descricao, tipo: NOME_CUSTO_PEDIDO[c.tipo], valor: c.valor, remover: c.origem_tipo === 'PRODUCAO' ? null : `/pedidos/${pedido.id}/custos/${c.id}` })),
    ...(pedido.transportes ?? []).map((t) => ({ id: t.id, rotulo: t.observacoes || NOME_TRANSPORTE[t.tipo], tipo: `Transporte · ${NOME_TRANSPORTE[t.tipo]}`, valor: t.valor, remover: `/pedidos/${pedido.id}/transportes/${t.id}` })),
    ...pedido.pagamentos.filter((p) => p.status === 'PAGO' && Number(p.taxa ?? 0) > 0).map((p) => ({ id: p.id, rotulo: `Taxa · ${NOME_PAGAMENTO[p.forma]}`, tipo: 'Taxa de pagamento', valor: p.taxa!, remover: null })),
  ];

  return (
    <Secao titulo={r?.congelado ? 'Resultado (congelado)' : 'Custos e lucro'}>
      {!pedido.data_inicio_producao && pedido.status !== 'CANCELADO' && (
        <p className="text-sm text-tinta-suave">O custo dos ingredientes entra quando a produção começar.</p>
      )}
      {erro && <Aviso>{erro}</Aviso>}
      {linhas.length > 0 && (
        <ul className="divide-y divide-linha rounded-xl border border-linha bg-superficie">
          {linhas.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <span>{l.rotulo}<span className="block text-xs text-tinta-suave">{l.tipo}</span></span>
              <span className="flex items-center gap-1">
                <span className="numeros">{moeda(l.valor)}</span>
                {emAberto && l.remover && (
                  <Botao variante="discreto" className="px-2 py-1" aria-label="Remover" disabled={ocupado} onClick={() => void executar(() => api(l.remover!, { metodo: 'DELETE' }))}>
                    <Trash2 className="size-4" />
                  </Botao>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {r && (
        <dl className="numeros space-y-1 rounded-xl bg-superficie p-4">
          <div className="flex justify-between"><dt>Venda</dt><dd>{moeda(pedido.total)}</dd></div>
          <div className="flex justify-between"><dt>Custos</dt><dd>− {moeda(r.custo ?? 0)}</dd></div>
          <div className="flex items-center justify-between border-t border-linha pt-2 font-titulo text-2xl font-bold">
            <dt>Lucro</dt>
            <dd className={Number(r.lucro) < 0 ? 'text-erro' : ''}>{moeda(r.lucro ?? 0)}{r.margem !== null && <span className="ml-2 text-base">({r.margem.toLocaleString('pt-BR')}%)</span>}</dd>
          </div>
          {r.congelado && <p className="pt-1 text-sm text-tinta-suave">Congelado na finalização: mudanças de preço dos ingredientes não alteram este resultado.</p>}
        </dl>
      )}
      {emAberto && (
        form ? (
          <form onSubmit={aoEnviar} className="space-y-3 rounded-xl border border-linha bg-superficie p-4">
            <div className="grid gap-3 sm:grid-cols-[10rem_1fr_7rem]">
              {form === 'transporte' ? (
                <CampoSelecao rotulo="Transporte" value={tipoTransporte} onChange={(e) => setTipoTransporte(e.target.value as TipoTransporte)}>
                  {Object.entries(NOME_TRANSPORTE).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                </CampoSelecao>
              ) : (
                <CampoSelecao rotulo="Tipo" value={tipoCusto} onChange={(e) => setTipoCusto(e.target.value as TipoCustoPedido)}>
                  {(['EMBALAGEM', 'MATERIAL', 'TAXA_PAGAMENTO', 'OUTROS'] as const).map((v) => <option key={v} value={v}>{NOME_CUSTO_PEDIDO[v]}</option>)}
                </CampoSelecao>
              )}
              <CampoTexto rotulo={form === 'transporte' ? 'Observação' : 'Descrição'} obrigatorio={form === 'custo'} maxLength={300} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
              <CampoTexto rotulo="Valor (R$)" inputMode="decimal" obrigatorio value={valor} onChange={(e) => setValor(e.target.value)} />
            </div>
            <div className="flex gap-2">
              <Botao type="submit" carregando={ocupado}>Lançar</Botao>
              <Botao type="button" variante="discreto" onClick={() => setForm(null)}>Cancelar</Botao>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Botao variante="secundario" onClick={() => setForm('transporte')}>+ Transporte</Botao>
            <Botao variante="secundario" onClick={() => setForm('custo')}>+ Outro custo</Botao>
          </div>
        )
      )}
    </Secao>
  );
}

// ---------------------------------------------------------------------------
// Entrega (editar) e cancelamento (administrador)
// ---------------------------------------------------------------------------

function EditarEntrega({ pedido, aoConcluir }: { pedido: Pedido; aoConcluir: () => void }) {
  const { erro, ocupado, executar } = useAcaoPedido();
  const [dia, setDia] = useState(pedido.entrega_data?.slice(0, 10) ?? '');
  const [hora, setHora] = useState(pedido.entrega_horario ?? '');
  const [endereco, setEndereco] = useState(pedido.entrega_endereco ?? '');
  const [obsEntrega, setObsEntrega] = useState(pedido.entrega_observacoes ?? '');
  const [obs, setObs] = useState(pedido.observacoes ?? '');
  async function aoEnviar(e: FormEvent) {
    e.preventDefault();
    const r = await executar(() =>
      api(`/pedidos/${pedido.id}/entrega`, { metodo: 'PATCH', corpo: { entregaData: dia || null, entregaHorario: hora || null, entregaEndereco: endereco, entregaObservacoes: obsEntrega, observacoes: obs } }),
    );
    if (r) aoConcluir();
  }
  return (
    <form onSubmit={aoEnviar} className="space-y-3 rounded-xl border border-linha bg-superficie p-4">
      {erro && <Aviso>{erro}</Aviso>}
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoTexto rotulo="Data" type="date" value={dia} onChange={(e) => setDia(e.target.value)} />
        <CampoTexto rotulo="Horário" type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
      </div>
      <CampoTexto rotulo="Endereço" maxLength={300} placeholder="Em branco: cliente retira" value={endereco} onChange={(e) => setEndereco(e.target.value)} />
      <CampoTexto rotulo="Observações da entrega" maxLength={1000} value={obsEntrega} onChange={(e) => setObsEntrega(e.target.value)} />
      <CampoAreaTexto rotulo="Observações do pedido" maxLength={2000} value={obs} onChange={(e) => setObs(e.target.value)} />
      <div className="flex gap-2">
        <Botao type="submit" carregando={ocupado}>Salvar</Botao>
        <Botao type="button" variante="discreto" onClick={aoConcluir}>Cancelar</Botao>
      </div>
    </form>
  );
}

function CancelarPedido({ pedido, aoConcluir }: { pedido: Pedido; aoConcluir: (texto: string) => void }) {
  const { erro, ocupado, executar } = useAcaoPedido();
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState('');
  async function aoEnviar(e: FormEvent) {
    e.preventDefault();
    const r = await executar(() => api<{ perdasRegistradas: number }>(`/pedidos/${pedido.id}/cancelar`, { metodo: 'POST', corpo: { motivo } }));
    if (r) aoConcluir(`Pedido ${pedido.numero} cancelado.${r.perdasRegistradas > 0 ? ` ${r.perdasRegistradas} ingrediente(s) já usados foram registrados como perda.` : ''}`);
  }
  if (!aberto) return <Botao variante="perigo" onClick={() => setAberto(true)}>Cancelar pedido</Botao>;
  return (
    <form onSubmit={aoEnviar} className="space-y-3 rounded-xl border border-erro/40 bg-erro-clara p-4">
      {erro && <Aviso>{erro}</Aviso>}
      <CampoTexto rotulo="Motivo do cancelamento" obrigatorio maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <p className="text-sm">
        {pedido.data_inicio_producao
          ? 'A produção já começou: os ingredientes usados não voltam ao estoque e serão registrados como perda, com o custo.'
          : 'A produção ainda não começou: nada sai do estoque.'}
        {Number(pedido.valorPago) > 0 && ` Há ${moeda(pedido.valorPago)} recebidos: estorne em Pagamento se for devolver.`}
      </p>
      <div className="flex gap-2">
        <Botao type="submit" variante="perigo" carregando={ocupado}>Confirmar cancelamento</Botao>
        <Botao type="button" variante="secundario" onClick={() => setAberto(false)}>Voltar</Botao>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Detalhe
// ---------------------------------------------------------------------------

function DetalhePedido({ id, aoAvisar }: { id: string; aoAvisar: (texto: string) => void }) {
  const { pode } = useSessao();
  const admin = pode('ADMINISTRADOR');
  const consulta = useQuery({ queryKey: ['/pedidos', 'detalhe', id], queryFn: () => api<Pedido>(`/pedidos/${id}`) });
  const [editando, setEditando] = useState(false);
  const p = consulta.data;
  if (consulta.isLoading || !p) return <Carregando />;
  const emAberto = p.status !== 'FINALIZADO' && p.status !== 'CANCELADO';
  const whats = linkCliente(p.cliente);

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center gap-3">
        <SeloStatusPedido status={p.status} />
        <span className="text-sm text-tinta-suave">Do orçamento {p.orcamento.numero}</span>
      </div>
      {p.status === 'CANCELADO' && <Aviso>Cancelado em {dataHora(p.data_cancelamento!)}. Motivo: {p.motivo_cancelamento}</Aviso>}

      <ProximoPasso pedido={p} />

      <Secao titulo="Entrega" acao={admin && emAberto && !editando && <Botao variante="discreto" className="px-2 py-1" onClick={() => setEditando(true)}>Alterar</Botao>}>
        {editando ? (
          <EditarEntrega pedido={p} aoConcluir={() => setEditando(false)} />
        ) : (
          <div className="space-y-1">
            <p className="flex items-center gap-2 font-bold"><CalendarDays className="size-4 text-rose" />
              {p.entrega_data ? `${dataDoDia(p.entrega_data)}${p.entrega_horario ? ` às ${p.entrega_horario}` : ''}` : 'Data a combinar'}
            </p>
            <p className="flex items-start gap-2"><MapPin className="mt-1 size-4 shrink-0 text-rose" />{p.entrega_endereco || 'Cliente retira na confeitaria'}</p>
            {p.entrega_observacoes && <p className="text-sm text-tinta-suave">{p.entrega_observacoes}</p>}
            {p.entrega_endereco && (
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.entrega_endereco)}`} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-botao underline">
                Abrir no mapa
              </a>
            )}
          </div>
        )}
      </Secao>

      <Secao titulo="Cliente">
        <p className="font-bold">{p.cliente.nome}</p>
        {(p.cliente.whatsapp || p.cliente.telefone) && <p className="numeros">{telefone(p.cliente.whatsapp || p.cliente.telefone)}</p>}
        {whats && (
          <a href={whats} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-bold text-pistache underline">
            <MessageCircle className="size-4" /> Conversar no WhatsApp
          </a>
        )}
      </Secao>

      <Secao titulo="Produtos">
        <ul className="divide-y divide-linha rounded-xl border border-linha bg-superficie">
          {p.itens.map((i) => (
            <li key={i.id} className="flex items-start gap-3 px-4 py-3">
              <FotoProduto produto={i.variacao.produto} tamanho="size-14" />
              <span className="flex-1">
                <span className="font-bold">{quantidade(i.quantidade)} × {i.variacao.produto.nome}</span> <span className="text-tinta-suave">· {i.variacao.nome}</span>
                {i.personalizacoes.map((x) => <span key={x.id} className="block text-sm">{NOME_PERSONALIZACAO[x.tipo]}: {x.descricao}</span>)}
                {admin && i.custo_unitario_congelado && (
                  <span className="numeros block text-sm text-tinta-suave">Custo de produção: {moeda(i.custo_unitario_congelado)} por {i.variacao.produto.unidade_venda}</span>
                )}
              </span>
              <span className="numeros font-bold">{moeda(i.total_item)}</span>
            </li>
          ))}
        </ul>
        {p.observacoes && <p className="text-sm text-tinta-suave">{p.observacoes}</p>}
        <dl className="numeros ml-auto max-w-xs space-y-1">
          <div className="flex justify-between"><dt>Produtos</dt><dd>{moeda(p.subtotal)}</dd></div>
          {Number(p.subtotal) + Number(p.entrega_valor) - Number(p.total) > 0 && (
            <div className="flex justify-between text-pistache"><dt>Desconto</dt><dd>− {moeda(Number(p.subtotal) + Number(p.entrega_valor) - Number(p.total))}</dd></div>
          )}
          {Number(p.entrega_valor) > 0 && <div className="flex justify-between"><dt>Entrega</dt><dd>{moeda(p.entrega_valor)}</dd></div>}
          <div className="flex justify-between border-t border-linha pt-1 font-bold"><dt>Total</dt><dd>{moeda(p.total)}</dd></div>
        </dl>
      </Secao>

      <Pagamentos pedido={p} admin={admin} />
      {admin && <CustosEResultado pedido={p} />}

      <Secao titulo="Histórico">
        <ol className="space-y-2 border-l-2 border-linha pl-4">
          {p.historico.map((h) => (
            <li key={h.id} className="text-sm">
              <span className="font-bold">{NOME_STATUS_PEDIDO[h.status_para]}</span> · {dataHora(h.data)} · {h.usuario.nome}
              {h.observacao && <span className="block text-tinta-suave">{h.observacao}</span>}
            </li>
          ))}
        </ol>
      </Secao>

      {admin && emAberto && (
        <div className="border-t border-linha pt-5">
          <CancelarPedido pedido={p} aoConcluir={aoAvisar} />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tela (agenda)
// ---------------------------------------------------------------------------

const ABAS = [
  { valor: 'ABERTOS', rotulo: 'Em aberto' },
  { valor: 'AGUARDANDO_PRODUCAO', rotulo: 'Aguardando' },
  { valor: 'EM_PRODUCAO', rotulo: 'Em produção' },
  { valor: 'PRONTO', rotulo: 'Prontos' },
  { valor: 'SAIU_PARA_ENTREGA', rotulo: 'Saíram' },
  { valor: 'ENTREGUE', rotulo: 'Entregues' },
  { valor: 'FINALIZADO', rotulo: 'Finalizados' },
  { valor: 'CANCELADO', rotulo: 'Cancelados' },
  { valor: 'TODOS', rotulo: 'Todos' },
] as const;

/** Soma dias a uma data 'AAAA-MM-DD'. */
function somarDias(dia: string, dias: number) {
  const [a, m, d] = dia.split('-').map(Number);
  const r = new Date(a, m - 1, d + dias);
  return `${r.getFullYear()}-${String(r.getMonth() + 1).padStart(2, '0')}-${String(r.getDate()).padStart(2, '0')}`;
}

/**
 * Pedidos (Seção 24): agenda agrupada por dia de entrega, na ordem de
 * data e horário. Abrir com ?pedido=<id> abre o detalhe.
 */
export function Pedidos() {
  const { pode } = useSessao();
  const admin = pode('ADMINISTRADOR');
  const hoje = hojeParaCampo();
  const [situacao, setSituacao] = useState<(typeof ABAS)[number]['valor']>('ABERTOS');
  const [periodo, setPeriodo] = useState<'todos' | 'hoje' | 'amanha' | 'semana'>('todos');
  const intervalo =
    periodo === 'hoje' ? { de: hoje, ate: hoje } : periodo === 'amanha' ? { de: somarDias(hoje, 1), ate: somarDias(hoje, 1) } : periodo === 'semana' ? { de: hoje, ate: somarDias(hoje, 6) } : {};
  const lista = useListagem<PedidoResumo>('/pedidos', { situacao, ...intervalo });
  const [parametros, setParametros] = useSearchParams();
  const [mensagem, setMensagem] = useState('');
  const aberto = parametros.get('pedido');
  const dados = lista.consulta.data;
  const detalheAberto = useQuery({ queryKey: ['/pedidos', 'detalhe', aberto], queryFn: () => api<Pedido>(`/pedidos/${aberto}`), enabled: !!aberto });

  const grupos = useMemo(() => {
    const mapa = new Map<string, PedidoResumo[]>();
    for (const p of dados?.itens ?? []) {
      const chave = p.entrega_data?.slice(0, 10) ?? 'sem-data';
      mapa.set(chave, [...(mapa.get(chave) ?? []), p]);
    }
    return [...mapa.entries()];
  }, [dados]);

  const abrir = (id: string | null) => setParametros(id ? { pedido: id } : {}, { replace: true });

  return (
    <div>
      <CabecalhoPagina titulo="Pedidos" descricao="Os orçamentos aprovados, na ordem de entrega. Acompanhe a produção, a entrega e o pagamento de cada um." />
      {mensagem && <div className="mb-4"><Aviso tipo="sucesso">{mensagem}</Aviso></div>}

      <div className="mb-3 flex gap-1 overflow-x-auto border-b border-linha" role="tablist" aria-label="Situação">
        {ABAS.map((aba) => (
          <button key={aba.valor} role="tab" aria-selected={situacao === aba.valor} onClick={() => setSituacao(aba.valor)}
            className={`-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-bold ${situacao === aba.valor ? 'border-botao text-botao' : 'border-transparent text-tinta-suave hover:text-tinta'}`}>
            {aba.rotulo}
          </button>
        ))}
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {([['todos', 'Todas as datas'], ['hoje', 'Hoje'], ['amanha', 'Amanhã'], ['semana', 'Próximos 7 dias']] as const).map(([v, r]) => (
          <button key={v} onClick={() => setPeriodo(v)} aria-pressed={periodo === v}
            className={`rounded-full border px-3 py-1 text-sm font-bold ${periodo === v ? 'border-botao bg-botao text-white' : 'border-linha bg-superficie text-tinta-suave hover:text-tinta'}`}>
            {r}
          </button>
        ))}
        <input type="search" value={lista.busca} onChange={(e) => lista.setBusca(e.target.value)} placeholder="Buscar por número ou cliente" aria-label="Buscar por número ou cliente"
          className="ml-auto w-full rounded-lg border border-linha bg-superficie px-3 py-2 focus:border-botao focus:outline-none sm:w-72" />
      </div>

      {lista.consulta.isLoading && <Carregando />}
      {dados && dados.total === 0 && (
        <EstadoVazio titulo="Nenhum pedido aqui" texto={lista.busca ? 'Confira a busca.' : 'Os pedidos aparecem quando um orçamento é aprovado.'} />
      )}
      <div className="space-y-6">
        {grupos.map(([dia, pedidos]) => (
          <section key={dia}>
            <h2 className={`mb-2 font-titulo text-xl font-bold ${dia < hoje && situacao === 'ABERTOS' ? 'text-erro' : ''}`}>
              {dia === 'sem-data' ? 'Sem data de entrega' : tituloDoDia(dia, hoje)}
              {dia !== 'sem-data' && dia < hoje && situacao === 'ABERTOS' && <span className="ml-2 text-sm">· atrasado</span>}
            </h2>
            <ul className="divide-y divide-linha overflow-hidden rounded-xl border border-linha bg-superficie">
              {pedidos.map((p) => (
                <li key={p.id}>
                  <button onClick={() => { setMensagem(''); abrir(p.id); }} className="flex w-full flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-fundo">
                    <span className="numeros w-14 shrink-0 font-titulo text-xl font-bold">{p.entrega_horario ?? '—'}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{p.cliente.nome} <span className="numeros text-sm font-normal text-tinta-suave">· {p.numero}</span></span>
                      <span className="block truncate text-sm text-tinta-suave">
                        {p.itens.map((i) => `${quantidade(i.quantidade)}× ${i.variacao.produto.nome} (${i.variacao.nome})`).join(', ')}
                      </span>
                      <span className="block truncate text-sm text-tinta-suave">{p.entrega_endereco || 'Retirada na confeitaria'}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <SeloStatusPedido status={p.status} />
                      <span className="flex items-center gap-2">
                        {admin && <span className="numeros text-sm">{moeda(p.total)}</span>}
                        <SeloPagamento status={p.status_pagamento} />
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {dados && dados.total > dados.limite && <Paginacao pagina={dados.pagina} limite={dados.limite} total={dados.total} aoMudar={lista.setPagina} />}

      <Painel aberto={!!aberto} largo titulo={detalheAberto.data ? `Pedido ${detalheAberto.data.numero} · ${detalheAberto.data.cliente.nome}` : 'Pedido'} aoFechar={() => abrir(null)}>
        {aberto && <DetalhePedido key={aberto} id={aberto} aoAvisar={(t) => { setMensagem(t); abrir(null); }} />}
      </Painel>
    </div>
  );
}
