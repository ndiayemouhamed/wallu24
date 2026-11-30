/** Écran réservé : la liste arrive avec T11b (docs/PLAN.md). */
export function Provisoire({ titre }: { titre: string }) {
  return (
    <>
      <h1 className="titre-page">{titre}</h1>
      <p className="aide">Cet écran arrive dans la prochaine livraison.</p>
    </>
  );
}
