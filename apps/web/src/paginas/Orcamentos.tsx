import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Eye, FileText, MessageCircle, Plus, Trash2 } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ErroApi } from '../api/cliente-http';
import type {
  Cliente,
  FormaPagamento,
  Orcamento,
  OrcamentoResumo,
  Paginado,
  Produto,
  SituacaoOrcamento,
  TipoDesconto,
  TipoPersonalizacao,
} from '../api/tipos';
import { FormularioBase } from '../componentes/FormularioBase';
import { FotoProduto } from '../componentes/FotoProduto';
import {
  Aviso,
  Botao,
  CabecalhoPagina,
  CampoAreaTexto,
  CampoSelecao,
  CampoTexto,
  Carregando,
  EstadoVazio,
  Paginacao,
  Painel,
  Tabela,
} from '../componentes/ui';
import { useGravacao, useListagem } from '../hooks/listagem';
import { baixarArquivo, gerarPdfOrcamento, linkWhatsApp, mensagemWhatsApp, podeCompartilharArquivo } from '../pdf/pdf-orcamento';
import {
  dataDoDia,
  dataHora,
  hojeParaCampo,
  lerNumero,
  moeda,
  NOME_PAGAMENTO,
  NOME_PERSONALIZACAO,
  paraCampo,
  quantidade,
} from '../utils/formatos';

// ---------------------------------------------------------------------------
// Situação
// ---------------------------------------------------------------------------

const NOME_SITUACAO: Record<SituacaoOrcamento, string> = {
  AGUARDANDO_APROVACAO: 'Aguardando aprovação',
  VENCIDO: 'Vencido',
  APROVADO: 'Aprovado',
  CANCELADO: 'Cancelado',
};

const COR_SITUACAO: Record<SituacaoOrcamento, string> = {
  AGUARDANDO_APROVACAO: 'bg-rose-claro text-botao-escuro',
  VENCIDO: 'bg-fundo text-tinta-suave border border-linha',
  APROVADO: 'bg-pistache-clara text-pistache',
  CANCELADO: 'bg-erro-clara text-erro',
};

