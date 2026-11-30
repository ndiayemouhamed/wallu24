import { formaterNumero, versE164 } from '../session/telephone';

it('convertit les numéros sénégalais en E.164', () => {
  expect(versE164('77 412 08 15')).toBe('+221774120815');
  expect(versE164('+221 77 412 08 15')).toBe('+221774120815');
  expect(versE164('00221774120815')).toBe('+221774120815');
  expect(versE164('33 800 00 00')).toBe('+221338000000');
  expect(versE164('12 345')).toBeNull();
  expect(versE164('87 412 08 15')).toBeNull();
  expect(formaterNumero('774120815')).toBe('77 412 08 15');
});
