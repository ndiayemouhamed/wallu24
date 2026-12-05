import type { NomPicto } from '../ui/Icone';

/** Catégories de véhicule. Les catégories 1 (voitures) et 5 (motos, décision du 05/12/2026) ont des barèmes (T11). */
export const CATEGORIES: { numero: number; titre: string; sousTitre: string; picto: NomPicto; disponible: boolean }[] = [
  { numero: 1, titre: 'Particuliers / Tourisme', sousTitre: 'Voitures personnelles', picto: 'auto', disponible: true },
  { numero: 2, titre: 'Transport (privé) de marchandises', sousTitre: 'Camionnettes et camions', picto: 'camion', disponible: false },
  { numero: 3, titre: 'Transport (public) de marchandises', sousTitre: 'Camions de transport', picto: 'camion2', disponible: false },
  { numero: 4, titre: 'Transport (public) de voyageurs', sousTitre: 'Bus, cars, taxis', picto: 'bus', disponible: false },
  { numero: 5, titre: 'Moto (2, 3, 4 roues)', sousTitre: 'Motos, scooters, tricycles', picto: 'moto', disponible: true },
];
