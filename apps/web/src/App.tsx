import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useSessao } from './auth/sessao';
import { Layout } from './componentes/Layout';
import { Carregando } from './componentes/ui';
import { Categorias } from './paginas/Categorias';
import { Clientes } from './paginas/Clientes';
import { Compras } from './paginas/Compras';
import { Estoque } from './paginas/Estoque';
import { Fichas } from './paginas/Fichas';
import { Orcamentos } from './paginas/Orcamentos';
import { Pedidos } from './paginas/Pedidos';
import { Relatorios } from './paginas/Relatorios';
import { Fornecedores } from './paginas/Fornecedores';
import { Inicio } from './paginas/Inicio';
import { Ingredientes } from './paginas/Ingredientes';
import { Login } from './paginas/Login';
import { MinhaConta } from './paginas/MinhaConta';
import { Produtos } from './paginas/Produtos';
import { Usuarios } from './paginas/Usuarios';

/**
 * Rotas das telas. Sem login, qualquer endereço leva para /entrar.
 * Para adicionar uma tela: crie em src/paginas e registre aqui e no menu (Layout.tsx).
 */
export function App() {
  const { usuario, carregando } = useSessao();

  if (carregando) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Carregando texto="Abrindo o sistema…" />
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/entrar" element={<Login />} />
        {usuario ? (
          <Route element={<Layout />}>
            <Route index element={<Inicio />} />
            <Route path="pedidos" element={<Pedidos />} />
            <Route path="relatorios" element={<Relatorios />} />
            <Route path="orcamentos" element={<Orcamentos />} />
            <Route path="produtos" element={<Produtos />} />
            <Route path="clientes" element={<Clientes />} />
            <Route path="ingredientes" element={<Ingredientes />} />
            <Route path="fornecedores" element={<Fornecedores />} />
            <Route path="categorias" element={<Categorias />} />
            <Route path="fichas" element={<Fichas />} />
            <Route path="compras" element={<Compras />} />
            <Route path="estoque" element={<Estoque />} />
            <Route path="usuarios" element={<Usuarios />} />
            <Route path="minha-conta" element={<MinhaConta />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        ) : (
          <Route path="*" element={<Navigate to="/entrar" replace />} />
        )}
      </Routes>
    </BrowserRouter>
  );
}
