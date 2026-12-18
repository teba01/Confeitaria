import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api, montarQuery } from '../api/cliente-http';
import type { Perfil, Status, Usuario } from '../api/tipos';
import { useSessao } from '../auth/sessao';
import { FormularioBase } from '../componentes/FormularioBase';
import { Botao, CabecalhoPagina, CampoSelecao, CampoTexto, Carregando, Painel, SeloStatus, Tabela } from '../componentes/ui';
import { useGravacao } from '../hooks/listagem';
import { NOME_PERFIL } from '../utils/formatos';

const DESCRICAO_PERFIL: Record<Perfil, string> = {
  ADMINISTRADOR: 'Acesso total, inclusive preços e usuários.',
  PRODUCAO: 'Cadastra ingredientes, fornecedores e categorias de ingrediente.',
  ENTREGA: 'Consulta cadastros (endereços de clientes) e, mais adiante, atualiza entregas.',
};

/** Criação (com senha) ou edição (nome, perfil e situação) de um usuário. */
function FormularioUsuario({ usuario, aoConcluir }: { usuario?: Usuario; aoConcluir: () => void }) {
  const [nome, setNome] = useState(usuario?.nome ?? '');
  const [email, setEmail] = useState(usuario?.email ?? '');
  const [senha, setSenha] = useState('');
  const [perfil, setPerfil] = useState<Perfil>(usuario?.perfil ?? 'PRODUCAO');

  const salvar = useGravacao('/usuarios', (corpo: object) =>
    usuario ? api(`/usuarios/${usuario.id}`, { metodo: 'PATCH', corpo }) : api('/usuarios', { metodo: 'POST', corpo }),
  );
  const mudarStatus = useGravacao('/usuarios', (status: Status) => api(`/usuarios/${usuario!.id}`, { metodo: 'PATCH', corpo: { status } }));

  return (
    <FormularioBase
      textoSalvar={usuario ? 'Salvar alterações' : 'Criar usuário'}
      status={usuario?.status}
      aoMudarStatus={(s) => mudarStatus.mutateAsync(s)}
      aoConcluir={aoConcluir}
      aoSalvar={() => salvar.mutateAsync(usuario ? { nome, perfil } : { nome, email, senha, perfil })}
    >
      <CampoTexto rotulo="Nome" obrigatorio value={nome} onChange={(e) => setNome(e.target.value)} />
      {usuario ? (
        <p className="text-sm text-ameixa-suave">E-mail de acesso: {usuario.email}</p>
      ) : (
        <>
          <CampoTexto rotulo="E-mail de acesso" type="email" obrigatorio autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          <CampoTexto
            rotulo="Senha inicial"
            type="password"
            obrigatorio
            autoComplete="new-password"
            ajuda="De 8 a 128 caracteres, com letras e números. A pessoa pode trocar depois em Minha senha."
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </>
      )}
      <CampoSelecao rotulo="Perfil" ajuda={DESCRICAO_PERFIL[perfil]} value={perfil} onChange={(e) => setPerfil(e.target.value as Perfil)}>
        {(Object.keys(NOME_PERFIL) as Perfil[]).map((p) => <option key={p} value={p}>{NOME_PERFIL[p]}</option>)}
      </CampoSelecao>
    </FormularioBase>
  );
}

/** Tela de usuários (somente administrador). */
export function Usuarios() {
  const { pode, usuario: eu } = useSessao();
  const [inativos, setInativos] = useState(false);
  const [painel, setPainel] = useState<{ usuario?: Usuario } | null>(null);
  const consulta = useQuery({
    queryKey: ['/usuarios', inativos],
    queryFn: () => api<Usuario[]>('/usuarios' + montarQuery({ inativos })),
    enabled: pode('ADMINISTRADOR'),
  });

  if (!pode('ADMINISTRADOR')) return <Navigate to="/" replace />;

  return (
    <div>
      <CabecalhoPagina
        titulo="Usuários"
        descricao="Quem acessa o sistema. Ninguém é excluído: quem sai da equipe é inativado e perde o acesso."
        acao={<Botao icone={<Plus className="size-4" />} onClick={() => setPainel({})}>Novo usuário</Botao>}
      />
      <label className="mb-4 flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-amora" checked={inativos} onChange={(e) => setInativos(e.target.checked)} />
        Mostrar inativos
      </label>
      {consulta.isLoading && <Carregando />}
      {consulta.data && (
        <Tabela cabecalho={['Nome', 'E-mail', 'Perfil', 'Situação']}>
          {consulta.data.map((u) => (
            <tr key={u.id} className="hover:bg-glace">
              <td className="px-4 py-3">
                <button className="text-left font-bold text-amora hover:underline" onClick={() => setPainel({ usuario: u })}>
                  {u.nome}
                </button>
                {u.id === eu?.id && <span className="ml-2 text-sm text-ameixa-suave">(você)</span>}
              </td>
              <td className="px-4 py-3">{u.email}</td>
              <td className="px-4 py-3">{NOME_PERFIL[u.perfil]}</td>
              <td className="px-4 py-3"><SeloStatus status={u.status} /></td>
            </tr>
          ))}
        </Tabela>
      )}
      <Painel aberto={!!painel} titulo={painel?.usuario ? painel.usuario.nome : 'Novo usuário'} aoFechar={() => setPainel(null)}>
        {painel && <FormularioUsuario key={painel.usuario?.id ?? 'novo'} usuario={painel.usuario} aoConcluir={() => setPainel(null)} />}
      </Painel>
    </div>
  );
}
