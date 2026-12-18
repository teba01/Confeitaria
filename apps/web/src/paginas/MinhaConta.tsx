import { FormEvent, useState } from 'react';
import { api, ErroApi } from '../api/cliente-http';
import { useSessao } from '../auth/sessao';
import { Aviso, Botao, CabecalhoPagina, CampoTexto } from '../componentes/ui';
import { NOME_PERFIL } from '../utils/formatos';

/** Troca da própria senha. */
export function MinhaConta() {
  const { usuario } = useSessao();
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function aoEnviar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    setSucesso(false);
    if (novaSenha !== confirmacao) {
      setErro('A confirmação não é igual à nova senha.');
      return;
    }
    setEnviando(true);
    try {
      await api('/usuarios/eu/senha', { metodo: 'PUT', corpo: { senhaAtual, novaSenha } });
      setSucesso(true);
      setSenhaAtual('');
      setNovaSenha('');
      setConfirmacao('');
    } catch (e) {
      setErro(e instanceof ErroApi ? e.textoCompleto : 'Não foi possível trocar a senha.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="max-w-md">
      <CabecalhoPagina titulo="Minha senha" descricao={`${usuario?.nome} · ${usuario?.email} · ${usuario ? NOME_PERFIL[usuario.perfil] : ''}`} />
      <form onSubmit={aoEnviar} className="space-y-5">
        {erro && <Aviso>{erro}</Aviso>}
        {sucesso && <Aviso tipo="sucesso">Senha trocada. Use a nova senha no próximo acesso.</Aviso>}
        <CampoTexto rotulo="Senha atual" type="password" autoComplete="current-password" obrigatorio value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} />
        <CampoTexto
          rotulo="Nova senha"
          type="password"
          autoComplete="new-password"
          obrigatorio
          ajuda="De 8 a 128 caracteres, com letras e números."
          value={novaSenha}
          onChange={(e) => setNovaSenha(e.target.value)}
        />
        <CampoTexto rotulo="Repita a nova senha" type="password" autoComplete="new-password" obrigatorio value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} />
        <Botao type="submit" carregando={enviando}>Trocar senha</Botao>
      </form>
    </div>
  );
}
