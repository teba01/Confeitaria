import { FormEvent, ReactNode, useState } from 'react';
import { ErroApi } from '../api/cliente-http';
import type { Status } from '../api/tipos';
import { Aviso, Botao } from './ui';

/**
 * Estrutura comum dos formulários de cadastro: campos, mensagem de erro
 * da API, botão de salvar e, na edição, o botão de inativar/reativar.
 *
 * @param aoSalvar - Grava os dados; se lançar ErroApi, a mensagem aparece no topo
 * @param status - Status atual (só na edição), para oferecer inativar/reativar
 * @param aoMudarStatus - Inativa ou reativa o cadastro
 */
export function FormularioBase({
  children,
  aoSalvar,
  textoSalvar = 'Salvar',
  status,
  aoMudarStatus,
  aoConcluir,
}: {
  children: ReactNode;
  aoSalvar: () => Promise<unknown>;
  textoSalvar?: string;
  status?: Status;
  aoMudarStatus?: (novo: Status) => Promise<unknown>;
  aoConcluir: () => void;
}) {
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [mudandoStatus, setMudandoStatus] = useState(false);

  async function executar(acao: () => Promise<unknown>, marcar: (v: boolean) => void) {
    setErro('');
    marcar(true);
    try {
      await acao();
      aoConcluir();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.textoCompleto : 'Não foi possível salvar. Tente de novo.');
    } finally {
      marcar(false);
    }
  }

  function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    void executar(aoSalvar, setSalvando);
  }

  return (
    <form onSubmit={aoEnviar} className="space-y-5">
      {erro && <Aviso>{erro}</Aviso>}
      {children}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-5">
        <Botao type="submit" carregando={salvando}>
          {textoSalvar}
        </Botao>
        {status && aoMudarStatus && (
          <Botao
            type="button"
            variante={status === 'ATIVO' ? 'perigo' : 'secundario'}
            carregando={mudandoStatus}
            onClick={() => void executar(() => aoMudarStatus(status === 'ATIVO' ? 'INATIVO' : 'ATIVO'), setMudandoStatus)}
          >
            {status === 'ATIVO' ? 'Inativar' : 'Reativar'}
          </Botao>
        )}
      </div>
    </form>
  );
}
