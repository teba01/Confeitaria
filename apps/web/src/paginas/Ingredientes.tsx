import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/cliente-http';
import type { Ingrediente, Status } from '../api/tipos';
import { useSessao } from '../auth/sessao';
import { FormularioBase } from '../componentes/FormularioBase';
import {
  Aviso,
  BarraFiltros,
  Botao,
  CabecalhoPagina,
  CampoSelecao,
  CampoTexto,
  Carregando,
  EstadoVazio,
  Paginacao,
  Painel,
  SeloStatus,
  Tabela,
} from '../componentes/ui';
import { useCategorias, useConversoes, useUnidades } from '../hooks/apoio';
import { useGravacao, useListagem } from '../hooks/listagem';
import { lerNumero, paraCampo, quantidade } from '../utils/formatos';

/**
 * Formulário de ingrediente (Seções 2 e 4 dos requisitos).
 *
 * Quando existe conversão fixa entre as unidades (kg → g) ou elas são
 * iguais, a quantidade por embalagem é preenchida pelo sistema e o campo
 * fica bloqueado. Nos outros casos (placa → ovo), o usuário informa.
 */
function FormularioIngrediente({ ingrediente, aoConcluir }: { ingrediente?: Ingrediente; aoConcluir: () => void }) {
  const unidades = useUnidades();
  const conversoes = useConversoes();
  const categorias = useCategorias('ingrediente');

  const [nome, setNome] = useState(ingrediente?.nome ?? '');
  const [idCategoria, setIdCategoria] = useState(ingrediente?.id_categoria ?? '');
  const [unidadeCompra, setUnidadeCompra] = useState(ingrediente?.unidade_compra.sigla ?? '');
  const [unidadeConsumo, setUnidadeConsumo] = useState(ingrediente?.unidade_consumo.sigla ?? '');
  const [qtdEmbalagem, setQtdEmbalagem] = useState(ingrediente ? paraCampo(ingrediente.quantidade_por_embalagem) : '');
  const [estoqueMinimo, setEstoqueMinimo] = useState(ingrediente ? paraCampo(ingrediente.estoque_minimo) : '');

  /** Fator automático entre as unidades escolhidas, se existir. */
  const fatorAutomatico = useMemo(() => {
    if (!unidadeCompra || !unidadeConsumo) return undefined;
    if (unidadeCompra === unidadeConsumo) return '1';
    return conversoes.data?.find(
      (c) => c.unidade_origem.sigla === unidadeCompra && c.unidade_destino.sigla === unidadeConsumo,
    )?.fator;
  }, [unidadeCompra, unidadeConsumo, conversoes.data]);

  const nomeUnidade = (sigla: string) => unidades.data?.find((u) => u.sigla === sigla)?.nome.toLowerCase() ?? sigla;

  const salvar = useGravacao('/ingredientes', (corpo: object) =>
    ingrediente
      ? api(`/ingredientes/${ingrediente.id}`, { metodo: 'PATCH', corpo })
      : api('/ingredientes', { metodo: 'POST', corpo }),
  );
  const mudarStatus = useGravacao('/ingredientes', (status: Status) =>
    api(`/ingredientes/${ingrediente!.id}`, { metodo: 'PATCH', corpo: { status } }),
  );

  const semCategorias = categorias.data?.length === 0;

  return (
    <FormularioBase
      aoSalvar={() =>
        salvar.mutateAsync({
          nome,
          idCategoria,
          unidadeCompra,
          unidadeConsumo,
          quantidadePorEmbalagem: fatorAutomatico ? undefined : lerNumero(qtdEmbalagem),
          estoqueMinimo: lerNumero(estoqueMinimo),
        })
      }
      textoSalvar={ingrediente ? 'Salvar alterações' : 'Cadastrar ingrediente'}
      status={ingrediente?.status}
      aoMudarStatus={(s) => mudarStatus.mutateAsync(s)}
      aoConcluir={aoConcluir}
    >
      {ingrediente && <p className="numeros text-sm text-ameixa-suave">Código {ingrediente.codigo}</p>}
      {semCategorias && (
        <Aviso>
          Cadastre antes uma categoria de ingrediente em <Link to="/categorias" className="font-bold underline">Categorias</Link>.
        </Aviso>
      )}
      <CampoTexto rotulo="Nome" obrigatorio maxLength={160} placeholder="Ex.: Ovo, Chocolate meio amargo, Caixa para bolo" value={nome} onChange={(e) => setNome(e.target.value)} />
      <CampoSelecao rotulo="Categoria" obrigatorio value={idCategoria} onChange={(e) => setIdCategoria(e.target.value)}>
        <option value="">Escolha…</option>
        {categorias.data?.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
      </CampoSelecao>

      <fieldset className="space-y-4 rounded-xl border border-linha bg-superficie p-4">
        <legend className="px-1 font-bold">Como você compra e como usa</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoSelecao rotulo="Compra em" obrigatorio value={unidadeCompra} onChange={(e) => setUnidadeCompra(e.target.value)}>
            <option value="">Escolha…</option>
            {unidades.data?.map((u) => <option key={u.id} value={u.sigla}>{u.nome} ({u.sigla})</option>)}
          </CampoSelecao>
          <CampoSelecao rotulo="Usa nas receitas em" obrigatorio value={unidadeConsumo} onChange={(e) => setUnidadeConsumo(e.target.value)}>
            <option value="">Escolha…</option>
            {unidades.data?.map((u) => <option key={u.id} value={u.sigla}>{u.nome} ({u.sigla})</option>)}
          </CampoSelecao>
        </div>
        {fatorAutomatico ? (
          <p className="rounded-lg bg-pistache-clara px-3 py-2 text-sm text-pistache">
            1 {unidadeCompra} = {quantidade(fatorAutomatico)} {unidadeConsumo}. O sistema calcula sozinho.
          </p>
        ) : (
          <CampoTexto
            rotulo={
              unidadeCompra && unidadeConsumo
                ? `Quantos(as) ${nomeUnidade(unidadeConsumo)}(s) vêm em 1 ${nomeUnidade(unidadeCompra)}?`
                : 'Quantidade por embalagem'
            }
            ajuda="Ex.: 30 ovos em 1 placa, 12 unidades em 1 caixa."
            inputMode="decimal"
            obrigatorio
            value={qtdEmbalagem}
            onChange={(e) => setQtdEmbalagem(e.target.value)}
          />
        )}
      </fieldset>

      <CampoTexto
        rotulo={`Estoque mínimo${unidadeConsumo ? ` (em ${unidadeConsumo})` : ''}`}
        ajuda="Abaixo dessa quantidade, o sistema vai avisar que é hora de comprar."
        inputMode="decimal"
        value={estoqueMinimo}
        onChange={(e) => setEstoqueMinimo(e.target.value)}
      />
    </FormularioBase>
  );
}

/** Tela de ingredientes e materiais. Administração e Produção podem cadastrar. */
export function Ingredientes() {
  const { pode } = useSessao();
  const [idCategoria, setIdCategoria] = useState('');
  const categorias = useCategorias('ingrediente');
  const lista = useListagem<Ingrediente>('/ingredientes', { idCategoria: idCategoria || undefined });
  const [painel, setPainel] = useState<{ ingrediente?: Ingrediente } | null>(null);
  const podeEditar = pode('PRODUCAO');
  const dados = lista.consulta.data;

  return (
    <div>
      <CabecalhoPagina
        titulo="Ingredientes e materiais"
        descricao="Tudo o que entra na produção: ingredientes, embalagens, toppers e decoração. O estoque é contado na unidade em que você usa."
        acao={podeEditar && <Botao icone={<Plus className="size-4" />} onClick={() => setPainel({})}>Novo ingrediente</Botao>}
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
          titulo={lista.busca || idCategoria ? 'Nenhum ingrediente encontrado' : 'Nenhum ingrediente cadastrado'}
          texto={lista.busca || idCategoria ? 'Confira a busca e o filtro de categoria.' : 'Cadastre os ingredientes para montar as fichas técnicas e calcular custos.'}
          acao={podeEditar && !lista.busca && !idCategoria && <Botao onClick={() => setPainel({})}>Cadastrar o primeiro ingrediente</Botao>}
        />
      )}
      {dados && dados.total > 0 && (
        <>
          <Tabela cabecalho={['Nome', 'Código', 'Categoria', 'Embalagem', 'Estoque', 'Situação']}>
            {dados.itens.map((i) => {
              const abaixo = Number(i.saldo_atual) < Number(i.estoque_minimo);
              return (
                <tr key={i.id} className="hover:bg-glace">
                  <td className="px-4 py-3">
                    {podeEditar ? (
                      <button className="text-left font-bold text-amora hover:underline" onClick={() => setPainel({ ingrediente: i })}>
                        {i.nome}
                      </button>
                    ) : (
                      <span className="font-bold">{i.nome}</span>
                    )}
                  </td>
                  <td className="numeros px-4 py-3 text-ameixa-suave">{i.codigo}</td>
                  <td className="px-4 py-3">{i.categoria.nome}</td>
                  <td className="numeros px-4 py-3">
                    1 {i.unidade_compra.sigla} = {quantidade(i.quantidade_por_embalagem)} {i.unidade_consumo.sigla}
                  </td>
                  <td className={`numeros px-4 py-3 ${abaixo ? 'font-bold text-erro' : ''}`}>
                    {quantidade(i.saldo_atual)} {i.unidade_consumo.sigla}
                    <span className="block text-xs font-normal text-ameixa-suave">
                      mínimo {quantidade(i.estoque_minimo)}
                    </span>
                  </td>
                  <td className="px-4 py-3"><SeloStatus status={i.status} /></td>
                </tr>
              );
            })}
          </Tabela>
          <Paginacao pagina={dados.pagina} limite={dados.limite} total={dados.total} aoMudar={lista.setPagina} />
        </>
      )}

      <Painel aberto={!!painel} titulo={painel?.ingrediente ? painel.ingrediente.nome : 'Novo ingrediente'} aoFechar={() => setPainel(null)}>
        {painel && <FormularioIngrediente key={painel.ingrediente?.id ?? 'novo'} ingrediente={painel.ingrediente} aoConcluir={() => setPainel(null)} />}
      </Painel>
    </div>
  );
}
