import type { Orcamento } from '../api/tipos';
import { dataDoDia, dataHora, moeda, NOME_PAGAMENTO, NOME_PERSONALIZACAO, quantidade, telefone } from '../utils/formatos';
import { urlFotoProduto } from '../componentes/FotoProduto';
import modelo from './modelo-orcamento.html?raw';
import { DadosModelo, preencherModelo } from './preencher-modelo';

/**
 * PDF do orçamento (Seções 33 e 34).
 *
 * 1. carrega o modelo (modelo-orcamento.html, dentro do projeto);
 * 2. preenche com os dados do orçamento;
 * 3. desenha a página num quadro invisível e converte em PDF A4;
 * 4. devolve um arquivo "Nome do Cliente - ORC-000125.pdf" para ver, baixar ou enviar.
 *
 * Tudo roda no navegador: o servidor gratuito não precisa de um Chrome.
 */

/** Dados que o modelo recebe (os nomes são os campos {{...}} do HTML). */
export function dadosDoModelo(o: Orcamento, enderecoLogo: string): DadosModelo {
  const temEntrega = Boolean(o.entrega_data || o.entrega_endereco);
  const temDesconto = Number(o.desconto_calculado) > 0;
  return {
    logo: enderecoLogo,
    numero: o.numero,
    dataCriacao: dataHora(o.data_criacao),
    validade: dataHora(o.data_validade),
    clienteNome: o.cliente.nome,
    clienteTelefone: o.cliente.whatsapp || o.cliente.telefone ? telefone(o.cliente.whatsapp || o.cliente.telefone) : '',
    clienteEndereco: temEntrega ? '' : (o.cliente.endereco ?? ''),
    itens: o.itens.map((item) => ({
      imagem: urlFotoProduto(item.variacao.produto) ?? '',
      produto: item.variacao.produto.nome,
      variacao: item.variacao.nome,
      quantidade: quantidade(item.quantidade),
      precoUnitario: moeda(item.preco_unitario),
      totalItem: moeda(item.total_item),
      personalizacoes: item.personalizacoes.map((p) => ({
        tipo: NOME_PERSONALIZACAO[p.tipo],
        descricao: p.descricao,
        valor: Number(p.valor_adicional) > 0 ? `(+ ${moeda(p.valor_adicional)})` : '',
      })),
    })),
    subtotal: moeda(o.subtotal),
    temDesconto,
    desconto: moeda(o.desconto_calculado),
    descontoTexto: o.desconto_tipo === 'PERCENTUAL' ? `(${Number(o.desconto_valor).toLocaleString('pt-BR')}%)` : '',
    temValorEntrega: Number(o.entrega_valor) > 0,
    entregaValor: moeda(o.entrega_valor),
    total: moeda(o.total),
    temEntrega,
    entregaData: o.entrega_data ? dataDoDia(o.entrega_data) : 'Data a combinar',
    entregaHorario: o.entrega_horario ? `às ${o.entrega_horario}` : '',
    entregaEndereco: o.entrega_endereco ?? '',
    entregaObservacoes: o.entrega_observacoes ?? '',
    temPagamento: Boolean(o.forma_pagamento),
    formaPagamento: o.forma_pagamento ? NOME_PAGAMENTO[o.forma_pagamento] : '',
    temObservacoes: Boolean(o.observacoes),
    observacoes: o.observacoes ?? '',
  };
}

/**
 * Nome do arquivo do PDF: nome do cliente + número do orçamento.
 * Tira os caracteres que o Windows/celular não aceitam em nome de arquivo.
 * O número fica no nome para dois orçamentos do mesmo cliente não se confundirem.
 *
 * @example nomeArquivoPdf('Joana Prado', 'ORC-000041') // => 'Joana Prado - ORC-000041.pdf'
 */
export function nomeArquivoPdf(cliente: string, numero: string): string {
  const nome = cliente.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  return nome ? `${nome} - ${numero}.pdf` : `${numero}.pdf`;
}

