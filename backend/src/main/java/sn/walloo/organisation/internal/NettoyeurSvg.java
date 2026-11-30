package sn.walloo.organisation.internal;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.transform.OutputKeys;
import javax.xml.transform.TransformerFactory;
import javax.xml.transform.dom.DOMSource;
import javax.xml.transform.stream.StreamResult;
import org.w3c.dom.Attr;
import org.w3c.dom.Element;
import org.w3c.dom.Node;

/**
 * Assainit un SVG déposé comme logo (O7) avant stockage : un SVG peut contenir du script.
 *
 * <p>Liste blanche : seuls les éléments de dessin sont gardés (le reste est retiré avec son
 * contenu : script, foreignObject, image, a, animations, style…). Sont aussi retirés les
 * attributs {@code on*}, les liens qui ne pointent pas vers le document lui-même ({@code #id}),
 * et toute valeur contenant {@code javascript:}, {@code data:} ou un {@code url(...)} externe.
 * Le DTD est refusé (pas d'entités externes : XXE). Un document illisible ou dont la racine
 * n'est pas {@code <svg>} est rejeté.
 */
final class NettoyeurSvg {

    static final String NS_SVG = "http://www.w3.org/2000/svg";
    static final String NS_XLINK = "http://www.w3.org/1999/xlink";

    static final class SvgInvalide extends Exception {
        SvgInvalide(String message, Throwable cause) {
            super(message, cause);
        }
    }

    private static final Set<String> ELEMENTS = Set.of(
            "svg", "g", "defs", "symbol", "use", "title", "desc",
            "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
            "text", "tspan", "textPath",
            "linearGradient", "radialGradient", "stop", "pattern", "clipPath", "mask", "filter",
            "feGaussianBlur", "feOffset", "feBlend", "feColorMatrix", "feMerge", "feMergeNode", "feFlood", "feComposite");

    private static final Pattern URL_INTERNE = Pattern.compile("url\\(\\s*['\"]?#[^)]*\\)", Pattern.CASE_INSENSITIVE);
    private static final Pattern DANGEREUX = Pattern.compile(
            "javascript:|vbscript:|data:|url\\(|expression\\s*\\(|@import", Pattern.CASE_INSENSITIVE);

    private NettoyeurSvg() {}

    static byte[] nettoyer(byte[] svg) throws SvgInvalide {
        Element racine;
        try {
            var fabrique = DocumentBuilderFactory.newInstance();
            fabrique.setNamespaceAware(true);
            fabrique.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            fabrique.setFeature("http://xml.org/sax/features/external-general-entities", false);
            fabrique.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
            fabrique.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            fabrique.setXIncludeAware(false);
            fabrique.setExpandEntityReferences(false);
            var constructeur = fabrique.newDocumentBuilder();
            constructeur.setErrorHandler(null);
            racine = constructeur.parse(new ByteArrayInputStream(svg)).getDocumentElement();
        } catch (Exception e) {
            throw new SvgInvalide("SVG illisible", e);
        }
        if (!"svg".equals(racine.getLocalName()) || !NS_SVG.equals(racine.getNamespaceURI())) {
            throw new SvgInvalide("la racine doit être <svg> (" + NS_SVG + ")", null);
        }
        nettoyerElement(racine);
        try {
            var transformeur = TransformerFactory.newInstance();
            transformeur.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
            transformeur.setAttribute(XMLConstants.ACCESS_EXTERNAL_STYLESHEET, "");
            var t = transformeur.newTransformer();
            t.setOutputProperty(OutputKeys.ENCODING, "UTF-8");
            t.setOutputProperty(OutputKeys.OMIT_XML_DECLARATION, "no");
            var sortie = new ByteArrayOutputStream();
            t.transform(new DOMSource(racine.getOwnerDocument()), new StreamResult(sortie));
            return sortie.toByteArray();
        } catch (Exception e) {
            throw new SvgInvalide("SVG impossible à réécrire", e);
        }
    }

    private static void nettoyerElement(Element element) {
        // Attributs : on travaille sur une copie de la liste, car on en retire pendant le parcours.
        var attributs = element.getAttributes();
        var aRetirer = new ArrayList<Attr>();
        for (int i = 0; i < attributs.getLength(); i++) {
            var a = (Attr) attributs.item(i);
            if (!attributAutorise(a)) {
                aRetirer.add(a);
            }
        }
        aRetirer.forEach(element::removeAttributeNode);

        var enfant = element.getFirstChild();
        while (enfant != null) {
            var suivant = enfant.getNextSibling();
            switch (enfant.getNodeType()) {
                case Node.ELEMENT_NODE -> {
                    var e = (Element) enfant;
                    if (NS_SVG.equals(e.getNamespaceURI()) && ELEMENTS.contains(e.getLocalName())) {
                        nettoyerElement(e);
                    } else {
                        element.removeChild(e);
                    }
                }
                case Node.TEXT_NODE, Node.CDATA_SECTION_NODE -> {
                    // texte des éléments gardés (text, title…) : inoffensif hors <script>/<style>, déjà retirés
                }
                default -> element.removeChild(enfant);   // commentaires, instructions de traitement
            }
            enfant = suivant;
        }
    }

    private static boolean attributAutorise(Attr a) {
        var nom = (a.getLocalName() != null ? a.getLocalName() : a.getName()).toLowerCase(Locale.ROOT);
        var ns = a.getNamespaceURI();
        if (XMLConstants.XMLNS_ATTRIBUTE_NS_URI.equals(ns)) {
            return NS_SVG.equals(a.getValue()) || NS_XLINK.equals(a.getValue());
        }
        if (nom.startsWith("on")) {
            return false;
        }
        var valeur = a.getValue() == null ? "" : a.getValue().strip();
        if (nom.equals("href")) {
            return valeur.startsWith("#") && (ns == null || NS_XLINK.equals(ns));
        }
        if (ns != null && !NS_XLINK.equals(ns) && !XMLConstants.XML_NS_URI.equals(ns)) {
            return false;   // attributs d'espaces de noms inconnus
        }
        var sansUrlInterne = URL_INTERNE.matcher(valeur).replaceAll("");
        return !DANGEREUX.matcher(sansUrlInterne).find();
    }
}
