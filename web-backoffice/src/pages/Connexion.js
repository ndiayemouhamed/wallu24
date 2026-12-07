import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { messageErreur } from '../api/erreurs';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Marque } from '../cadre/Marque';
export function Connexion() {
    const { etat, connecter } = useSession();
    const navigate = useNavigate();
    const location = useLocation();
    const depuis = location.state ?? {};
    const [login, setLogin] = useState('');
    const [motDePasse, setMotDePasse] = useState('');
    const [voir, setVoir] = useState(false);
    const [erreur, setErreur] = useState(depuis.raison === 'expiree' ? 'Votre session a expiré. Reconnectez-vous.' : null);
    const [envoi, setEnvoi] = useState(false);
    if (etat.statut === 'connecte')
        return _jsx(Navigate, { to: depuis.depuis ?? '/', replace: true });
    async function soumettre(e) {
        e.preventDefault();
        if (login.trim().length < 3 || motDePasse.length < 12) {
            setErreur('Saisissez votre login et votre mot de passe (12 caractères minimum).');
            return;
        }
        setEnvoi(true);
        setErreur(null);
        const probleme = await connecter(login.trim(), motDePasse);
        setEnvoi(false);
        if (probleme)
            setErreur(messageErreur(probleme));
        else
            navigate(depuis.depuis ?? '/', { replace: true });
    }
    return (_jsxs("div", { className: "connexion", children: [_jsxs("section", { className: "connexion-marque", children: [_jsx(Marque, { clair: true }), _jsxs("div", { children: [_jsx("h1", { children: "Le back office des op\u00E9rateurs et de leurs r\u00E9seaux" }), _jsx("p", { children: "G\u00E9rez vos op\u00E9rateurs, vos r\u00E9seaux de distribution et, bient\u00F4t, les offres des compagnies d'assurance." })] }), _jsx("p", { className: "connexion-pied", children: "Assistance : support@walloo24.sn" })] }), _jsx("section", { className: "connexion-formulaire", children: _jsxs("form", { onSubmit: soumettre, noValidate: true, "aria-describedby": erreur ? 'erreur-connexion' : undefined, children: [_jsx("h2", { children: "Connexion" }), _jsx("p", { className: "aide", children: "Identifiez-vous avec le login et le mot de passe re\u00E7us de votre administrateur." }), erreur && (_jsxs("div", { id: "erreur-connexion", role: "alert", className: "alerte", children: [_jsx(Icone, { nom: "alerte" }), _jsx("span", { children: erreur })] })), _jsxs("label", { className: "champ", children: [_jsx("span", { children: "Login" }), _jsx("input", { name: "login", autoComplete: "username", value: login, onChange: (e) => setLogin(e.target.value), required: true })] }), _jsxs("label", { className: "champ", children: [_jsx("span", { children: "Mot de passe" }), _jsxs("span", { className: "champ-mdp", children: [_jsx("input", { name: "motDePasse", type: voir ? 'text' : 'password', autoComplete: "current-password", value: motDePasse, onChange: (e) => setMotDePasse(e.target.value), required: true, minLength: 12 }), _jsx("button", { type: "button", className: "oeil", onClick: () => setVoir(!voir), "aria-label": voir ? 'Masquer le mot de passe' : 'Afficher le mot de passe', "aria-pressed": voir, children: _jsx(Icone, { nom: "oeil" }) })] })] }), _jsx("button", { type: "submit", className: "bouton principal large", disabled: envoi, children: envoi ? 'Connexion…' : 'Se connecter' }), _jsx("p", { className: "aide centre", children: "Mot de passe oubli\u00E9 ? Demandez une r\u00E9initialisation \u00E0 l'administrateur de votre op\u00E9rateur." })] }) })] }));
}
