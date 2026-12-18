import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/cliente-http';
import type { Compra, EfeitoEstoque, Fornecedor, Ingrediente, Paginado } from '../api/tipos';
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
  Paginacao,
  Painel,
  Tabela,
} from '../componentes/ui';
import { useGravacao, useListagem } from '../hooks/listagem';
import { custo, data, dataParaApi, hojeParaCampo, lerNumero, moeda, quantidade } from '../utils/formatos';

/** Ingredientes e fornecedores ativos para as listas de escolha. */
function useOpcoesCompra() {
  const ingredientes = useQuery({
    queryKey: ['/ingredientes', 'opcoes'],
    queryFn: () => api<Paginado<Ingrediente>>('/ingredientes?limite=100').then((r) => r.itens),
  });
  const fornecedores = useQuery({
    queryKey: ['/fornecedores', 'opcoes'],
    queryFn: () => api<Paginado<Fornecedor>>('/fornecedores?limite=100').then((r) => r.itens),
  });
  return { ingredientes, fornecedores };
}

/**
 * Registro de compra (Seções 4 e 5).
 *
 * A pessoa informa o que está na nota: quantas embalagens e quanto pagou.
 * A prévia mostra, antes de salvar, quanto entra no estoque e o custo por
 * unidade de uso — o mesmo cálculo que a API faz.
 */
