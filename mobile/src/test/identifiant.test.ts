import {
  chassisValide, erreurIdentifiant, formaterChassis, formaterPlaque, immatriculationValide, normaliserImmatriculation, plaqueValide, typeIdentifiant,
} from '../souscription/outils';

describe('plaque « DK 1234 AB »', () => {
  it('se met en forme pendant la frappe', () => {
    expect(formaterPlaque('d')).toBe('D');
    expect(formaterPlaque('dk')).toBe('DK');
    expect(formaterPlaque('dk1')).toBe('DK 1');
    expect(formaterPlaque('dk1234a')).toBe('DK 1234 A');
    expect(formaterPlaque('dk-1234-ab')).toBe('DK 1234 AB');
    expect(formaterPlaque('DK 1234 ABC')).toBe('DK 1234 AB');
    // Un caractère au mauvais endroit est ignoré.
    expect(formaterPlaque('1dk')).toBe('DK');
    expect(formaterPlaque('dka12')).toBe('DK 12');
  });
  it("n'accepte que 2 lettres, 4 chiffres, 2 lettres", () => {
    expect(plaqueValide('DK 1234 AB')).toBe(true);
    for (const p of ['DK-1234-AB', 'DK1234AB', 'DK 123 AB', 'D 1234 AB', 'DK 1234 A']) expect(plaqueValide(p)).toBe(false);
  });
  it("normalise l'ancien format avec tirets", () => {
    expect(normaliserImmatriculation('dk-4821-bc')).toBe('DK 4821 BC');
    expect(immatriculationValide('DK-4821-BC')).toBe(true);
    expect(immatriculationValide('DK-482-BC')).toBe(false);
  });
});

describe('numéro de châssis', () => {
  it('17 caractères, sans I, O ni Q', () => {
    expect(formaterChassis('vf1 rfb00x-12345678 99')).toBe('VF1RFB00X12345678');
    expect(chassisValide('VF1RFB00X12345678')).toBe(true);
    expect(chassisValide('VF1RFB00X1234567')).toBe(false);
    expect(chassisValide('VF1RFB00O12345678')).toBe(false);
    expect(immatriculationValide('VF1RFB00X12345678')).toBe(true);
  });
  it('reconnaît le type et explique la saisie à corriger', () => {
    expect(typeIdentifiant('VF1RFB00X12345678')).toBe('chassis');
    expect(typeIdentifiant('DK-4821-BC')).toBe('plaque');
    expect(typeIdentifiant('')).toBe('plaque');
    expect(erreurIdentifiant('chassis', 'VF1RFB00O12345678')).toMatch(/I, O ou Q/);
    expect(erreurIdentifiant('chassis', 'VF1')).toMatch(/3 saisis/);
    expect(erreurIdentifiant('plaque', 'DK')).toMatch(/DK 1234 AB/);
  });
});
