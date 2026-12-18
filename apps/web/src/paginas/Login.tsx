import { FormEvent, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { ErroApi } from '../api/cliente-http';
import { useSessao } from '../auth/sessao';
import { Marca } from '../componentes/Layout';
import { Aviso, Botao, CampoTexto } from '../componentes/ui';

/**
 * Tela de entrada. Depois de 5 tentativas erradas em 1 minuto, a API
 * bloqueia por um tempo (proteção contra quem tenta adivinhar a senha).
 */
export function Login() {
  const { usuario, entrar } = useSessao();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  if (usuario) return <Navigate to="/" replace />;

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      await entrar(email, senha);
    } catch (e) {
      if (e instanceof ErroApi && e.status === 429) {
        setErro('Muitas tentativas seguidas. Espere 1 minuto e tente de novo.');
      } else {
        setErro(e instanceof ErroApi ? e.textoCompleto : 'Não foi possível entrar.');
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <section className="hidden flex-col items-center justify-center gap-10 bg-rose p-12 text-center text-tinta lg:flex">
        <img src="/logo.jpg" alt="Deborah Longo Confeitaria" width={150} height={150} className="size-40 rounded-full shadow-[0_0_0_10px_rgba(255,255,255,0.25)]" />
        <div>
          <p className="mx-auto max-w-md font-titulo text-5xl font-bold leading-[1.05]">
            Cada bolo com o custo certo e o lucro à vista.
          </p>
          <p className="mx-auto mt-5 max-w-sm text-lg">
            Ingredientes, receitas, orçamentos e pedidos da confeitaria num só lugar.
          </p>
        </div>
        <p className="text-sm">Acesso restrito à equipe.</p>
      </section>

      <section className="flex items-center justify-center px-6 py-12">
        <form onSubmit={aoEnviar} className="w-full max-w-sm space-y-5" noValidate>
          <div className="lg:hidden">
            <Marca />
          </div>
          <div>
            <h1 className="font-titulo text-4xl font-bold">Entrar</h1>
            <p className="mt-1 text-tinta-suave">Use o e-mail e a senha cadastrados para você.</p>
          </div>
          {erro && <Aviso>{erro}</Aviso>}
          <CampoTexto
            rotulo="E-mail"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            obrigatorio
          />
          <CampoTexto
            rotulo="Senha"
            type="password"
            autoComplete="current-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            obrigatorio
          />
          <Botao type="submit" carregando={enviando} className="w-full py-3">
            Entrar
          </Botao>
        </form>
      </section>
    </div>
  );
}