/** Espera imagens e fontes do quadro carregarem (com limite, para nunca travar). */
async function esperarCarregar(documento: Document) {
  const imagens = Array.from(documento.images).map((img) =>
    img.complete ? Promise.resolve() : new Promise<void>((pronto) => { img.onload = img.onerror = () => pronto(); }),
  );
  const limite = new Promise<void>((pronto) => setTimeout(pronto, 4000));
  await Promise.race([Promise.all([...imagens, documento.fonts?.ready]), limite]);
}

/**
 * Gera o PDF do orçamento.
 * @returns arquivo pronto para compartilhar/baixar (ex.: "Joana Prado - ORC-000125.pdf")
 */
export async function gerarPdfOrcamento(orcamento: Orcamento): Promise<File> {
  // Bibliotecas carregadas só quando alguém gera um PDF (deixa o site leve).
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas')]);

  const html = preencherModelo(modelo, dadosDoModelo(orcamento, `${window.location.origin}/logo.jpg`));
  const quadro = document.createElement('iframe');
  quadro.setAttribute('aria-hidden', 'true');
  quadro.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;';
  document.body.appendChild(quadro);

  try {
    const doc = quadro.contentDocument!;
    doc.open();
    doc.write(html);
    doc.close();
    await esperarCarregar(doc);

    const tela = await html2canvas(doc.body, { scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: 794 });

    // Corta a imagem em páginas A4 (210 × 297 mm) se o orçamento for longo.
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    // Sobras pequenas (arredondamento da conversão) não viram uma página em branco.
    const alturaPaginaPx = Math.floor((tela.width * 297) / 210);
    const sobraIgnorada = alturaPaginaPx * 0.02;
    for (let topo = 0, pagina = 0; tela.height - topo > (pagina === 0 ? 0 : sobraIgnorada); topo += alturaPaginaPx, pagina++) {
      const altura = Math.min(alturaPaginaPx, tela.height - topo);
      const fatia = document.createElement('canvas');
      fatia.width = tela.width;
      fatia.height = altura;
      fatia.getContext('2d')!.drawImage(tela, 0, topo, tela.width, altura, 0, 0, tela.width, altura);
      if (pagina > 0) pdf.addPage();
      pdf.addImage(fatia.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, (altura * 210) / tela.width);
    }
    // O título do PDF é o nome do arquivo sem ".pdf": quem salva pelo visualizador
    // (botão "Ver") recebe o mesmo nome do botão "Baixar".
    const nome = nomeArquivoPdf(orcamento.cliente.nome, orcamento.numero);
    pdf.setProperties({ title: nome.replace(/\.pdf$/, ''), author: 'Deborah Longo Confeitaria' });
    return new File([pdf.output('blob')], nome, { type: 'application/pdf' });
  } finally {
    quadro.remove();
  }
}

/** Mensagem que acompanha o PDF no WhatsApp. */
export function mensagemWhatsApp(o: Orcamento): string {
  const primeiroNome = o.cliente.nome.split(' ')[0];
  return `Olá, ${primeiroNome}! Segue o orçamento ${o.numero} da Deborah Longo Confeitaria, no valor de ${moeda(o.total)}, válido até ${dataHora(o.data_validade)}.`;
}

/**
 * Endereço da conversa com o cliente no WhatsApp (wa.me), com a mensagem pronta.
 * Usa o WhatsApp do cadastro; sem ele, o telefone; sem nenhum, abre para escolher o contato.
 */
export function linkWhatsApp(o: Orcamento): string {
  const numero = o.cliente.whatsapp || o.cliente.telefone;
  const destino = numero ? `55${numero}` : '';
  return `https://wa.me/${destino}?text=${encodeURIComponent(mensagemWhatsApp(o))}`;
}

/** O aparelho consegue mandar o arquivo direto para outro app (celular)? */
export function podeCompartilharArquivo(arquivo: File): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [arquivo] });
}

/** Baixa o arquivo no aparelho. */
export function baixarArquivo(arquivo: File) {
  const url = URL.createObjectURL(arquivo);
  const link = document.createElement('a');
  link.href = url;
  link.download = arquivo.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
