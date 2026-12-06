import { useEffect, useState } from 'react';
import { appeler } from '../api/client';
import { useApi } from '../api/ContexteApi';
import type { components } from '../api/schema';
import type { NomPicto } from '../ui/Icone';

export type Categorie = { numero: number; titre: string; sousTitre: string; picto: NomPicto; disponible: boolean };
type CategorieApi = components['schemas']['CategorieVehicule'];

const PICTOS: Record<number, NomPicto> = { 1: 'auto', 2: 'camion', 3: 'camion2', 4: 'bus', 5: 'moto' };

/**
 * Catégories de véhicule. Titre, sous-titre et activation se règlent au back office (catalogue
 * générique) et arrivent par GET /simulations/auto/categories ; cette liste ne sert que si l'API
 * ne répond pas (hors ligne). Les catégories 1 (voitures) et 5 (motos) ont des barèmes (T11).
 */
export const CATEGORIES: Categorie[] = [
  { numero: 1, titre: 'Automobile', sousTitre: 'Particulier, tourisme, professionnel', picto: 'auto', disponible: true },
  { numero: 2, titre: 'Transport (privé) de marchandises', sousTitre: 'Camionnettes et camions', picto: 'camion', disponible: false },
  { numero: 3, titre: 'Transport (public) de marchandises', sousTitre: 'Camions de transport', picto: 'camion2', disponible: false },
  { numero: 4, titre: 'Transport (public) de voyageurs', sousTitre: 'Bus, cars, taxis', picto: 'bus', disponible: false },
  { numero: 5, titre: 'Moto (2, 3, 4 roues)', sousTitre: 'Motos, scooters, tricycles', picto: 'moto', disponible: true },
];

/** Catégories reçues de l'API, avec le picto de l'application. */
export function depuisApi(liste: CategorieApi[]): Categorie[] {
  return liste.map((c) => ({
    numero: c.numero, titre: c.titre, sousTitre: c.sousTitre ?? '', picto: PICTOS[c.numero] ?? 'auto', disponible: c.disponible,
  }));
}

/** Dernière liste connue (partagée entre les écrans de la simulation). */
let connues: Categorie[] = CATEGORIES;

/** Catégorie choisie, d'après la dernière liste connue (ou la liste de secours). */
export function categorie(numero: number | null | undefined): Categorie {
  return connues.find((c) => c.numero === numero) ?? CATEGORIES.find((c) => c.numero === numero) ?? CATEGORIES[0];
}

/** Catégories du back office ; la dernière liste connue tant que l'API n'a pas répondu (ou si elle échoue). */
export function useCategories(): Categorie[] {
  const api = useApi();
  const [liste, setListe] = useState(connues);
  useEffect(() => {
    let vivant = true;
    appeler(() => api.GET('/simulations/auto/categories')).then((r) => {
      if (!r.ok || !vivant || r.donnees.length === 0) return;
      connues = depuisApi(r.donnees);
      setListe(connues);
    });
    return () => { vivant = false; };
  }, [api]);
  return liste;
}
