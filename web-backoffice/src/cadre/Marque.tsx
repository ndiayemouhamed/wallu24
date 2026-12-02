const BOUCLIER = 'M60 18 L92 29 V56 C92 78 78 93 60 101 C42 93 28 78 28 56 V29 Z';
const MOITIE_DROITE = 'M60 18 L92 29 V56 C92 78 78 93 60 101 Z';

/** Logo Walloo24 : bouclier mi-orange + « walloo24 ». `clair` pour un fond bleu. */
export function Marque({ clair = false }: { clair?: boolean }) {
  return (
    <span className={clair ? 'logo logo-clair' : 'logo'} role="img" aria-label="Walloo24">
      <svg className="logo-bouclier" viewBox="26 16 68 87" aria-hidden="true" focusable="false">
        <path d={BOUCLIER} fill={clair ? '#FFFFFF' : '#141C6B'} />
        <path d={MOITIE_DROITE} fill="#F35A12" />
      </svg>
      <span aria-hidden="true">walloo<span className="logo-24">24</span></span>
    </span>
  );
}
