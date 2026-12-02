import {
  chassisValide, erreurIdentifiant, identifiantRepris, formaterChassis, formaterPlaque, immatriculationValide, normaliserImmatriculation, plaqueValide, typeIdentifiant,
} from '../souscription/outils';

describe('plaque « AB 123 YZ » ou « DK 1234 AB »', () => {
  it('se met en forme pendant la frappe', () => {
    expect(formaterPlaque('d')).toBe('D');
    expect(formaterPlaque('dk')).toBe('DK');
    expect(formaterPlaque('dk1')).toBe('DK 1');
    expect(formaterPlaque('dk123a')).toBe('DK 123 A');
    expect(formaterPlaque('dk-123-ab')).toBe('DK 123 AB');
    expect(formaterPlaque('DK 123 ABC')).toBe('DK 123 AB');
    // Un caractère au mauvais endroit est ignoré.
    expect(formaterPlaque('1dk')).toBe('DK');
    expect(formaterPlaque('dka12')).toBe('DK 12');
    expect(formaterPlaque('dk1234ab')).toBe('DK 1234 AB');
    expect(formaterPlaque('ab123yz')).toBe('AB 123 YZ');
    expect(formaterPlaque('dk12345ab')).toBe('DK 1234 AB');
  });
  it('accepte le nouveau format (3 chiffres) et l\'ancien (4 chiffres)', () => {
    for (const p of ['AB 123 YZ', 'DK 123 AB', 'DK 1234 AB', 'KL 0042 BC']) expect(plaqueValide(p)).toBe(true);
    for (const p of ['DK-123-AB', 'DK123AB', 'DK 12 AB', 'DK 12345 AB', 'D 123 AB', 'DK 123 A']) expect(plaqueValide(p)).toBe(false);
  });
  it("normalise l'ancien format avec tirets", () => {
    expect(normaliserImmatriculation('dk-482-bc')).toBe('DK 482 BC');
    expect(immatriculationValide('DK-482-BC')).toBe(true);
    expect(normaliserImmatriculation('dk-4821-bc')).toBe('DK 4821 BC');
    expect(immatriculationValide('DK-4821-BC')).toBe(true);
    expect(immatriculationValide('DK-48210-BC')).toBe(false);
  });
  it("vide une ancienne plaque qui n'entre plus dans le format (à ressaisir)", () => {
    expect(identifiantRepris('DK-482-BC')).toBe('DK 482 BC');
    expect(identifiantRepris('DK-4821-BC')).toBe('DK 4821 BC');
    expect(identifiantRepris('DK-48-BC')).toBe('');
    expect(identifiantRepris('VF1RFB00X12345678')).toBe('VF1RFB00X12345678');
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
    expect(typeIdentifiant('DK-482-BC')).toBe('plaque');
    expect(typeIdentifiant('')).toBe('plaque');
    expect(erreurIdentifiant('chassis', 'VF1RFB00O12345678')).toMatch(/I, O ou Q/);
    expect(erreurIdentifiant('chassis', 'VF1')).toMatch(/3 saisis/);
    expect(erreurIdentifiant('plaque', 'DK')).toMatch(/AB 123 YZ ou DK 1234 AB/);
  });
});
