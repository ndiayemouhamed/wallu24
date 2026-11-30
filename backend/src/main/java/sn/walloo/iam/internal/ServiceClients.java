package sn.walloo.iam.internal;

import java.util.UUID;
import org.springframework.stereotype.Service;
import sn.walloo.iam.api.Clients;

/** {@link Clients} : lit {@code iam.client} et le téléphone du compte. */
@Service
class ServiceClients implements Clients {

    private final CompteJdbc comptes;

    ServiceClients(CompteJdbc comptes) {
        this.comptes = comptes;
    }

    @Override
    public Identite identite(UUID compteId) {
        var telephone = comptes.parId(compteId).map(CompteJdbc.Compte::telephone).orElse("");
        var nom = comptes.identiteClient(compteId).orElse(new String[] {"", ""});
        return new Identite(nom[0] == null ? "" : nom[0], nom[1] == null ? "" : nom[1], telephone == null ? "" : telephone);
    }
}
