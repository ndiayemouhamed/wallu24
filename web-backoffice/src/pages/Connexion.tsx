import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { messageErreur } from '../api/erreurs';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';

export function Connexion() {
  const { etat, connecter } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const depuis = (location.state as { depuis?: string; raison?: string } | null) ?? {};
  const [login, setLogin] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [voir, setVoir] = useState(false);
  const [erreur, setErreur] = useState<string | null>(depuis.raison === 'expiree' ? 'Votre session a expiré. Reconnectez-vous.' : null);
  const [envoi, setEnvoi] = useState(false);

  if (etat.statut === 'connecte') return <Navigate to={depuis.depuis ?? '/'} replace />;

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (login.trim().length < 3 || motDePasse.length < 12) {
      setErreur('Saisissez votre login et votre mot de passe (12 caractères minimum).');
      return;
    }
    setEnvoi(true);
    setErreur(null);
    const probleme = await connecter(login.trim(), motDePasse);
    setEnvoi(false);
    if (probleme) setErreur(messageErreur(probleme));
    else navigate(depuis.depuis ?? '/', { replace: true });
  }

  return (
    <div className="connexion">
      <section className="connexion-marque">
        <div className="logo logo-clair">Walloo<span>24</span></div>
        <div>
          <h1>Le back office des opérateurs et de leurs réseaux</h1>
          <p>Gérez vos opérateurs, vos réseaux de distribution et, bientôt, les offres des compagnies d'assurance.</p>
        </div>
        <p className="connexion-pied">Assistance : support@walloo24.sn</p>
      </section>
      <section className="connexion-formulaire">
        <form onSubmit={soumettre} noValidate aria-describedby={erreur ? 'erreur-connexion' : undefined}>
          <h2>Connexion</h2>
          <p className="aide">Identifiez-vous avec le login et le mot de passe reçus de votre administrateur.</p>
          {erreur && (
            <div id="erreur-connexion" role="alert" className="alerte">
              <Icone nom="alerte" />
              <span>{erreur}</span>
            </div>
          )}
          <label className="champ">
            <span>Login</span>
            <input name="login" autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} required />
          </label>
          <label className="champ">
            <span>Mot de passe</span>
            <span className="champ-mdp">
              <input name="motDePasse" type={voir ? 'text' : 'password'} autoComplete="current-password"
                value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} required minLength={12} />
              <button type="button" className="oeil" onClick={() => setVoir(!voir)}
                aria-label={voir ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} aria-pressed={voir}>
                <Icone nom="oeil" />
              </button>
            </span>
          </label>
          <button type="submit" className="bouton principal large" disabled={envoi}>
            {envoi ? 'Connexion…' : 'Se connecter'}
          </button>
          <p className="aide centre">Mot de passe oublié ? Demandez une réinitialisation à l'administrateur de votre opérateur.</p>
        </form>
      </section>
    </div>
  );
}
