package sn.walloo.common.internal;

import java.net.URI;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import sn.walloo.common.api.StockageObjets;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.BucketAlreadyOwnedByYouException;
import software.amazon.awssdk.services.s3.model.NoSuchBucketException;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;

/** Choix du stockage d'objets selon {@code walloo.stockage.type} : {@code memoire} (défaut) ou {@code s3}. */
@Configuration(proxyBeanMethods = false)
class ConfigurationStockage {

    private static final Logger LOG = LoggerFactory.getLogger(ConfigurationStockage.class);

    @Bean
    @ConditionalOnProperty(name = "walloo.stockage.type", havingValue = "s3")
    StockageObjets stockageS3(
            @Value("${walloo.stockage.s3.endpoint}") String endpoint,
            @Value("${walloo.stockage.s3.region:us-east-1}") String region,
            @Value("${walloo.stockage.s3.cle-acces}") String cleAcces,
            @Value("${walloo.stockage.s3.cle-secrete}") String cleSecrete,
            @Value("${walloo.stockage.s3.bucket}") String bucket) {
        var client = S3Client.builder()
                .endpointOverride(URI.create(endpoint))
                .region(Region.of(region))
                .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create(cleAcces, cleSecrete)))
                .forcePathStyle(true)   // MinIO et la plupart des stockages compatibles S3
                .build();
        return new StockageS3(client, bucket);
    }

    @Bean
    @ConditionalOnProperty(name = "walloo.stockage.type", havingValue = "memoire", matchIfMissing = true)
    StockageObjets stockageMemoire() {
        LOG.warn("Stockage d'objets en mémoire (walloo.stockage.type=memoire) : les logos sont perdus au redémarrage.");
        return new StockageMemoire();
    }

    static final class StockageMemoire implements StockageObjets {
        private final Map<String, Objet> objets = new ConcurrentHashMap<>();

        @Override
        public void deposer(String cle, byte[] contenu, String typeContenu) {
            objets.put(cle, new Objet(contenu.clone(), typeContenu));
        }

        @Override
        public Optional<Objet> lire(String cle) {
            return Optional.ofNullable(objets.get(cle)).map(o -> new Objet(o.contenu().clone(), o.typeContenu()));
        }

        @Override
        public void supprimer(String cle) {
            objets.remove(cle);
        }
    }

    /** Bucket créé au premier dépôt s'il n'existe pas (pas d'appel réseau au démarrage). */
    static final class StockageS3 implements StockageObjets {
        private final S3Client client;
        private final String bucket;
        private final AtomicBoolean bucketVerifie = new AtomicBoolean();

        StockageS3(S3Client client, String bucket) {
            this.client = client;
            this.bucket = bucket;
        }

        @Override
        public void deposer(String cle, byte[] contenu, String typeContenu) {
            assurerBucket();
            client.putObject(r -> r.bucket(bucket).key(cle).contentType(typeContenu), RequestBody.fromBytes(contenu));
        }

        @Override
        public Optional<Objet> lire(String cle) {
            try {
                var reponse = client.getObjectAsBytes(r -> r.bucket(bucket).key(cle));
                return Optional.of(new Objet(reponse.asByteArray(), reponse.response().contentType()));
            } catch (NoSuchKeyException | NoSuchBucketException e) {
                return Optional.empty();
            }
        }

        @Override
        public void supprimer(String cle) {
            try {
                client.deleteObject(r -> r.bucket(bucket).key(cle));
            } catch (NoSuchBucketException e) {
                // rien à supprimer
            }
        }

        private void assurerBucket() {
            if (bucketVerifie.get()) {
                return;
            }
            try {
                client.headBucket(r -> r.bucket(bucket));
            } catch (NoSuchBucketException e) {
                try {
                    client.createBucket(r -> r.bucket(bucket));
                    LOG.info("Bucket {} créé", bucket);
                } catch (BucketAlreadyOwnedByYouException dejaCree) {
                    // créé entre-temps par une autre instance
                }
            }
            bucketVerifie.set(true);
        }
    }
}
