import { useQueryClient } from '@tanstack/react-query';
import { CakeSlice, ImagePlus, Trash2 } from 'lucide-react';
import { ChangeEvent, useRef, useState } from 'react';
import { api, ErroApi, URL_API } from '../api/cliente-http';
import type { Produto } from '../api/tipos';
import { Aviso, Botao } from './ui';

/**
 * Fotos dos produtos: miniatura nas listas e envio/troca no cadastro.
 *
 * A foto fica no banco (tabela produto_imagem) e é servida por
 * GET /produtos/:id/imagem. O "?v=" com a data da foto faz o navegador
 * buscar a nova quando ela muda, e usar o cache nas outras vezes.
 */

/** Endereço da foto do produto, ou null se não tiver. */
export function urlFotoProduto(produto: { id: string; imagem?: { atualizado_em: string } | null }): string | null {
  if (!produto.imagem) return null;
  return `${URL_API}/produtos/${produto.id}/imagem?v=${new Date(produto.imagem.atualizado_em).getTime()}`;
}

/** Miniatura quadrada; sem foto, mostra um ícone de bolo. */
export function FotoProduto({ produto, tamanho = 'size-16' }: { produto: { id: string; nome: string; imagem?: { atualizado_em: string } | null }; tamanho?: string }) {
  const url = urlFotoProduto(produto);
  const [falhou, setFalhou] = useState(false);
  if (!url || falhou) {
    return (
      <span className={`${tamanho} flex shrink-0 items-center justify-center rounded-xl bg-rose-claro text-rose`} aria-hidden>
        <CakeSlice className="size-1/2" />
      </span>
    );
  }
  // crossOrigin: carrega sempre em modo CORS, para o cache servir também ao gerador de PDF.
  return <img src={url} alt={produto.nome} loading="lazy" crossOrigin="anonymous" onError={() => setFalhou(true)} className={`${tamanho} shrink-0 rounded-xl object-cover`} />;
}

/** Lado maior da foto guardada: boa para tela e PDF, leve para o banco (≈ 50–120 KB). */
const LADO_MAXIMO = 900;

/**
 * Reduz a foto no navegador antes de enviar (foto de celular tem vários MB).
 * Converte para JPEG; recorta nada, só diminui.
 */
export async function reduzirFoto(arquivo: File): Promise<string> {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(bitmap.width, bitmap.height));
  const tela = document.createElement('canvas');
  tela.width = Math.round(bitmap.width * escala);
  tela.height = Math.round(bitmap.height * escala);
  const ctx = tela.getContext('2d')!;
  ctx.fillStyle = '#ffffff'; // PNG com fundo transparente vira fundo branco
  ctx.fillRect(0, 0, tela.width, tela.height);
  ctx.drawImage(bitmap, 0, 0, tela.width, tela.height);
  bitmap.close();
  return tela.toDataURL('image/jpeg', 0.85);
}

/** Seção "Foto" do cadastro do produto: enviar, trocar ou remover. */
export function SecaoFotoProduto({ produto }: { produto: Produto }) {
  const cliente = useQueryClient();
  const entrada = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  async function executar(acao: () => Promise<unknown>) {
    setErro('');
    setOcupado(true);
    try {
      await acao();
      await cliente.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('/produtos') });
    } catch (e) {
      setErro(e instanceof ErroApi ? e.textoCompleto : 'Não foi possível usar esta foto. Tente outra.');
    } finally {
      setOcupado(false);
    }
  }

  function aoEscolher(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    void executar(async () => {
      const imagem = await reduzirFoto(arquivo);
      await api(`/produtos/${produto.id}/imagem`, { metodo: 'PUT', corpo: { imagem } });
    });
  }

  return (
    <section>
      <h3 className="mb-3 font-titulo text-lg font-bold">Foto</h3>
      {erro && <div className="mb-3"><Aviso>{erro}</Aviso></div>}
      <div className="flex items-center gap-4">
        <FotoProduto produto={produto} tamanho="size-28" />
        <div className="flex flex-col items-start gap-2">
          <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={aoEscolher} />
          <Botao variante="secundario" icone={<ImagePlus className="size-4" />} carregando={ocupado} onClick={() => entrada.current?.click()}>
            {produto.imagem ? 'Trocar foto' : 'Escolher foto'}
          </Botao>
          {produto.imagem && (
            <Botao
              variante="discreto"
              icone={<Trash2 className="size-4" />}
              disabled={ocupado}
              onClick={() => executar(() => api(`/produtos/${produto.id}/imagem`, { metodo: 'DELETE' }))}
            >
              Remover foto
            </Botao>
          )}
          <p className="text-sm text-tinta-suave">JPG, PNG ou WebP. A foto é reduzida automaticamente.</p>
        </div>
      </div>
    </section>
  );
}
