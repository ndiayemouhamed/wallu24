"""Résumé lisible de la couverture JaCoCo : total, par paquet, et classes les moins couvertes.

Usage : python3 resume_jacoco.py target/site/jacoco/jacoco.csv
Écrit en Markdown sur la sortie standard (et dans $GITHUB_STEP_SUMMARY si défini).
"""
import csv
import os
import sys
from collections import defaultdict


def pourcent(couvertes: int, manquees: int) -> str:
    total = couvertes + manquees
    return f"{100 * couvertes / total:.0f} %" if total else "—"


def main(chemin: str) -> None:
    lignes = list(csv.DictReader(open(chemin, encoding="utf-8")))
    paquets: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    classes = []
    for l in lignes:
        c, m = int(l["LINE_COVERED"]), int(l["LINE_MISSED"])
        paquet = l["PACKAGE"].removeprefix("sn.walloo.")
        paquets[paquet][0] += c
        paquets[paquet][1] += m
        classes.append((m, c, f"{paquet}.{l['CLASS']}"))
    c_tot = sum(p[0] for p in paquets.values())
    m_tot = sum(p[1] for p in paquets.values())

    sortie = [f"## Couverture backend : {pourcent(c_tot, m_tot)} des lignes ({c_tot}/{c_tot + m_tot})", "",
              "| Paquet | Lignes | Non couvertes |", "|---|---:|---:|"]
    for nom, (c, m) in sorted(paquets.items(), key=lambda p: -p[1][1]):
        sortie.append(f"| {nom} | {pourcent(c, m)} | {m} |")
    sortie += ["", "### 30 classes avec le plus de lignes non couvertes", "",
               "| Classe | Lignes | Non couvertes |", "|---|---:|---:|"]
    for m, c, nom in sorted(classes, reverse=True)[:30]:
        if m:
            sortie.append(f"| {nom} | {pourcent(c, m)} | {m} |")
    texte = "\n".join(sortie) + "\n"
    print(texte)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(texte)


if __name__ == "__main__":
    main(sys.argv[1])
