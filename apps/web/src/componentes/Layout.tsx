import {
  CakeSlice,
  Carrot,
  Contact,
  House,
  KeyRound,
  LogOut,
  Menu,
  Tags,
  Truck,
  UserCog,
  X,
} from 'lucide-react';
import { ReactNode, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useSessao } from '../auth/sessao';
import { NOME_PERFIL } from '../utils/formatos';

/** Item do menu. `somenteAdmin` esconde para quem não é administrador. */
interface ItemMenu {
  caminho: string;
  rotulo: string;
  icone: ReactNode;
  somenteAdmin?: boolean;
}

/** Menu agrupado pelo jeito que a confeitaria trabalha. */
const GRUPOS: Array<{ titulo?: string; itens: ItemMenu[] }> = [
  { itens: [{ caminho: '/', rotulo: 'Início', icone: <House className="size-5" /> }] },
  {
    titulo: 'Vendas',
    itens: [
      { caminho: '/produtos', rotulo: 'Produtos', icone: <CakeSlice className="size-5" /> },
      { caminho: '/clientes', rotulo: 'Clientes', icone: <Contact className="size-5" /> },
    ],
  },
  {
    titulo: 'Produção',
    itens: [
      { caminho: '/ingredientes', rotulo: 'Ingredientes', icone: <Carrot className="size-5" /> },
      { caminho: '/fornecedores', rotulo: 'Fornecedores', icone: <Truck className="size-5" /> },
      { caminho: '/categorias', rotulo: 'Categorias', icone: <Tags className="size-5" /> },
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

/** Nome do sistema, usado no menu e no login. */
export function Marca({ claro = false }: { claro?: boolean }) {
  return (
    <span className={`font-titulo text-2xl font-bold tracking-tight ${claro ? 'text-glace' : 'text-ameixa'}`}>
      Confeitaria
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
          const itens = grupo.itens.filter((item) => !item.somenteAdmin || ehAdmin);
          if (itens.length === 0) return null;
          return (
            <div key={i}>
              {grupo.titulo && <p className="mb-1 px-3 text-sm text-glace/50">{grupo.titulo}</p>}
              <ul className="space-y-0.5">
                {itens.map((item) => (
                  <li key={item.caminho}>
                    <NavLink
                      to={item.caminho}
                      end={item.caminho === '/'}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors ${
                          isActive ? 'bg-glace text-ameixa font-bold' : 'text-glace/85 hover:bg-white/10'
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
        <p className="font-bold text-glace">{usuario?.nome}</p>
        <p className="text-sm text-glace/60">{usuario ? NOME_PERFIL[usuario.perfil] : ''}</p>
        <button onClick={sair} className="mt-3 flex items-center gap-2 text-sm text-glace/85 hover:text-glace">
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
      <aside className="hidden w-64 shrink-0 bg-ameixa lg:block">
        <div className="sticky top-0 h-screen">
          <ConteudoMenu />
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between bg-ameixa px-4 py-3 lg:hidden">
        <Marca claro />
        <button onClick={() => setMenuAberto(true)} className="rounded-lg p-2 text-glace" aria-label="Abrir menu">
          <Menu className="size-6" />
        </button>
      </header>

      {menuAberto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ameixa/50" onClick={() => setMenuAberto(false)} aria-hidden />
          <div className="relative h-full w-72 bg-ameixa">
            <button
              onClick={() => setMenuAberto(false)}
              className="absolute right-3 top-6 rounded-lg p-2 text-glace"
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
    </div>
  );
}
