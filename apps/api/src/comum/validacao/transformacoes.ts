/**
 * Transformações aplicadas aos dados de entrada antes da validação (DTOs).
 * Usadas com o decorator @Transform do class-transformer.
 */

type ParametroTransform = { value: unknown };

/**
 * Remove espaços das pontas; texto vazio vira undefined (campo "não informado").
 * @example aparar({ value: '  Maria ' }) // => 'Maria'
 */
export const aparar = ({ value }: ParametroTransform): unknown => {
  if (typeof value !== 'string') return value;
  const texto = value.trim();
  return texto === '' ? undefined : texto;
};

/**
 * Remove espaços e converte para minúsculas (usado em e-mails).
 * @example minusculo({ value: ' Ana@X.com ' }) // => 'ana@x.com'
 */
export const minusculo = ({ value }: ParametroTransform): unknown => {
  const texto = aparar({ value });
  return typeof texto === 'string' ? texto.toLowerCase() : texto;
};

/**
 * Mantém só os dígitos de um telefone; vazio vira undefined.
 * @example somenteDigitos({ value: '(11) 98765-4321' }) // => '11987654321'
 */
export const somenteDigitos = ({ value }: ParametroTransform): unknown => {
  if (typeof value !== 'string') return value;
  const digitos = value.replace(/\D/g, '');
  return digitos === '' ? undefined : digitos;
};

/**
 * Converte "true"/"false" vindos da URL (query string) em booleano.
 * @example paraBooleano({ value: 'true' }) // => true
 */
export const paraBooleano = ({ value }: ParametroTransform): unknown => {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return value;
};
