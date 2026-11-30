package sn.walloo.common.internal;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;

/**
 * Stockage compatible S3 contre un vrai serveur MinIO (même image que docker-compose) :
 * création du bucket au premier dépôt, lecture avec le type de contenu, remplacement, suppression.
 */
@Testcontainers
class StockageS3IT {

    @Container
    static final GenericContainer<?> MINIO = new GenericContainer<>("cgr.dev/chainguard/minio:latest")
            .withCommand("server", "/tmp/minio")
            .withEnv("MINIO_ROOT_USER", "walloo")
            .withEnv("MINIO_ROOT_PASSWORD", "secret-de-test")
            .withExposedPorts(9000)
            .waitingFor(Wait.forHttp("/minio/health/live").forPort(9000).withStartupTimeout(Duration.ofMinutes(2)));

    @Test
    void deposerLireRemplacerSupprimer() {
        var client = S3Client.builder()
                .endpointOverride(URI.create("http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000)))
                .region(Region.US_EAST_1)
                .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create("walloo", "secret-de-test")))
                .forcePathStyle(true)
                .build();
        var stockage = new ConfigurationStockage.StockageS3(client, "walloo24-test");

        assertThat(stockage.lire("absent")).isEmpty();

        stockage.deposer("logos/x/1", "<svg/>".getBytes(UTF_8), "image/svg+xml");
        var lu = stockage.lire("logos/x/1").orElseThrow();
        assertThat(new String(lu.contenu(), UTF_8)).isEqualTo("<svg/>");
        assertThat(lu.typeContenu()).isEqualTo("image/svg+xml");

        stockage.deposer("logos/x/1", new byte[] {1, 2, 3}, "image/png");
        assertThat(stockage.lire("logos/x/1").orElseThrow().contenu()).containsExactly(1, 2, 3);

        stockage.supprimer("logos/x/1");
        stockage.supprimer("logos/x/1");   // idempotent
        assertThat(stockage.lire("logos/x/1")).isEmpty();
    }
}