/** Selo colorido com a situação do orçamento. */
function SeloSituacao({ situacao }: { situacao: SituacaoOrcamento }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-bold ${COR_SITUACAO[situacao]}`}>{NOME_SITUACAO[situacao]}</span>;
}

const ABAS = [
  { valor: 'ATIVOS', rotulo: 'Aguardando' },
  { valor: 'VENCIDOS', rotulo: 'Vencidos' },
  { valor: 'APROVADOS', rotulo: 'Aprovados' },
  { valor: 'CANCELADOS', rotulo: 'Cancelados' },
  { valor: 'TODOS', rotulo: 'Todos' },
] as const;

// ---------------------------------------------------------------------------
// Apoio: produtos, clientes e validade
// ---------------------------------------------------------------------------

/** Produtos ativos com as variações ativas, para escolher no orçamento. */
function useProdutosAtivos() {
  return useQuery({
    queryKey: ['/produtos', 'orcamento'],
    queryFn: () => api<Paginado<Produto>>('/produtos?limite=100').then((r) => r.itens),
    select: (produtos) =>
      produtos
        .map((p) => ({ ...p, variacoes: p.variacoes.filter((v) => v.status === 'ATIVO') }))
        .filter((p) => p.status === 'ATIVO' && p.variacoes.length > 0),
  });
}

/** Mapa id da variação → { nome para mostrar, preço de hoje }. */
function usePrecosAtuais() {
  const produtos = useProdutosAtivos();
  const mapa = useMemo(() => {
    const m = new Map<string, { nome: string; preco: number }>();
    produtos.data?.forEach((p) => p.variacoes.forEach((v) => m.set(v.id, { nome: `${p.nome} · ${v.nome}`, preco: Number(v.preco_venda) })));
    return m;
  }, [produtos.data]);
  return { produtos, mapa };
}

/** Validade padrão: daqui a 7 dias, às 23:59. */
function validadePadrao() {
  const d = new Date(Date.now() + 7 * 24 * 3600 * 1000);
  const dia = new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  return { dia, hora: '23:59' };
}

/** Separa a data/hora da API em campos de data e hora locais. */
function paraCamposDataHora(iso: string) {
  const d = new Date(iso);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString();
  return { dia: local.slice(0, 10), hora: local.slice(11, 16) };
}

/** Junta data e hora locais (fuso do navegador) em ISO para a API. */
function dataHoraParaApi(dia: string, hora: string) {
  return new Date(`${dia}T${hora || '23:59'}:00`).toISOString();
}

// ---------------------------------------------------------------------------
// Formulário (criar / alterar)
// ---------------------------------------------------------------------------

type PersonalizacaoEdicao = { chave: number; tipo: TipoPersonalizacao; descricao: string; valor: string };
type ItemEdicao = { chave: number; idVariacao: string; quantidade: string; personalizacoes: PersonalizacaoEdicao[] };

let proximaChave = 1;
const novaChave = () => proximaChave++;
const itemVazio = (): ItemEdicao => ({ chave: novaChave(), idVariacao: '', quantidade: '1', personalizacoes: [] });

/**
 * Formulário do orçamento (Seção 13).
 *
 * O preço de cada produto vem do cadastro (não é digitado). A soma ao lado
 * usa as mesmas regras da API: item = preço × quantidade + personalizações;
 * total = produtos − desconto + entrega.
 */
function FormularioOrcamento({ orcamento, aoConcluir }: { orcamento?: Orcamento; aoConcluir: (o: Orcamento) => void }) {
  const { produtos, mapa } = usePrecosAtuais();
  const clientes = useQuery({
    queryKey: ['/clientes', 'opcoes'],
    queryFn: () => api<Paginado<Cliente>>('/clientes?limite=100').then((r) => r.itens),
  });

  const validade = orcamento ? paraCamposDataHora(orcamento.data_validade) : validadePadrao();
  const [idCliente, setIdCliente] = useState(orcamento?.cliente.id ?? '');
  const [itens, setItens] = useState<ItemEdicao[]>(
    orcamento
      ? orcamento.itens.map((i) => ({
          chave: novaChave(),
          idVariacao: i.variacao.id,
          quantidade: paraCampo(i.quantidade),
          personalizacoes: i.personalizacoes.map((p) => ({ chave: novaChave(), tipo: p.tipo, descricao: p.descricao, valor: Number(p.valor_adicional) ? paraCampo(p.valor_adicional) : '' })),
        }))
      : [itemVazio()],
  );
  const [descontoTipo, setDescontoTipo] = useState<TipoDesconto | ''>(orcamento?.desconto_tipo ?? '');
  const [descontoValor, setDescontoValor] = useState(orcamento && Number(orcamento.desconto_valor) ? paraCampo(orcamento.desconto_valor) : '');
  const [entregaData, setEntregaData] = useState(orcamento?.entrega_data?.slice(0, 10) ?? '');
  const [entregaHorario, setEntregaHorario] = useState(orcamento?.entrega_horario ?? '');
  const [entregaEndereco, setEntregaEndereco] = useState(orcamento?.entrega_endereco ?? '');
  const [entregaValor, setEntregaValor] = useState(orcamento && Number(orcamento.entrega_valor) ? paraCampo(orcamento.entrega_valor) : '');
  const [entregaObservacoes, setEntregaObservacoes] = useState(orcamento?.entrega_observacoes ?? '');
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento | ''>(orcamento?.forma_pagamento ?? '');
  const [observacoes, setObservacoes] = useState(orcamento?.observacoes ?? '');
  const [diaValidade, setDiaValidade] = useState(validade.dia);
  const [horaValidade, setHoraValidade] = useState(validade.hora);

  const cliente = clientes.data?.find((c) => c.id === idCliente);

  /** Ao escolher o cliente, sugere o endereço dele para a entrega. */
  function escolherCliente(id: string) {
    setIdCliente(id);
    const escolhido = clientes.data?.find((c) => c.id === id);
    if (!entregaEndereco && escolhido?.endereco) setEntregaEndereco(escolhido.endereco);
  }

  const mudarItem = (chave: number, mudanca: Partial<ItemEdicao>) => setItens((lista) => lista.map((i) => (i.chave === chave ? { ...i, ...mudanca } : i)));
  const mudarPersonalizacao = (item: ItemEdicao, chave: number, mudanca: Partial<PersonalizacaoEdicao>) =>
    mudarItem(item.chave, { personalizacoes: item.personalizacoes.map((p) => (p.chave === chave ? { ...p, ...mudanca } : p)) });

  // Prévia dos valores (a API recalcula e é quem vale).
  const previa = useMemo(() => {
    const totaisItens = itens.map((i) => {
      const preco = mapa.get(i.idVariacao)?.preco ?? 0;
      const extras = i.personalizacoes.reduce((s, p) => s + (lerNumero(p.valor) ?? 0), 0);
      return preco * (lerNumero(i.quantidade) ?? 0) + extras;
    });
    const subtotal = totaisItens.reduce((s, v) => s + v, 0);
    const valorDesc = lerNumero(descontoValor) ?? 0;
    const desconto = descontoTipo === 'PERCENTUAL' ? (subtotal * valorDesc) / 100 : descontoTipo === 'VALOR' ? valorDesc : 0;
    const entrega = lerNumero(entregaValor) ?? 0;
    return { totaisItens, subtotal, desconto, entrega, total: subtotal - desconto + entrega };
  }, [itens, mapa, descontoTipo, descontoValor, entregaValor]);

  const salvar = useGravacao('/orcamentos', (corpo: object) =>
    orcamento ? api<Orcamento>(`/orcamentos/${orcamento.id}`, { metodo: 'PUT', corpo }) : api<Orcamento>('/orcamentos', { metodo: 'POST', corpo }),
  );

  return (
    <FormularioBase
      textoSalvar={orcamento ? 'Salvar alterações' : 'Criar orçamento'}
      aoConcluir={() => undefined}
      aoSalvar={async () => {
        const r = await salvar.mutateAsync({
          idCliente,
          dataValidade: dataHoraParaApi(diaValidade, horaValidade),
          itens: itens
            .filter((i) => i.idVariacao)
            .map((i) => ({
              idVariacao: i.idVariacao,
              quantidade: lerNumero(i.quantidade),
              personalizacoes: i.personalizacoes
                .filter((p) => p.descricao.trim())
                .map((p) => ({ tipo: p.tipo, descricao: p.descricao, valorAdicional: lerNumero(p.valor) ?? 0 })),
            })),
          descontoTipo: descontoTipo || undefined,
          descontoValor: descontoTipo ? (lerNumero(descontoValor) ?? 0) : undefined,
          entregaData: entregaData || undefined,
          entregaHorario: entregaHorario || undefined,
          entregaEndereco,
          entregaValor: lerNumero(entregaValor) ?? 0,
          entregaObservacoes,
          formaPagamento: formaPagamento || undefined,
          observacoes,
        });
        aoConcluir(r);
      }}
    >
      {clientes.data?.length === 0 && (
        <Aviso>Cadastre o cliente antes, em <Link to="/clientes" className="font-bold underline">Clientes</Link>.</Aviso>
      )}
      <CampoSelecao rotulo="Cliente" obrigatorio value={idCliente} onChange={(e) => escolherCliente(e.target.value)}>
        <option value="">Escolha…</option>
        {clientes.data?.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
      </CampoSelecao>
      {cliente && !cliente.whatsapp && !cliente.telefone && (
        <p className="text-sm text-tinta-suave">Este cliente não tem WhatsApp no cadastro: para enviar o PDF, você vai escolher o contato no WhatsApp.</p>
      )}

      <section className="space-y-4">
        <h3 className="font-titulo text-xl font-bold">Produtos</h3>
        {produtos.data?.length === 0 && <Aviso>Nenhum produto ativo. Cadastre em <Link to="/produtos" className="font-bold underline">Produtos</Link>.</Aviso>}
        {itens.map((item, indice) => (
          <div key={item.chave} className="space-y-3 rounded-xl border border-linha bg-superficie p-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
              <CampoSelecao rotulo={`Produto ${indice + 1}`} obrigatorio value={item.idVariacao} onChange={(e) => mudarItem(item.chave, { idVariacao: e.target.value })}>
                <option value="">Escolha…</option>
                {produtos.data?.map((p) => (
                  <optgroup key={p.id} label={p.nome}>
                    {p.variacoes.map((v) => <option key={v.id} value={v.id}>{p.nome} · {v.nome} — {moeda(v.preco_venda)}</option>)}
                  </optgroup>
                ))}
              </CampoSelecao>
              <CampoTexto rotulo="Quantidade" inputMode="decimal" obrigatorio value={item.quantidade} onChange={(e) => mudarItem(item.chave, { quantidade: e.target.value })} />
            </div>

            {item.personalizacoes.map((p) => (
              <div key={p.chave} className="grid items-end gap-2 sm:grid-cols-[9rem_1fr_7rem_auto]">
                <CampoSelecao rotulo="Personalização" value={p.tipo} onChange={(e) => mudarPersonalizacao(item, p.chave, { tipo: e.target.value as TipoPersonalizacao })}>
                  {Object.entries(NOME_PERSONALIZACAO).map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
                </CampoSelecao>
                <CampoTexto rotulo="Descrição" maxLength={300} placeholder="Ex.: Tema Natal, tons de dourado" value={p.descricao} onChange={(e) => mudarPersonalizacao(item, p.chave, { descricao: e.target.value })} />
                <CampoTexto rotulo="+ Valor (R$)" inputMode="decimal" placeholder="0,00" value={p.valor} onChange={(e) => mudarPersonalizacao(item, p.chave, { valor: e.target.value })} />
                <Botao type="button" variante="discreto" aria-label="Remover personalização" onClick={() => mudarItem(item.chave, { personalizacoes: item.personalizacoes.filter((x) => x.chave !== p.chave) })}>
                  <Trash2 className="size-4" />
                </Botao>
              </div>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex gap-1">
                <Botao type="button" variante="discreto" className="px-2 py-1" onClick={() => mudarItem(item.chave, { personalizacoes: [...item.personalizacoes, { chave: novaChave(), tipo: 'TEMA', descricao: '', valor: '' }] })}>
                  + Personalização
                </Botao>
                {itens.length > 1 && (
                  <Botao type="button" variante="discreto" className="px-2 py-1 text-erro" onClick={() => setItens(itens.filter((i) => i.chave !== item.chave))}>
                    Remover produto
                  </Botao>
                )}
              </span>
              <span className="numeros font-bold">{moeda(previa.totaisItens[indice] ?? 0)}</span>
            </div>
          </div>
        ))}
        <Botao type="button" variante="secundario" icone={<Plus className="size-4" />} onClick={() => setItens([...itens, itemVazio()])}>
          Adicionar produto
        </Botao>
      </section>

      <section className="space-y-4">
        <h3 className="font-titulo text-xl font-bold">Entrega</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <CampoTexto rotulo="Data" type="date" min={hojeParaCampo()} value={entregaData} onChange={(e) => setEntregaData(e.target.value)} />
          <CampoTexto rotulo="Horário" type="time" value={entregaHorario} onChange={(e) => setEntregaHorario(e.target.value)} />
          <CampoTexto rotulo="Valor da entrega (R$)" inputMode="decimal" placeholder="0,00" value={entregaValor} onChange={(e) => setEntregaValor(e.target.value)} />
        </div>
        <CampoTexto rotulo="Endereço" maxLength={300} placeholder="Deixe em branco se o cliente for retirar" value={entregaEndereco} onChange={(e) => setEntregaEndereco(e.target.value)} />
        <CampoTexto rotulo="Observações da entrega" maxLength={1000} value={entregaObservacoes} onChange={(e) => setEntregaObservacoes(e.target.value)} />
      </section>

      <section className="space-y-4">
        <h3 className="font-titulo text-xl font-bold">Condições</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoSelecao rotulo="Desconto" value={descontoTipo} onChange={(e) => setDescontoTipo(e.target.value as TipoDesconto | '')}>
            <option value="">Sem desconto</option>
            <option value="PERCENTUAL">Porcentagem (%)</option>
            <option value="VALOR">Valor (R$)</option>
          </CampoSelecao>
          {descontoTipo && (
            <CampoTexto
              rotulo={descontoTipo === 'PERCENTUAL' ? 'Desconto (%)' : 'Desconto (R$)'}
              inputMode="decimal"
              value={descontoValor}
              onChange={(e) => setDescontoValor(e.target.value)}
            />
          )}
          <CampoSelecao rotulo="Forma de pagamento" value={formaPagamento} onChange={(e) => setFormaPagamento(e.target.value as FormaPagamento | '')}>
            <option value="">A combinar</option>
            {Object.entries(NOME_PAGAMENTO).map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
          </CampoSelecao>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoTexto rotulo="Válido até (dia)" type="date" obrigatorio min={hojeParaCampo()} value={diaValidade} onChange={(e) => setDiaValidade(e.target.value)} />
          <CampoTexto rotulo="Válido até (hora)" type="time" obrigatorio value={horaValidade} onChange={(e) => setHoraValidade(e.target.value)} />
        </div>
        <CampoAreaTexto rotulo="Observações para o cliente" ajuda="Aparecem no PDF." maxLength={2000} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
      </section>

      <dl className="numeros space-y-1 rounded-xl bg-superficie p-4">
        <div className="flex justify-between"><dt>Produtos</dt><dd>{moeda(previa.subtotal)}</dd></div>
        {previa.desconto > 0 && <div className="flex justify-between text-pistache"><dt>Desconto</dt><dd>− {moeda(previa.desconto)}</dd></div>}
        {previa.entrega > 0 && <div className="flex justify-between"><dt>Entrega</dt><dd>{moeda(previa.entrega)}</dd></div>}
        <div className="flex justify-between border-t border-linha pt-2 font-titulo text-2xl font-bold"><dt>Total</dt><dd>{moeda(previa.total)}</dd></div>
      </dl>
    </FormularioBase>
  );
}

// ---------------------------------------------------------------------------
// PDF e WhatsApp
// ---------------------------------------------------------------------------

/**
 * Gera o PDF e oferece: enviar no WhatsApp, ver e baixar (Seção 33).
 *
 * No celular, "Enviar no WhatsApp" abre a lista de apps com o PDF anexado.
 * No computador não dá para anexar por link: o PDF é baixado e a conversa
 * do cliente abre no WhatsApp com a mensagem pronta — é só arrastar o arquivo.
 */
function AcoesPdf({ orcamento }: { orcamento: Orcamento }) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState('');
  const [dica, setDica] = useState('');

  // Se o orçamento mudar (edição), o PDF antigo deixa de valer.
  useEffect(() => setArquivo(null), [orcamento]);

  async function gerar() {
    setErro('');
    setGerando(true);
    try {
      setArquivo(await gerarPdfOrcamento(orcamento));
    } catch {
      setErro('Não foi possível gerar o PDF. Tente de novo.');
    } finally {
      setGerando(false);
    }
  }

  async function enviar(pdf: File) {
    setDica('');
    if (podeCompartilharArquivo(pdf)) {
      try {
        await navigator.share({ files: [pdf], title: `Orçamento ${orcamento.numero}`, text: mensagemWhatsApp(orcamento) });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return; // a pessoa desistiu
      }
    }
    baixarArquivo(pdf);
    window.open(linkWhatsApp(orcamento), '_blank', 'noopener');
    setDica(`O PDF ${pdf.name} foi baixado. Na conversa que abriu no WhatsApp, anexe o arquivo (ou arraste para a conversa) e envie.`);
  }

  return (
    <section className="space-y-3 rounded-xl border border-linha bg-superficie p-4">
      <h3 className="font-titulo text-xl font-bold">PDF do orçamento</h3>
      {erro && <Aviso>{erro}</Aviso>}
      {!arquivo ? (
        <Botao icone={<FileText className="size-4" />} carregando={gerando} onClick={gerar}>
          Gerar PDF
        </Botao>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Botao icone={<MessageCircle className="size-4" />} onClick={() => enviar(arquivo)}>Enviar no WhatsApp</Botao>
          <Botao variante="secundario" icone={<Eye className="size-4" />} onClick={() => window.open(URL.createObjectURL(arquivo), '_blank', 'noopener')}>Ver</Botao>
          <Botao variante="secundario" icone={<Download className="size-4" />} onClick={() => baixarArquivo(arquivo)}>Baixar</Botao>
        </div>
      )}
      {dica && <Aviso tipo="sucesso">{dica}</Aviso>}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Aprovar, cancelar e reutilizar
// ---------------------------------------------------------------------------

/** Executa uma ação do orçamento mostrando o erro da API, se houver. */
function useAcao() {
  const cliente = useQueryClient();
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function executar<T>(acao: () => Promise<T>): Promise<T | undefined> {
    setErro('');
    setOcupado(true);
    try {
      const r = await acao();
      await cliente.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('/orcamentos') });
      return r;
    } catch (e) {
      setErro(e instanceof ErroApi ? e.textoCompleto : 'Não foi possível concluir. Tente de novo.');
    } finally {
      setOcupado(false);
    }
  }
  return { erro, ocupado, executar };
}

/** Aprovação em dois toques, para não aprovar sem querer (Seção 15). */
function Aprovar({ orcamento, aoConcluir }: { orcamento: Orcamento; aoConcluir: (texto: string) => void }) {
  const [confirmando, setConfirmando] = useState(false);
  const { erro, ocupado, executar } = useAcao();
  return (
    <div className="space-y-3">
      {erro && <Aviso>{erro}</Aviso>}
      {!confirmando ? (
        <Botao onClick={() => setConfirmando(true)}>Aprovar orçamento</Botao>
      ) : (
        <div className="space-y-3 rounded-xl bg-pistache-clara p-4">
          <p>O cliente aceitou? Ao aprovar, {orcamento.numero} vira um pedido e sai da lista de orçamentos. O estoque só é baixado quando a produção começar.</p>
          <div className="flex gap-2">
            <Botao
              carregando={ocupado}
              onClick={async () => {
                const r = await executar(() => api<{ pedido: { numero: string } }>(`/orcamentos/${orcamento.id}/aprovar`, { metodo: 'POST' }));
                if (r) aoConcluir(`Orçamento ${orcamento.numero} aprovado: virou o pedido ${r.pedido.numero}.`);
              }}
            >
              Sim, aprovar
            </Botao>
            <Botao variante="secundario" onClick={() => setConfirmando(false)}>Voltar</Botao>
          </div>
        </div>
      )}
    </div>
  );
}

/** Cancelamento com motivo obrigatório; fica registrado na auditoria (Seções 16 e 17). */
function Cancelar({ orcamento, aoConcluir }: { orcamento: Orcamento; aoConcluir: (texto: string) => void }) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const { erro, ocupado, executar } = useAcao();

  async function aoEnviar(e: FormEvent) {
    e.preventDefault();
    const r = await executar(() => api(`/orcamentos/${orcamento.id}/cancelar`, { metodo: 'POST', corpo: { motivo } }));
    if (r) aoConcluir(`Orçamento ${orcamento.numero} cancelado.`);
  }

  if (!aberto) return <Botao variante="perigo" onClick={() => setAberto(true)}>Cancelar orçamento</Botao>;
  return (
    <form onSubmit={aoEnviar} className="space-y-3 rounded-xl border border-erro/40 bg-erro-clara p-4">
      {erro && <Aviso>{erro}</Aviso>}
      <CampoTexto rotulo="Motivo do cancelamento" obrigatorio maxLength={500} placeholder="Ex.: cliente desistiu, mudou a data" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <p className="text-sm">O orçamento não é apagado: fica no histórico, com o motivo, a data e quem cancelou.</p>
      <div className="flex gap-2">
        <Botao type="submit" variante="perigo" carregando={ocupado}>Confirmar cancelamento</Botao>
        <Botao type="button" variante="secundario" onClick={() => setAberto(false)}>Voltar</Botao>
      </div>
    </form>
  );
}

/** Reutilização de orçamento vencido: escolhe os itens; preços de hoje (Seção 19). */
function Reutilizar({ orcamento, aoConcluir }: { orcamento: Orcamento; aoConcluir: (novo: Orcamento) => void }) {
  const { mapa } = usePrecosAtuais();
  const [escolhidos, setEscolhidos] = useState<Set<string>>(new Set(orcamento.itens.map((i) => i.id)));
  const padrao = validadePadrao();
  const [dia, setDia] = useState(padrao.dia);
  const [hora, setHora] = useState(padrao.hora);
  const { erro, ocupado, executar } = useAcao();

  const alternar = (id: string) => setEscolhidos((atual) => {
    const novo = new Set(atual);
    if (novo.has(id)) novo.delete(id);
    else novo.add(id);
    return novo;
  });

  async function aoEnviar(e: FormEvent) {
    e.preventDefault();
    const r = await executar(() =>
      api<Orcamento>(`/orcamentos/${orcamento.id}/reutilizar`, { metodo: 'POST', corpo: { idsItens: [...escolhidos], dataValidade: dataHoraParaApi(dia, hora) } }),
    );
    if (r) aoConcluir(r);
  }

  return (
    <form onSubmit={aoEnviar} className="space-y-4 rounded-xl border border-linha bg-superficie p-4">
      <div>
        <h3 className="font-titulo text-xl font-bold">Reutilizar orçamento</h3>
        <p className="text-sm text-tinta-suave">Escolha os itens. O novo orçamento terá novo número e validade, com os preços de hoje.</p>
      </div>
      {erro && <Aviso>{erro}</Aviso>}
      <ul className="space-y-2">
        {orcamento.itens.map((i) => {
          const atual = mapa.get(i.variacao.id);
          const mudou = atual && atual.preco !== Number(i.preco_unitario);
          return (
            <li key={i.id}>
              <label className="flex cursor-pointer items-start gap-3">
                <input type="checkbox" className="mt-1 size-4 accent-botao" checked={escolhidos.has(i.id)} onChange={() => alternar(i.id)} />
                <span>
                  <span className="font-bold">{quantidade(i.quantidade)} × {i.variacao.produto.nome} · {i.variacao.nome}</span>
                  <span className="numeros block text-sm text-tinta-suave">
                    {!atual ? 'Produto inativo: não pode ser reutilizado' : mudou ? `Preço era ${moeda(i.preco_unitario)}, hoje é ${moeda(atual.preco)}` : `Preço ${moeda(i.preco_unitario)} (sem mudança)`}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoTexto rotulo="Válido até (dia)" type="date" obrigatorio min={hojeParaCampo()} value={dia} onChange={(e) => setDia(e.target.value)} />
        <CampoTexto rotulo="Válido até (hora)" type="time" obrigatorio value={hora} onChange={(e) => setHora(e.target.value)} />
      </div>
      <Botao type="submit" carregando={ocupado} disabled={escolhidos.size === 0}>Criar novo orçamento</Botao>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Detalhe
// ---------------------------------------------------------------------------

/** Detalhe do orçamento, com as ações permitidas na situação atual. */
function DetalheOrcamento({ id, aoEditar, aoAbrir, aoAvisar }: { id: string; aoEditar: (o: Orcamento) => void; aoAbrir: (id: string) => void; aoAvisar: (texto: string) => void }) {
  const consulta = useQuery({ queryKey: ['/orcamentos', 'detalhe', id], queryFn: () => api<Orcamento>(`/orcamentos/${id}`) });
  const o = consulta.data;
  if (consulta.isLoading || !o) return <Carregando />;
  const aguardando = o.situacao === 'AGUARDANDO_APROVACAO';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SeloSituacao situacao={o.situacao} />
        <span className="text-sm text-tinta-suave">Criado em {dataHora(o.data_criacao)} por {o.usuario.nome}</span>
      </div>

      {o.situacao === 'VENCIDO' && <Aviso>Venceu em {dataHora(o.data_validade)}. Não pode mais ser aprovado, mas pode ser reutilizado abaixo.</Aviso>}
      {o.pedido && (
        <Aviso tipo="sucesso">
          Aprovado: virou o pedido <Link to={`/pedidos?pedido=${o.pedido.id}`} className="font-bold underline">{o.pedido.numero}</Link>.
        </Aviso>
      )}
      {o.auditoria && (
        <Aviso>
          Cancelado em {dataHora(o.auditoria.data_cancelamento)} por {o.auditoria.usuario.nome}. Motivo: {o.auditoria.motivo_cancelamento}
        </Aviso>
      )}
      {o.orcamento_origem && (
        <p className="text-sm text-tinta-suave">
          Reaproveitado de{' '}
          <button className="font-bold text-botao underline" onClick={() => aoAbrir(o.orcamento_origem!.id)}>{o.orcamento_origem.numero}</button>.
        </p>
      )}
      {o.reutilizacoes.length > 0 && (
        <p className="text-sm text-tinta-suave">
          Reutilizado em{' '}
          {o.reutilizacoes.map((r) => <button key={r.id} className="mr-2 font-bold text-botao underline" onClick={() => aoAbrir(r.id)}>{r.numero}</button>)}
        </p>
      )}

      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-tinta-suave">Cliente</dt>
          <dd className="font-bold">{o.cliente.nome}</dd>
        </div>
        <div>
          <dt className="text-sm text-tinta-suave">Válido até</dt>
          <dd className="numeros font-bold">{dataHora(o.data_validade)}</dd>
        </div>
        {(o.entrega_data || o.entrega_endereco) && (
          <div className="sm:col-span-2">
            <dt className="text-sm text-tinta-suave">Entrega</dt>
            <dd>
              {o.entrega_data ? dataDoDia(o.entrega_data) : 'Data a combinar'}{o.entrega_horario && ` às ${o.entrega_horario}`}
              {o.entrega_endereco && <span className="block">{o.entrega_endereco}</span>}
              {o.entrega_observacoes && <span className="block text-sm text-tinta-suave">{o.entrega_observacoes}</span>}
            </dd>
          </div>
        )}
      </dl>

      <ul className="divide-y divide-linha rounded-xl border border-linha bg-superficie">
        {o.itens.map((i) => (
          <li key={i.id} className="flex items-start justify-between gap-3 px-4 py-3">
            <FotoProduto produto={i.variacao.produto} tamanho="size-14" />
            <span className="flex-1">
              <span className="font-bold">{quantidade(i.quantidade)} × {i.variacao.produto.nome}</span> <span className="text-tinta-suave">· {i.variacao.nome}</span>
              <span className="numeros block text-sm text-tinta-suave">{moeda(i.preco_unitario)} cada</span>
              {i.personalizacoes.map((p) => (
                <span key={p.id} className="block text-sm">
                  {NOME_PERSONALIZACAO[p.tipo]}: {p.descricao}{Number(p.valor_adicional) > 0 && <span className="numeros"> (+ {moeda(p.valor_adicional)})</span>}
                </span>
              ))}
            </span>
            <span className="numeros font-bold">{moeda(i.total_item)}</span>
          </li>
        ))}
      </ul>

      <dl className="numeros ml-auto max-w-xs space-y-1">
        <div className="flex justify-between"><dt>Produtos</dt><dd>{moeda(o.subtotal)}</dd></div>
        {Number(o.desconto_calculado) > 0 && (
          <div className="flex justify-between text-pistache">
            <dt>Desconto{o.desconto_tipo === 'PERCENTUAL' && ` (${Number(o.desconto_valor).toLocaleString('pt-BR')}%)`}</dt>
            <dd>− {moeda(o.desconto_calculado)}</dd>
          </div>
        )}
        {Number(o.entrega_valor) > 0 && <div className="flex justify-between"><dt>Entrega</dt><dd>{moeda(o.entrega_valor)}</dd></div>}
        <div className="flex justify-between border-t border-linha pt-2 font-titulo text-2xl font-bold"><dt>Total</dt><dd>{moeda(o.total)}</dd></div>
      </dl>
      {(o.forma_pagamento || o.observacoes) && (
        <p className="text-sm">
          {o.forma_pagamento && <span className="block">Pagamento: {NOME_PAGAMENTO[o.forma_pagamento]}</span>}
          {o.observacoes && <span className="block text-tinta-suave">{o.observacoes}</span>}
        </p>
      )}

      {o.situacao !== 'CANCELADO' && <AcoesPdf orcamento={o} />}

      {aguardando && (
        <div className="flex flex-wrap items-start gap-3 border-t border-linha pt-5">
          <Aprovar orcamento={o} aoConcluir={aoAvisar} />
          <Botao variante="secundario" onClick={() => aoEditar(o)}>Editar</Botao>
          <Cancelar orcamento={o} aoConcluir={aoAvisar} />
        </div>
      )}
      {o.situacao === 'VENCIDO' && (
        <Reutilizar
          orcamento={o}
          aoConcluir={(novo) => {
            aoAvisar(`Criado o orçamento ${novo.numero} a partir de ${o.numero}, com os preços de hoje.`);
            aoAbrir(novo.id);
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tela
// ---------------------------------------------------------------------------

type EstadoPainel = { modo: 'novo' } | { modo: 'editar'; orcamento: Orcamento } | { modo: 'ver'; id: string; numero?: string };

/** Tela de orçamentos (somente administrador). */
export function Orcamentos() {
  const [situacao, setSituacao] = useState<(typeof ABAS)[number]['valor']>('ATIVOS');
  const lista = useListagem<OrcamentoResumo>('/orcamentos', { situacao });
  const [painel, setPainel] = useState<EstadoPainel | null>(null);
  const [mensagem, setMensagem] = useState('');
  const dados = lista.consulta.data;

  const titulo = !painel ? '' : painel.modo === 'novo' ? 'Novo orçamento' : painel.modo === 'editar' ? `Editar ${painel.orcamento.numero}` : `Orçamento ${painel.numero ?? ''}`;

  return (
    <div>
      <CabecalhoPagina
        titulo="Orçamentos"
        descricao="Monte o orçamento, envie o PDF pelo WhatsApp e aprove quando o cliente aceitar. Orçamento não mexe no estoque."
        acao={<Botao icone={<Plus className="size-4" />} onClick={() => { setMensagem(''); setPainel({ modo: 'novo' }); }}>Novo orçamento</Botao>}
      />
      {mensagem && <div className="mb-4"><Aviso tipo="sucesso">{mensagem}</Aviso></div>}

      <div className="mb-4 flex flex-wrap gap-1 border-b border-linha" role="tablist" aria-label="Situação">
        {ABAS.map((aba) => (
          <button
            key={aba.valor}
            role="tab"
            aria-selected={situacao === aba.valor}
            onClick={() => setSituacao(aba.valor)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-bold ${situacao === aba.valor ? 'border-botao text-botao' : 'border-transparent text-tinta-suave hover:text-tinta'}`}
          >
            {aba.rotulo}
          </button>
        ))}
      </div>
      <div className="mb-4">
        <input
          type="search"
          value={lista.busca}
          onChange={(e) => lista.setBusca(e.target.value)}
          placeholder="Buscar por número ou cliente"
          aria-label="Buscar por número ou cliente"
          className="w-full rounded-lg border border-linha bg-superficie px-3 py-2.5 focus:border-botao focus:outline-none sm:max-w-md"
        />
      </div>

      {lista.consulta.isLoading && <Carregando />}
      {dados && dados.total === 0 && (
        <EstadoVazio
          titulo={lista.busca ? 'Nenhum orçamento encontrado' : situacao === 'ATIVOS' ? 'Nenhum orçamento aguardando' : 'Nada por aqui'}
          texto={lista.busca ? 'Confira a busca ou troque a aba.' : 'Crie um orçamento para um cliente e envie o PDF pelo WhatsApp.'}
          acao={situacao === 'ATIVOS' && !lista.busca && <Botao onClick={() => setPainel({ modo: 'novo' })}>Criar o primeiro orçamento</Botao>}
        />
      )}
      {dados && dados.total > 0 && (
        <>
          <Tabela cabecalho={['Número', 'Cliente', 'Criado em', 'Válido até', 'Total', 'Situação']}>
            {dados.itens.map((o) => (
              <tr key={o.id} className="hover:bg-fundo">
                <td className="px-4 py-3">
                  <button className="numeros font-bold text-botao hover:underline" onClick={() => { setMensagem(''); setPainel({ modo: 'ver', id: o.id, numero: o.numero }); }}>
                    {o.numero}
                  </button>
                </td>
                <td className="px-4 py-3">{o.cliente.nome}<span className="block text-sm text-tinta-suave">{o._count.itens} {o._count.itens === 1 ? 'produto' : 'produtos'}</span></td>
                <td className="numeros px-4 py-3">{dataHora(o.data_criacao)}</td>
                <td className="numeros px-4 py-3">{dataHora(o.data_validade)}</td>
                <td className="numeros px-4 py-3 font-bold">{moeda(o.total)}</td>
                <td className="px-4 py-3">
                  <SeloSituacao situacao={o.situacao} />
                  {o.pedido && <span className="numeros block text-sm text-tinta-suave">{o.pedido.numero}</span>}
                </td>
              </tr>
            ))}
          </Tabela>
          <Paginacao pagina={dados.pagina} limite={dados.limite} total={dados.total} aoMudar={lista.setPagina} />
        </>
      )}

      <Painel aberto={!!painel} largo titulo={titulo} aoFechar={() => setPainel(null)}>
        {painel?.modo === 'novo' && (
          <FormularioOrcamento
            aoConcluir={(o) => {
              setMensagem(`Orçamento ${o.numero} criado. Gere o PDF para enviar ao cliente.`);
              setPainel({ modo: 'ver', id: o.id, numero: o.numero });
            }}
          />
        )}
        {painel?.modo === 'editar' && (
          <FormularioOrcamento
            orcamento={painel.orcamento}
            aoConcluir={(o) => {
              setMensagem(`Orçamento ${o.numero} alterado.`);
              setPainel({ modo: 'ver', id: o.id, numero: o.numero });
            }}
          />
        )}
        {painel?.modo === 'ver' && (
          <DetalheOrcamento
            key={painel.id}
            id={painel.id}
            aoEditar={(o) => setPainel({ modo: 'editar', orcamento: o })}
            aoAbrir={(id) => setPainel({ modo: 'ver', id })}
            aoAvisar={(texto) => { setMensagem(texto); setPainel(null); }}
          />
        )}
      </Painel>
    </div>
  );
}
