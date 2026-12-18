import {
  Boxes,
  CakeSlice,
  ChartColumn,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Carrot,
  Contact,
  House,
  KeyRound,
  LogOut,
  Menu,
  ShoppingBasket,
  Tags,
  Truck,
  UserCog,
  X,
} from 'lucide-react';
import { ReactNode, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useSessao } from '../auth/sessao';
import { NOME_PERFIL } from '../utils/formatos';
import { AvisoVersaoNova } from './AvisoVersaoNova';

/**
 * Item do menu. `somenteAdmin` esconde para quem não é administrador;
 * `semEntrega` esconde para o perfil de entrega (fica para administrador e produção).
 */
interface ItemMenu {
  caminho: string;
  rotulo: string;
  icone: ReactNode;
  somenteAdmin?: boolean;
  semEntrega?: boolean;
}

/** Menu agrupado pelo jeito que a confeitaria trabalha. */
const GRUPOS: Array<{ titulo?: string; itens: ItemMenu[] }> = [
  { itens: [{ caminho: '/', rotulo: 'Início', icone: <House className="size-5" /> }] },
  {
    titulo: 'Vendas',
    itens: [
      { caminho: '/pedidos', rotulo: 'Pedidos', icone: <ClipboardCheck className="size-5" /> },
      { caminho: '/relatorios', rotulo: 'Vendas e lucro', icone: <ChartColumn className="size-5" />, somenteAdmin: true },
      { caminho: '/orcamentos', rotulo: 'Orçamentos', icone: <FileText className="size-5" />, somenteAdmin: true },
      { caminho: '/produtos', rotulo: 'Produtos', icone: <CakeSlice className="size-5" /> },
      { caminho: '/clientes', rotulo: 'Clientes', icone: <Contact className="size-5" /> },
    ],
  },
  {
    titulo: 'Produção',
    itens: [
      { caminho: '/fichas', rotulo: 'Fichas e custos', icone: <ClipboardList className="size-5" />, semEntrega: true },
      { caminho: '/ingredientes', rotulo: 'Ingredientes', icone: <Carrot className="size-5" /> },
      { caminho: '/fornecedores', rotulo: 'Fornecedores', icone: <Truck className="size-5" /> },
      { caminho: '/categorias', rotulo: 'Categorias', icone: <Tags className="size-5" /> },
    ],
  },
  {
    titulo: 'Estoque',
    itens: [
      { caminho: '/compras', rotulo: 'Compras', icone: <ShoppingBasket className="size-5" /> },
      { caminho: '/estoque', rotulo: 'Estoque', icone: <Boxes className="size-5" /> },
    ],
  },
  {
    titulo: 'Conta',
    itens: [
      { caminho: '/usuarios', rotulo: 'Usuários', icone: <UserCog className="size-5" />, somenteAdmin: true },
      { caminho: '/minha-conta', rotulo: 'Minha senha', icone: <KeyRound className="size-5" /> },
    ],
  },
];

/**
 * Logo e nome da confeitaria, usados no menu e no login.
 * O logo fica em public/logo.jpg; para trocar, substitua o arquivo.
 *
 * @param claro - Texto claro, para fundos escuros (menu)
 * @param tamanho - Diâmetro do logo em pixels
 */
export function Marca({ claro = false, tamanho = 44 }: { claro?: boolean; tamanho?: number }) {
  return (
    <span className="flex items-center gap-3">
      <img
        src="/logo.jpg"
        alt=""
        width={tamanho}
        height={tamanho}
        className="shrink-0 rounded-full"
        style={{ width: tamanho, height: tamanho }}
      />
      <span className={`leading-tight ${claro ? 'text-creme' : 'text-tinta'}`}>
        <span className="block font-titulo text-xl font-bold">Deborah Longo</span>
        <span className={`block text-sm ${claro ? 'text-creme/70' : 'text-tinta-suave'}`}>Confeitaria</span>
      </span>
    </span>
  );
}

/** Conteúdo do menu (o mesmo no computador e no celular). */
function ConteudoMenu() {
  const { usuario, sair } = useSessao();
  const ehAdmin = usuario?.perfil === 'ADMINISTRADOR';

  return (
    <div className="flex h-full flex-col">
      <div className="px-6 pb-6 pt-7">
        <Marca claro />
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3" aria-label="Menu principal">
        {GRUPOS.map((grupo, i) => {
          const itens = grupo.itens.filter((item) => (!item.somenteAdmin || ehAdmin) && (!item.semEntrega || usuario?.perfil !== 'ENTREGA'));
          if (itens.length === 0) return null;
          return (
            <div key={i}>
              {grupo.titulo && <p className="mb-1 px-3 text-sm text-fundo/50">{grupo.titulo}</p>}
              <ul className="space-y-0.5">
                {itens.map((item) => (
                  <li key={item.caminho}>
                    <NavLink
                      to={item.caminho}
                      end={item.caminho === '/'}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors ${
                          isActive ? 'bg-rose text-tinta font-bold' : 'text-fundo/85 hover:bg-white/10'
                        }`
                      }
                    >
                      {item.icone}
                      {item.rotulo}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="border-t border-white/10 px-6 py-5">
        <p className="font-bold text-fundo">{usuario?.nome}</p>
        <p className="text-sm text-fundo/60">{usuario ? NOME_PERFIL[usuario.perfil] : ''}</p>
        <button onClick={sair} className="mt-3 flex items-center gap-2 text-sm text-fundo/85 hover:text-fundo">
          <LogOut className="size-4" />
          Sair
        </button>
      </div>
    </div>
  );
}

/**
 * Estrutura das telas internas: menu fixo à esquerda no computador e
 * menu que abre por cima no celular.
 */
export function Layout() {
  const [menuAberto, setMenuAberto] = useState(false);
  const local = useLocation();

  // Fecha o menu do celular ao trocar de tela.
  useEffect(() => setMenuAberto(false), [local.pathname]);

  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-64 shrink-0 bg-tinta lg:block">
        <div className="sticky top-0 h-screen">
          <ConteudoMenu />
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between bg-tinta px-4 py-3 lg:hidden">
        <Marca claro tamanho={36} />
        <button onClick={() => setMenuAberto(true)} className="rounded-lg p-2 text-fundo" aria-label="Abrir menu">
          <Menu className="size-6" />
        </button>
      </header>

      {menuAberto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-tinta/50" onClick={() => setMenuAberto(false)} aria-hidden />
          <div className="relative h-full w-72 bg-tinta">
            <button
              onClick={() => setMenuAberto(false)}
              className="absolute right-3 top-6 rounded-lg p-2 text-fundo"
              aria-label="Fechar menu"
            >
              <X className="size-5" />
            </button>
            <ConteudoMenu />
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8">
        <Outlet />
      </main>
      <AvisoVersaoNova />
    </div>
  );
}
