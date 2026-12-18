import { Plus } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api/cliente-http';
import type { Fornecedor, Status } from '../api/tipos';
import { useSessao } from '../auth/sessao';
import { FormularioBase } from '../componentes/FormularioBase';
import {
  BarraFiltros,
  Botao,
  CabecalhoPagina,
  CampoAreaTexto,
  CampoTexto,
  Carregando,
  EstadoVazio,
  Paginacao,
  Painel,
  SeloStatus,
  Tabela,
} from '../componentes/ui';
import { useGravacao, useListagem } from '../hooks/listagem';
import { telefone } from '../utils/formatos';
import { camposDoFormulario } from './Clientes';

type DadosFornecedor = Pick<Fornecedor, 'nome' | 'telefone' | 'email' | 'observacoes'>;
const VAZIO: DadosFornecedor = { nome: '', telefone: '', email: '', observacoes: '' };

/** Formulário de fornecedor: criação (sem `fornecedor`) ou edição. */
function FormularioFornecedor({ fornecedor, aoConcluir }: { fornecedor?: Fornecedor; aoConcluir: () => void }) {
  const [dados, setDados] = useState<DadosFornecedor>(fornecedor ? camposDoFormulario(fornecedor, VAZIO) : VAZIO);
  const campo = (nome: keyof DadosFornecedor) => ({
    value: dados[nome] ?? '',
    onChange: (e: { target: { value: string } }) => setDados({ ...dados, [nome]: e.target.value }),
  });

  const salvar = useGravacao('/fornecedores', (corpo: DadosFornecedor) =>
    fornecedor
      ? api(`/fornecedores/${fornecedor.id}`, { metodo: 'PATCH', corpo })
      : api('/fornecedores', { metodo: 'POST', corpo }),
  );
  const mudarStatus = useGravacao('/fornecedores', (status: Status) =>
    api(`/fornecedores/${fornecedor!.id}`, { metodo: 'PATCH', corpo: { status } }),
  );

  return (
    <FormularioBase
      aoSalvar={() => salvar.mutateAsync(dados)}
      textoSalvar={fornecedor ? 'Salvar alterações' : 'Cadastrar fornecedor'}
      status={fornecedor?.status}
      aoMudarStatus={(s) => mudarStatus.mutateAsync(s)}
      aoConcluir={aoConcluir}
    >
      {fornecedor && <p className="numeros text-sm text-ameixa-suave">Código {fornecedor.codigo}</p>}
      <CampoTexto rotulo="Nome" obrigatorio maxLength={160} {...campo('nome')} />
      <div className="grid gap-5 sm:grid-cols-2">
        <CampoTexto rotulo="Telefone" inputMode="tel" placeholder="(11) 3333-4444" {...campo('telefone')} />
        <CampoTexto rotulo="E-mail" type="email" {...campo('email')} />
      </div>
      <CampoAreaTexto rotulo="Observações" ajuda="Dias de entrega, pedido mínimo, contato." maxLength={2000} {...campo('observacoes')} />
    </FormularioBase>
  );
}

/** Tela de fornecedores. Administração e Produção podem cadastrar. */
export function Fornecedores() {
  const { pode } = useSessao();
  const lista = useListagem<Fornecedor>('/fornecedores');
  const [painel, setPainel] = useState<{ fornecedor?: Fornecedor } | null>(null);
  const podeEditar = pode('PRODUCAO');
  const dados = lista.consulta.data;

  return (
    <div>
      <CabecalhoPagina
        titulo="Fornecedores"
        descricao="De quem você compra ingredientes e embalagens. Usado no registro das compras."
        acao={podeEditar && <Botao icone={<Plus className="size-4" />} onClick={() => setPainel({})}>Novo fornecedor</Botao>}
      />
      <BarraFiltros busca={lista.busca} aoBuscar={lista.setBusca} inativos={lista.inativos} aoMudarInativos={lista.setInativos} />

      {lista.consulta.isLoading && <Carregando />}
      {dados && dados.total === 0 && (
        <EstadoVazio
          titulo={lista.busca ? 'Nenhum fornecedor encontrado' : 'Nenhum fornecedor cadastrado'}
          texto={lista.busca ? 'Confira a busca ou marque "Mostrar inativos".' : 'Cadastre os fornecedores para registrar as compras.'}
          acao={podeEditar && !lista.busca && <Botao onClick={() => setPainel({})}>Cadastrar o primeiro fornecedor</Botao>}
        />
      )}
      {dados && dados.total > 0 && (
        <>
          <Tabela cabecalho={['Nome', 'Código', 'Telefone', 'E-mail', 'Situação']}>
            {dados.itens.map((f) => (
              <tr key={f.id} className="hover:bg-glace">
                <td className="px-4 py-3">
                  {podeEditar ? (
                    <button className="text-left font-bold text-amora hover:underline" onClick={() => setPainel({ fornecedor: f })}>
                      {f.nome}
                    </button>
                  ) : (
                    <span className="font-bold">{f.nome}</span>
                  )}
                </td>
                <td className="numeros px-4 py-3 text-ameixa-suave">{f.codigo}</td>
                <td className="numeros px-4 py-3">{telefone(f.telefone)}</td>
                <td className="px-4 py-3">{f.email}</td>
                <td className="px-4 py-3"><SeloStatus status={f.status} /></td>
              </tr>
            ))}
          </Tabela>
          <Paginacao pagina={dados.pagina} limite={dados.limite} total={dados.total} aoMudar={lista.setPagina} />
        </>
      )}

      <Painel aberto={!!painel} titulo={painel?.fornecedor ? painel.fornecedor.nome : 'Novo fornecedor'} aoFechar={() => setPainel(null)}>
        {painel && <FormularioFornecedor key={painel.fornecedor?.id ?? 'novo'} fornecedor={painel.fornecedor} aoConcluir={() => setPainel(null)} />}
      </Painel>
    </div>
  );
}
