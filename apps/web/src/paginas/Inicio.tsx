import { useQuery } from '@tanstack/react-query';
import { CakeSlice, Carrot, Contact, Truck } from 'lucide-react';
import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/cliente-http';
import type { Paginado } from '../api/tipos';
import { useSessao } from '../auth/sessao';

/** Conta quantos cadastros ativos existem num recurso (pede só 1 item). */
function useTotal(recurso: string) {
  return useQuery({
    queryKey: [recurso, 'total'],
    queryFn: () => api<Paginado<unknown>>(`${recurso}?limite=1`).then((r) => r.total),
  });
}

function Atalho({ para, icone, rotulo, total, texto }: { para: string; icone: ReactNode; rotulo: string; total?: number; texto: string }) {
  return (
    <Link
      to={para}
      className="group flex items-start gap-4 rounded-xl border border-linha bg-superficie p-5 hover:border-amora"
    >
      <span className="rounded-lg bg-amora-clara p-2.5 text-amora">{icone}</span>
      <span>
        <span className="flex items-baseline gap-2">
          <span className="font-titulo text-lg font-bold group-hover:text-amora">{rotulo}</span>
          {total !== undefined && <span className="numeros text-ameixa-suave">{total}</span>}
        </span>
        <span className="block text-sm text-ameixa-suave">{texto}</span>
      </span>
    </Link>
  );
}

/**
 * Tela inicial: atalhos para os cadastros com a quantidade de cada um.
 * O painel com vendas, lucro e alertas chega na Fase 6.
 */
export function Inicio() {
  const { usuario } = useSessao();
  const produtos = useTotal('/produtos');
  const clientes = useTotal('/clientes');
  const ingredientes = useTotal('/ingredientes');
  const fornecedores = useTotal('/fornecedores');
  const primeiroNome = usuario?.nome.split(' ')[0];

  const semNada = [produtos, ingredientes].every((c) => c.data === 0);

  return (
    <div>
      <h1 className="font-titulo text-3xl font-bold tracking-tight">Olá, {primeiroNome}.</h1>
      <p className="mt-1 text-ameixa-suave">
        {semNada
          ? 'Comece cadastrando as categorias, depois os ingredientes e os produtos que você vende.'
          : 'Escolha o que quer ver ou cadastrar.'}
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <Atalho para="/produtos" icone={<CakeSlice className="size-6" />} rotulo="Produtos" total={produtos.data} texto="O que a confeitaria vende, com os preços de cada tamanho." />
        <Atalho para="/clientes" icone={<Contact className="size-6" />} rotulo="Clientes" total={clientes.data} texto="Contatos e endereços para orçamentos e entregas." />
        <Atalho para="/ingredientes" icone={<Carrot className="size-6" />} rotulo="Ingredientes" total={ingredientes.data} texto="Insumos e embalagens, com unidade de compra e de uso." />
        <Atalho para="/fornecedores" icone={<Truck className="size-6" />} rotulo="Fornecedores" total={fornecedores.data} texto="De quem você compra os ingredientes." />
      </div>
    </div>
  );
}
