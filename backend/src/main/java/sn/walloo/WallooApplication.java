package sn.walloo;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.modulith.Modulithic;

/**
 * Point d'entrée du monolithe modulaire Walloo24.
 *
 * <p>Chaque sous-package direct ({@code common}, {@code iam}, {@code organisation},
 * {@code catalogue}, {@code pricing}, {@code simulation}) est un module Spring Modulith.
 * Un module n'expose que son sous-package {@code api} ; tout le reste est interne
 * et le test {@code ModularityTest} fait échouer le build en cas de violation.
 */
@SpringBootApplication
@Modulithic(sharedModules = "common")
public class WallooApplication {

    public static void main(String[] args) {
        SpringApplication.run(WallooApplication.class, args);
    }
}