function FormularioCompra({ aoConcluir }: { aoConcluir: (mensagem: string) => void }) {
  const { ingredientes, fornecedores } = useOpcoesCompra();
  const [idIngrediente, setIdIngrediente] = useState('');
  const [idFornecedor, setIdFornecedor] = useState('');
  const [embalagens, setEmbalagens] = useState('');
  const [valor, setValor] = useState('');
  const [dia, setDia] = useState(hojeParaCampo());
  const [observacoes, setObservacoes] = useState('');

  const ingrediente = ingredientes.data?.find((i) => i.id === idIngrediente);
  const qtdEmbalagens = lerNumero(embalagens);
  const valorTotal = lerNumero(valor);

  const previa = useMemo(() => {
    if (!ingrediente || !qtdEmbalagens || !valorTotal) return null;
    const entra = qtdEmbalagens * Number(ingrediente.quantidade_por_embalagem);
    return { entra, custoUnitario: valorTotal / entra, unidade: ingrediente.unidade_consumo.sigla };
  }, [ingrediente, qtdEmbalagens, valorTotal]);

  const registrar = useGravacao('/', (corpo: object) => api<{ estoque: EfeitoEstoque }>('/compras', { metodo: 'POST', corpo }));

  return (
    <FormularioBase
      textoSalvar="Registrar compra"
      aoConcluir={() => undefined}
      aoSalvar={async () => {
        const r = await registrar.mutateAsync({
          idIngrediente,
          idFornecedor: idFornecedor || undefined,
          quantidadeEmbalagens: qtdEmbalagens,
          valorTotal,
          dataCompra: dataParaApi(dia),
          observacoes,
        });
        const unidade = ingrediente?.unidade_consumo.sigla ?? '';
        aoConcluir(
          `Compra registrada. ${ingrediente?.nome}: saldo agora ${quantidade(r.estoque.saldoApos)} ${unidade}, custo médio ${custo(r.estoque.custoMedioApos)} por ${unidade}.`,
        );
      }}
    >
      {ingredientes.data?.length === 0 && (
        <Aviso>
          Cadastre os ingredientes antes, em <Link to="/ingredientes" className="font-bold underline">Ingredientes</Link>.
        </Aviso>
      )}
      <CampoSelecao rotulo="Ingrediente" obrigatorio value={idIngrediente} onChange={(e) => setIdIngrediente(e.target.value)}>
        <option value="">Escolha…</option>
        {ingredientes.data?.map((i) => (
          <option key={i.id} value={i.id}>{i.nome} ({i.unidade_compra.sigla})</option>
        ))}
      </CampoSelecao>

      <div className="grid gap-5 sm:grid-cols-2">
        <CampoTexto
          rotulo={ingrediente ? `Quantidade comprada (${ingrediente.unidade_compra.nome.toLowerCase()})` : 'Quantidade comprada'}
          ajuda={ingrediente ? `1 ${ingrediente.unidade_compra.sigla} = ${quantidade(ingrediente.quantidade_por_embalagem)} ${ingrediente.unidade_consumo.sigla}` : undefined}
          inputMode="decimal"
          obrigatorio
          value={embalagens}
          onChange={(e) => setEmbalagens(e.target.value)}
        />
        <CampoTexto rotulo="Valor total pago (R$)" inputMode="decimal" obrigatorio placeholder="48,00" value={valor} onChange={(e) => setValor(e.target.value)} />
      </div>

      {previa && (
        <p className="rounded-lg bg-pistache-clara px-4 py-3 text-pistache">
          Entram <strong className="numeros">{quantidade(previa.entra)} {previa.unidade}</strong> no estoque, a{' '}
          <strong className="numeros">{custo(previa.custoUnitario)}</strong> cada.
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <CampoSelecao rotulo="Fornecedor" value={idFornecedor} onChange={(e) => setIdFornecedor(e.target.value)}>
          <option value="">Não informar</option>
          {fornecedores.data?.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
        </CampoSelecao>
        <CampoTexto rotulo="Data da compra" type="date" max={hojeParaCampo()} value={dia} onChange={(e) => setDia(e.target.value)} />
      </div>
      <CampoAreaTexto rotulo="Observações" ajuda="Ex.: número da nota, promoção." maxLength={500} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
      <p className="text-sm text-tinta-suave">
        Depois de registrada, a compra não pode ser alterada: ela forma o histórico de preços. Se errar, corrija o saldo com um ajuste em Estoque.
      </p>
    </FormularioBase>
  );
}

/** Tela de compras: histórico das compras e registro de novas. */
export function Compras() {
  const { pode } = useSessao();
  const lista = useListagem<Compra>('/compras');
  const [painelAberto, setPainelAberto] = useState(false);
  const [mensagem, setMensagem] = useState('');
  const podeRegistrar = pode('PRODUCAO');
  const dados = lista.consulta.data;

  return (
    <div>
      <CabecalhoPagina
        titulo="Compras"
        descricao="Cada compra dá entrada no estoque e atualiza o custo médio do ingrediente. O preço de cada compra fica guardado para sempre."
        acao={podeRegistrar && <Botao icone={<Plus className="size-4" />} onClick={() => { setMensagem(''); setPainelAberto(true); }}>Registrar compra</Botao>}
      />
      {mensagem && <div className="mb-4"><Aviso tipo="sucesso">{mensagem}</Aviso></div>}
      <BarraFiltros
        busca={lista.busca}
        aoBuscar={lista.setBusca}
        inativos={false}
        aoMudarInativos={() => undefined}
        dica="Buscar por ingrediente, fornecedor ou observação"
        semInativos
      />

      {lista.consulta.isLoading && <Carregando />}
      {dados && dados.total === 0 && (
        <EstadoVazio
          titulo={lista.busca ? 'Nenhuma compra encontrada' : 'Nenhuma compra registrada'}
          texto={lista.busca ? 'Confira a busca.' : 'Registre as compras de ingredientes para formar o estoque e o custo de cada um.'}
          acao={podeRegistrar && !lista.busca && <Botao onClick={() => setPainelAberto(true)}>Registrar a primeira compra</Botao>}
        />
      )}
      {dados && dados.total > 0 && (
        <>
          <Tabela cabecalho={['Data', 'Ingrediente', 'Comprado', 'Entrou no estoque', 'Valor pago', 'Custo por unidade', 'Fornecedor']}>
            {dados.itens.map((c) => (
              <tr key={c.id} className="hover:bg-fundo">
                <td className="numeros px-4 py-3">{data(c.data_compra)}</td>
                <td className="px-4 py-3 font-bold">{c.ingrediente.nome}</td>
                <td className="numeros px-4 py-3">{quantidade(c.quantidade_embalagens)} {c.ingrediente.unidade_compra.sigla}</td>
                <td className="numeros px-4 py-3">{quantidade(c.quantidade_consumo)} {c.ingrediente.unidade_consumo.sigla}</td>
                <td className="numeros px-4 py-3">{moeda(c.valor_total)}</td>
                <td className="numeros px-4 py-3">{custo(c.custo_unitario)} / {c.ingrediente.unidade_consumo.sigla}</td>
                <td className="px-4 py-3 text-tinta-suave">{c.fornecedor?.nome ?? '—'}</td>
              </tr>
            ))}
          </Tabela>
          <Paginacao pagina={dados.pagina} limite={dados.limite} total={dados.total} aoMudar={lista.setPagina} />
        </>
      )}

      <Painel aberto={painelAberto} titulo="Registrar compra" aoFechar={() => setPainelAberto(false)}>
        {painelAberto && (
          <FormularioCompra
            aoConcluir={(texto) => {
              setMensagem(texto);
              setPainelAberto(false);
            }}
          />
        )}
      </Painel>
    </div>
  );
}
