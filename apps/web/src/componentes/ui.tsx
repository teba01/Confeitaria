import { ChevronLeft, ChevronRight, Loader2, Search, X } from 'lucide-react';
import {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
  useEffect,
  useId,
  useRef,
} from 'react';
import type { Status } from '../api/tipos';

/**
 * Componentes visuais básicos, reutilizados em todas as telas.
 * Mudar a aparência de um botão aqui muda em todo o sistema.
 */

// ---------------------------------------------------------------------------
// Botão
// ---------------------------------------------------------------------------

type VarianteBotao = 'principal' | 'secundario' | 'discreto' | 'perigo';

const ESTILO_BOTAO: Record<VarianteBotao, string> = {
  principal: 'bg-botao text-white hover:bg-botao-escuro',
  secundario: 'bg-superficie text-tinta border border-linha hover:border-tinta-suave',
  discreto: 'text-botao hover:bg-rose-claro',
  perigo: 'bg-superficie text-erro border border-erro/40 hover:bg-erro-clara',
};

/** Botão padrão. `carregando` desabilita e mostra um indicador. */
export function Botao({
  variante = 'principal',
  carregando = false,
  icone,
  children,
  className = '',
  ...resto
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: VarianteBotao; carregando?: boolean; icone?: ReactNode }) {
  return (
    <button
      {...resto}
      disabled={resto.disabled || carregando}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${ESTILO_BOTAO[variante]} ${className}`}
    >
      {carregando ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icone}
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Campos de formulário
// ---------------------------------------------------------------------------

interface PropsRotulo {
  rotulo: string;
  ajuda?: ReactNode;
  obrigatorio?: boolean;
}

const ESTILO_CAMPO =
  'w-full rounded-lg border border-linha bg-superficie px-3 py-2.5 text-base text-tinta placeholder:text-tinta-suave/60 focus:border-botao focus:outline-none';

/** Envolve um campo com rótulo e texto de ajuda, ligados por id (acessibilidade). */
function ComRotulo({ rotulo, ajuda, obrigatorio, children }: PropsRotulo & { children: (id: string, idAjuda?: string) => ReactNode }) {
  const id = useId();
  const idAjuda = ajuda ? `${id}-ajuda` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-bold">
        {rotulo}
        {obrigatorio && <span className="text-rose"> *</span>}
      </label>
      {children(id, idAjuda)}
      {ajuda && (
        <p id={idAjuda} className="text-sm text-tinta-suave">
          {ajuda}
        </p>
      )}
    </div>
  );
}

/** Campo de texto com rótulo. */
export function CampoTexto({ rotulo, ajuda, obrigatorio, ...resto }: PropsRotulo & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <ComRotulo rotulo={rotulo} ajuda={ajuda} obrigatorio={obrigatorio}>
      {(id, idAjuda) => <input id={id} aria-describedby={idAjuda} required={obrigatorio} className={ESTILO_CAMPO} {...resto} />}
    </ComRotulo>
  );
}

/** Lista de opções com rótulo. */
export function CampoSelecao({
  rotulo,
  ajuda,
  obrigatorio,
  children,
  ...resto
}: PropsRotulo & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <ComRotulo rotulo={rotulo} ajuda={ajuda} obrigatorio={obrigatorio}>
      {(id, idAjuda) => (
        <select id={id} aria-describedby={idAjuda} required={obrigatorio} className={ESTILO_CAMPO} {...resto}>
          {children}
        </select>
      )}
    </ComRotulo>
  );
}

/** Texto longo com rótulo. */
export function CampoAreaTexto({ rotulo, ajuda, ...resto }: PropsRotulo & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <ComRotulo rotulo={rotulo} ajuda={ajuda}>
      {(id, idAjuda) => <textarea id={id} aria-describedby={idAjuda} rows={3} className={ESTILO_CAMPO} {...resto} />}
    </ComRotulo>
  );
}

// ---------------------------------------------------------------------------
// Mensagens
// ---------------------------------------------------------------------------

/** Caixa de mensagem de erro ou de sucesso, anunciada por leitores de tela. */
export function Aviso({ tipo = 'erro', children }: { tipo?: 'erro' | 'sucesso'; children: ReactNode }) {
  const estilo = tipo === 'erro' ? 'bg-erro-clara text-erro' : 'bg-pistache-clara text-pistache';
  return (
    <div role={tipo === 'erro' ? 'alert' : 'status'} className={`rounded-lg px-4 py-3 text-sm ${estilo}`}>
      {children}
    </div>
  );
}

/** Indica se o cadastro está ativo ou inativo. */
export function SeloStatus({ status }: { status: Status }) {
  return status === 'ATIVO' ? (
    <span className="inline-flex items-center gap-1.5 text-sm text-pistache">
      <span className="size-2 rounded-full bg-pistache" aria-hidden />
      Ativo
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-sm text-tinta-suave">
      <span className="size-2 rounded-full border border-tinta-suave" aria-hidden />
      Inativo
    </span>
  );
}

/** Indicador de carregamento. */
export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <div className="flex items-center gap-2 py-10 text-tinta-suave" role="status">
      <Loader2 className="size-5 animate-spin" aria-hidden />
      {texto}
    </div>
  );
}

/** Lista vazia: diz o que fazer em vez de só dizer que não há nada. */
export function EstadoVazio({ titulo, texto, acao }: { titulo: string; texto: string; acao?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-linha bg-superficie px-6 py-12 text-center">
      <p className="font-titulo text-lg font-bold">{titulo}</p>
      <p className="mx-auto mt-1 max-w-md text-tinta-suave">{texto}</p>
      {acao && <div className="mt-5">{acao}</div>}
    </div>
  );
}

/** Etiqueta de preço de uma variação (elemento de destaque, ver estilos.css). */
export function Etiqueta({ nome, valor, inativa = false }: { nome: string; valor: string; inativa?: boolean }) {
  return (
    <span className={`etiqueta text-sm ${inativa ? 'etiqueta-inativa' : ''}`}>
      <span>{nome}</span>
      <span className="numeros font-bold">{valor}</span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Estrutura de página
// ---------------------------------------------------------------------------

/** Título da página, com a ação principal à direita. */
export function CabecalhoPagina({ titulo, descricao, acao }: { titulo: string; descricao?: string; acao?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-titulo text-4xl font-bold">{titulo}</h1>
        {descricao && <p className="mt-1 max-w-2xl text-tinta-suave">{descricao}</p>}
      </div>
      {acao}
    </header>
  );
}

/** Busca + "mostrar inativos", usados no topo das listas. */
export function BarraFiltros({
  busca,
  aoBuscar,
  inativos,
  aoMudarInativos,
  dica = 'Buscar por nome ou código',
  semInativos = false,
  children,
}: {
  busca: string;
  aoBuscar: (texto: string) => void;
  inativos: boolean;
  aoMudarInativos: (valor: boolean) => void;
  dica?: string;
  /** Esconde "Mostrar inativos" (listas sem status, como compras). */
  semInativos?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <div className="relative min-w-56 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tinta-suave" aria-hidden />
        <input
          type="search"
          value={busca}
          onChange={(e) => aoBuscar(e.target.value)}
          placeholder={dica}
          aria-label={dica}
          className={`${ESTILO_CAMPO} pl-9`}
        />
      </div>
      {children}
      {!semInativos && (
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={inativos}
          onChange={(e) => aoMudarInativos(e.target.checked)}
          className="size-4 accent-botao"
        />
        Mostrar inativos
      </label>
      )}
    </div>
  );
}

/** Navegação entre páginas da lista. */
export function Paginacao({
  pagina,
  limite,
  total,
  aoMudar,
}: {
  pagina: number;
  limite: number;
  total: number;
  aoMudar: (pagina: number) => void;
}) {
  const ultima = Math.max(1, Math.ceil(total / limite));
  if (total === 0) return null;
  const inicio = (pagina - 1) * limite + 1;
  const fim = Math.min(pagina * limite, total);
  return (
    <nav aria-label="Páginas" className="mt-4 flex items-center justify-between text-sm text-tinta-suave">
      <span className="numeros">
        {inicio}–{fim} de {total}
      </span>
      {ultima > 1 && (
        <div className="flex gap-2">
          <Botao variante="secundario" onClick={() => aoMudar(pagina - 1)} disabled={pagina <= 1} icone={<ChevronLeft className="size-4" />}>
            Anterior
          </Botao>
          <Botao variante="secundario" onClick={() => aoMudar(pagina + 1)} disabled={pagina >= ultima}>
            Próxima
            <ChevronRight className="size-4" />
          </Botao>
        </div>
      )}
    </nav>
  );
}

/**
 * Painel lateral para formulários: ocupa a tela no celular e a lateral
 * direita no computador. Fecha com Esc ou no X; o foco vai para o primeiro campo.
 */
export function Painel({
  aberto,
  titulo,
  aoFechar,
  children,
  largo = false,
}: {
  aberto: boolean;
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
  /** Painel mais largo, para formulários grandes (ex.: orçamento). */
  largo?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar();
    document.addEventListener('keydown', aoTeclar);
    ref.current?.querySelector<HTMLElement>('input, select, textarea')?.focus();
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [aberto, aoFechar]);

  if (!aberto) return null;
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-tinta/40" onClick={aoFechar} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className={`relative flex h-full w-full flex-col bg-fundo shadow-2xl ${largo ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
      >
        <div className="flex items-center justify-between border-b border-linha bg-superficie px-6 py-4">
          <h2 className="font-titulo text-xl font-bold">{titulo}</h2>
          <button onClick={aoFechar} className="rounded-lg p-2 hover:bg-fundo" aria-label="Fechar">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-6">{children}</div>
      </div>
    </div>
  );
}

/** Tabela responsiva: rola na horizontal em telas estreitas. */
export function Tabela({ cabecalho, children }: { cabecalho: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-linha bg-superficie">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-linha text-tinta-suave">
          <tr>
            {cabecalho.map((titulo, i) => (
              <th key={i} scope="col" className="px-4 py-3 font-bold">
                {titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-linha">{children}</tbody>
      </table>
    </div>
  );
}
