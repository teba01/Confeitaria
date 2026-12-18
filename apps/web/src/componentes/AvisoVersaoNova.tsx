import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';

/**
 * Avisa quando uma versão nova do sistema foi publicada.
 *
 * O navegador continua usando a versão que carregou até a página ser
 * recarregada; quem deixa o sistema aberto o dia todo não recebe as
 * correções. A cada 5 minutos (e ao voltar para a aba) comparamos o
 * arquivo principal publicado com o que está rodando.
 */

const INTERVALO = 5 * 60 * 1000;

/** Nome do arquivo principal (ex.: /assets/index-DSkIh6DD.js) que está rodando agora. */
function scriptAtual(): string | null {
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]');
  return script ? new URL(script.src).pathname : null;
}

/** Nome do arquivo principal publicado agora no servidor. */
async function scriptPublicado(): Promise<string | null> {
  const html = await fetch('/', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''));
  return /src="(\/assets\/index-[^"]+\.js)"/.exec(html)?.[1] ?? null;
}

export function AvisoVersaoNova() {
  const [haVersaoNova, setHaVersaoNova] = useState(false);

  useEffect(() => {
    const atual = scriptAtual();
    if (!atual) return; // em desenvolvimento não há arquivo com hash
    let ativo = true;
    async function verificar() {
      try {
        const publicado = await scriptPublicado();
        if (ativo && publicado && publicado !== atual) setHaVersaoNova(true);
      } catch {
        // sem internet: tenta de novo na próxima vez
      }
    }
    const aoVoltar = () => document.visibilityState === 'visible' && void verificar();
    const timer = setInterval(verificar, INTERVALO);
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      ativo = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, []);

  if (!haVersaoNova) return null;
  return (
    <div role="status" className="fixed bottom-4 left-1/2 z-50 flex w-[min(92vw,28rem)] -translate-x-1/2 items-center justify-between gap-3 rounded-xl bg-tinta px-4 py-3 text-fundo shadow-2xl">
      <span>Há uma versão nova do sistema.</span>
      <button onClick={() => window.location.reload()} className="inline-flex items-center gap-2 rounded-lg bg-rose px-3 py-1.5 font-bold text-tinta hover:bg-creme">
        <RefreshCw className="size-4" /> Atualizar
      </button>
    </div>
  );
}
