import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api, ErroApi, montarQuery } from '../api/cliente-http';
import type { Perfil, Status, Usuario } from '../api/tipos';
import { useSessao } from '../auth/sessao';
import { FormularioBase } from '../componentes/FormularioBase';
import { Aviso, Botao, CabecalhoPagina, CampoSelecao, CampoTexto, Carregando, Painel, SeloStatus, Tabela } from '../componentes/ui';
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
        <p className="text-sm text-tinta-suave">E-mail de acesso: {usuario.email}</p>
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

/**
 * O administrador define uma senha provisória para outra pessoa
 * (ex.: esqueceu a senha). Depois ela troca em "Minha senha".
 */
function RedefinirSenha({ usuario }: { usuario: Usuario }) {
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function aoEnviar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    setSucesso(false);
    setEnviando(true);
    try {
      await api(`/usuarios/${usuario.id}/senha`, { metodo: 'PUT', corpo: { novaSenha: senha } });
      setSucesso(true);
      setSenha('');
    } catch (e) {
      setErro(e instanceof ErroApi ? e.textoCompleto : 'Não foi possível definir a senha.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={aoEnviar} className="mt-8 space-y-4 border-t border-linha pt-6">
      <div>
        <h3 className="font-titulo text-xl font-bold">Definir nova senha</h3>
        <p className="text-sm text-tinta-suave">
          Use quando {usuario.nome.split(' ')[0]} esquecer a senha. Passe a senha provisória pessoalmente e peça para trocar em "Minha senha".
        </p>
      </div>
      {erro && <Aviso>{erro}</Aviso>}
      {sucesso && <Aviso tipo="sucesso">Nova senha definida. A senha antiga deixou de valer.</Aviso>}
      <CampoTexto
        rotulo="Senha provisória"
        type="password"
        autoComplete="new-password"
        ajuda="De 8 a 128 caracteres, com letras e números."
        value={senha}
        onChange={(e) => setSenha(e.target.value)}
      />
      <Botao type="submit" variante="secundario" carregando={enviando} disabled={!senha}>
        Definir nova senha
      </Botao>
    </form>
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
        descricao="Quem acessa o sistema. Para remover alguém, abra o usuário e clique em Inativar: a pessoa perde o acesso na hora, mas o nome continua no histórico."
        acao={<Botao icone={<Plus className="size-4" />} onClick={() => setPainel({})}>Novo usuário</Botao>}
      />
      <label className="mb-4 flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-botao" checked={inativos} onChange={(e) => setInativos(e.target.checked)} />
        Mostrar inativos
      </label>
      {consulta.isLoading && <Carregando />}
      {consulta.data && (
        <Tabela cabecalho={['Nome', 'E-mail', 'Perfil', 'Situação']}>
          {consulta.data.map((u) => (
            <tr key={u.id} className="hover:bg-fundo">
              <td className="px-4 py-3">
                <button className="text-left font-bold text-botao hover:underline" onClick={() => setPainel({ usuario: u })}>
                  {u.nome}
                </button>
                {u.id === eu?.id && <span className="ml-2 text-sm text-tinta-suave">(você)</span>}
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
        {painel?.usuario && painel.usuario.id !== eu?.id && <RedefinirSenha key={`senha-${painel.usuario.id}`} usuario={painel.usuario} />}
      </Painel>
    </div>
  );
}
