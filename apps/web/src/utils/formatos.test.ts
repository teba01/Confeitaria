import { describe, expect, it } from 'vitest';
import { montarErro, montarQuery } from '../api/cliente-http';
import { custo, dataDoDia, dataParaApi, tituloDoDia, hojeParaCampo, lerNumero, moeda, paraCampo, quantidade, telefone } from './formatos';

/** Testes da formatação e da comunicação com a API (sem rede). */
describe('formatos', () => {
  it('formata reais no padrão brasileiro', () => {
    expect(moeda('90.5').replace(/\s/g, ' ')).toBe('R$ 90,50');
  });

  it('formata custo unitário com até 4 casas', () => {
    expect(custo('0.036').replace(/\s/g, ' ')).toBe('R$ 0,036');
    expect(custo('0.8').replace(/\s/g, ' ')).toBe('R$ 0,80');
  });

  it('envia data de hoje como "agora" e outros dias ao meio-dia local', () => {
    expect(dataParaApi(hojeParaCampo())).toBeUndefined();
    expect(new Date(dataParaApi('2026-12-01')!).getDate()).toBe(1);
  });

  it('formata quantidades sem zeros sobrando', () => {
    expect(quantidade('1000.0000')).toBe('1.000');
    expect(quantidade('0.5')).toBe('0,5');
  });

  it('formata telefone fixo e celular', () => {
    expect(telefone('11987654321')).toBe('(11) 98765-4321');
    expect(telefone('1133334444')).toBe('(11) 3333-4444');
    expect(telefone(null)).toBe('');
  });

  it('entende números digitados com vírgula', () => {
    expect(lerNumero('90,50')).toBe(90.5);
    expect(lerNumero('1.234,56')).toBe(1234.56);
    expect(lerNumero('30')).toBe(30);
    expect(lerNumero('')).toBeUndefined();
    expect(lerNumero('abc')).toBeUndefined();
  });

  it('entende "1.000" como mil e "1.5" como um e meio', () => {
    expect(lerNumero('1.000')).toBe(1000);
    expect(lerNumero('12.000.000')).toBe(12000000);
    expect(lerNumero('1.5')).toBe(1.5);
  });

  it('prepara valores da API para os campos do formulário', () => {
    expect(paraCampo('1000.5000')).toBe('1000,5');
    expect(paraCampo('30')).toBe('30');
  });
});

describe('cliente da API', () => {
  it('usa a mensagem em português da API', () => {
    const erro = montarErro(409, { mensagem: 'Já existe um cliente.', detalhes: [] });
    expect(erro.status).toBe(409);
    expect(erro.message).toBe('Já existe um cliente.');
  });

  it('junta os detalhes de validação na mensagem completa', () => {
    const erro = montarErro(400, { mensagem: 'Dados inválidos.', detalhes: ['Informe o nome.'] });
    expect(erro.textoCompleto).toBe('Dados inválidos. Informe o nome.');
  });

  it('explica a falta de conexão', () => {
    expect(montarErro(0, null).message).toContain('Sem conexão');
  });

  it('monta a busca ignorando campos vazios', () => {
    expect(montarQuery({ busca: 'ana maria', pagina: 2, idCategoria: '', inativos: false })).toBe(
      '?busca=ana%20maria&pagina=2&inativos=false',
    );
    expect(montarQuery({})).toBe('');
  });
});

describe('dataDoDia', () => {
  it('não muda o dia por causa do fuso', () => {
    expect(dataDoDia('2026-12-24T00:00:00.000Z')).toBe('24/12/2026');
  });
});

describe('lerNumero com valores em reais', () => {
  it('aceita 20,00, 1.250,00 e R$ 20,00', () => {
    expect(lerNumero('20,00')).toBe(20);
    expect(lerNumero('1.250,00')).toBe(1250);
    expect(lerNumero('R$ 20,00')).toBe(20);
    expect(lerNumero('R$ ')).toBeUndefined();
  });
});

describe('tituloDoDia', () => {
  it('hoje, amanhã e outros dias', () => {
    expect(tituloDoDia('2026-12-18', '2026-12-18')).toMatch(/^Hoje · sexta-feira, 18\/12$/);
    expect(tituloDoDia('2026-12-19', '2026-12-18')).toMatch(/^Amanhã · sábado, 19\/12$/);
    expect(tituloDoDia('2026-12-24', '2026-12-18')).toBe('Quinta-feira, 24/12');
  });
});
