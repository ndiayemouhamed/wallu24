package sn.walloo.common.internal;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.Parametres;

@Component
class ParametresJdbc implements Parametres {

    private final JdbcClient jdbc;
    private final Horloge horloge;

    ParametresJdbc(JdbcClient jdbc, Horloge horloge) {
        this.jdbc = jdbc;
        this.horloge = horloge;
    }

    @Override
    public Optional<Valeur> lire(String cle) {
        return jdbc.sql("SELECT valeur, modifie_le, modifie_par FROM common.parametre WHERE cle = :c").param("c", cle)
                .query((rs, n) -> new Valeur(rs.getString(1), rs.getObject(2, OffsetDateTime.class).toInstant(),
                        rs.getObject(3, UUID.class))).optional();
    }

    @Override
    public void ecrire(String cle, String valeur, UUID auteur) {
        jdbc.sql("""
                INSERT INTO common.parametre (cle, valeur, modifie_le, modifie_par) VALUES (:c, :v, :m, :a)
                ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur, modifie_le = EXCLUDED.modifie_le,
                                                modifie_par = EXCLUDED.modifie_par
                """).param("c", cle).param("v", valeur).param("m", horloge.maintenant().atOffset(ZoneOffset.UTC))
                .param("a", auteur).update();
    }
}
