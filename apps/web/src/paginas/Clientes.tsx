import { Plus } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api/cliente-http';
import type { Cliente, Status } from '../api/tipos';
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

/** Campos editáveis do cliente (o código é gerado pela API). */
type DadosCliente = Pick<Cliente, 'nome' | 'telefone' | 'whatsapp' | 'email' | 'endereco' | 'observacoes'>;

const VAZIO: DadosCliente = { nome: '', telefone: '', whatsapp: '', email: '', endereco: '', observacoes: '' };

/** Formulário de cliente: criação (sem `cliente`) ou edição. */
function FormularioCliente({ cliente, aoConcluir }: { cliente?: Cliente; aoConcluir: () => void }) {
  const [dados, setDados] = useState<DadosCliente>(cliente ? camposDoFormulario(cliente, VAZIO) : VAZIO);
  const campo = (nome: keyof DadosCliente) => ({
    value: dados[nome] ?? '',
    onChange: (e: { target: { value: string } }) => setDados({ ...dados, [nome]: e.target.value }),
  });

  const salvar = useGravacao('/clientes', (corpo: DadosCliente) =>
    cliente ? api(`/clientes/${cliente.id}`, { metodo: 'PATCH', corpo }) : api('/clientes', { metodo: 'POST', corpo }),
  );
  const mudarStatus = useGravacao('/clientes', (status: Status) =>
    api(`/clientes/${cliente!.id}`, { metodo: 'PATCH', corpo: { status } }),
  );

  return (
    <FormularioBase
      aoSalvar={() => salvar.mutateAsync(dados)}
      textoSalvar={cliente ? 'Salvar alterações' : 'Cadastrar cliente'}
      status={cliente?.status}
      aoMudarStatus={(s) => mudarStatus.mutateAsync(s)}
      aoConcluir={aoConcluir}
    >
      {cliente && <p className="numeros text-sm text-ameixa-suave">Código {cliente.codigo}</p>}
      <CampoTexto rotulo="Nome" obrigatorio maxLength={160} {...campo('nome')} />
      <div className="grid gap-5 sm:grid-cols-2">
        <CampoTexto rotulo="WhatsApp" inputMode="tel" placeholder="(11) 98765-4321" {...campo('whatsapp')} />
        <CampoTexto rotulo="Telefone" inputMode="tel" placeholder="(11) 3333-4444" {...campo('telefone')} />
      </div>
      <CampoTexto rotulo="E-mail" type="email" {...campo('email')} />
      <CampoTexto rotulo="Endereço" ajuda="Usado nas entregas." maxLength={300} {...campo('endereco')} />
      <CampoAreaTexto rotulo="Observações" ajuda="Preferências, alergias, datas especiais." maxLength={2000} {...campo('observacoes')} />
    </FormularioBase>
  );
}

/** Tela de clientes: lista com busca (nome, código, e-mail ou telefone) e cadastro. */
export function Clientes() {
  const { pode } = useSessao();
  const lista = useListagem<Cliente>('/clientes');
  const [painel, setPainel] = useState<{ cliente?: Cliente } | null>(null);
  const podeEditar = pode('ADMINISTRADOR');
  const dados = lista.consulta.data;

  return (
    <div>
      <CabecalhoPagina
        titulo="Clientes"
        descricao="Quem compra da confeitaria. Cada cliente pode ter vários orçamentos e pedidos."
        acao={podeEditar && <Botao icone={<Plus className="size-4" />} onClick={() => setPainel({})}>Novo cliente</Botao>}
      />
      <BarraFiltros
        busca={lista.busca}
        aoBuscar={lista.setBusca}
        inativos={lista.inativos}
        aoMudarInativos={lista.setInativos}
        dica="Buscar por nome, código, e-mail ou telefone"
      />

      {lista.consulta.isLoading && <Carregando />}
      {dados && dados.total === 0 && (
        <EstadoVazio
          titulo={lista.busca ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado'}
          texto={lista.busca ? 'Confira a busca ou marque "Mostrar inativos".' : 'Cadastre os clientes para usar nos orçamentos.'}
          acao={podeEditar && !lista.busca && <Botao onClick={() => setPainel({})}>Cadastrar o primeiro cliente</Botao>}
        />
      )}
      {dados && dados.total > 0 && (
        <>
          <Tabela cabecalho={['Nome', 'Código', 'WhatsApp', 'E-mail', 'Situação']}>
            {dados.itens.map((c) => (
              <tr key={c.id} className="hover:bg-glace">
                <td className="px-4 py-3">
                  {podeEditar ? (
                    <button className="text-left font-bold text-amora hover:underline" onClick={() => setPainel({ cliente: c })}>
                      {c.nome}
                    </button>
                  ) : (
                    <span className="font-bold">{c.nome}</span>
                  )}
                </td>
                <td className="numeros px-4 py-3 text-ameixa-suave">{c.codigo}</td>
                <td className="numeros px-4 py-3">{telefone(c.whatsapp) || telefone(c.telefone)}</td>
                <td className="px-4 py-3">{c.email}</td>
                <td className="px-4 py-3"><SeloStatus status={c.status} /></td>
              </tr>
            ))}
          </Tabela>
          <Paginacao pagina={dados.pagina} limite={dados.limite} total={dados.total} aoMudar={lista.setPagina} />
        </>
      )}

      <Painel aberto={!!painel} titulo={painel?.cliente ? painel.cliente.nome : 'Novo cliente'} aoFechar={() => setPainel(null)}>
        {painel && <FormularioCliente key={painel.cliente?.id ?? 'novo'} cliente={painel.cliente} aoConcluir={() => setPainel(null)} />}
      </Painel>
    </div>
  );
}

/**
 * Copia só os campos editáveis de um registro, trocando null por texto vazio.
 * Só esses campos podem ir para a API: campos a mais (id, código) são recusados.
 */
export function camposDoFormulario<T extends Record<string, string | null>>(registro: object, modelo: T): T {
  const origem = registro as Record<string, unknown>;
  return Object.fromEntries(Object.keys(modelo).map((chave) => [chave, (origem[chave] as string | null) ?? ''])) as T;
}
