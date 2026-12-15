# Sydänkoodi

PWA-sovellus suomalaisten elintarvikkeiden viivakoodien skannaamiseen. Sovellus hakee tuotetiedot avoimesta Open Food Facts -tietokannasta ja antaa sydän- ja kolesteroliterveyteen painottuvan arvion.

**Versio:** 0.1.0

## Live

👉 **https://hyotynen.github.io/sydankoodi/**

## About

Sydänkoodi on selainpohjainen sovellus, joka auttaa tekemään sydänystävällisempiä ruokavalintoja kaupassa. Skannaa tuotteen viivakoodi puhelimella, niin sovellus näyttää ravintoarvot ja antaa selkeän arvion suolan, sokerin, tyydyttyneiden rasvojen ja kuidun perusteella. Sovellus ehdottaa myös parempia vaihtoehtoja samasta tuotekategoriasta.

## Kuvakaappaukset

| Skannaus | Hyvä valinta | Rasvan laatu |
| --- | --- | --- |
| <img src="docs/screenshots/01-skannaus.png" width="240" alt="Skannausnäkymä pystysuunnassa"> | <img src="docs/screenshots/02-tulos-hyva.png" width="240" alt="Tuotearvio hyvästä valinnasta"> | <img src="docs/screenshots/03-tulos-varoitus.png" width="240" alt="Tuotearvio ja pehmeän rasvan osuus"> |

Kuvakaappaukset on otettu puhelinnäkymästä (390 × 844 px, pystyasento).

## Ominaisuudet

- Skannaa EAN/UPC-viivakoodeja laitteen kameralla
- Hakee tuotteen ravintoarvot Open Food Facts API:sta
- Arvioi tuotteen pisteillä (0–100) sydänterveyden näkökulmasta
- Näyttää keskeiset ravintoarvot: suola, sokerit, tyydyttynyt rasva, kuitu
- Antaa suosituksia ja ehdottaa parempia vaihtoehtoja samasta kategoriasta
- Toimii selainpohjaisena sovelluksena

## Asennus puhelimeen (PWA)

- **Android (Chrome):** avaa live-linkki, napauta selaimen valikosta “Asenna sovellus” tai sivun “Asenna”-painiketta.
- **iPhone (Safari):** avaa live-linkki, napauta Jaa → “Lisää Koti-valikkoon”.

## Palvelimen asennus

Kameraskannaus vaatii suojatun yhteyden (HTTPS) tai `localhost`-ympäristön.

## Tietolähde ja vastuu

- Tuotetiedot: [Open Food Facts](https://world.openfoodfacts.org/) (avoin data, ODbL)
- Arvio on suuntaa-antava eikä korvaa lääkärin tai ravitsemusterapeutin ohjeita.

## Lisenssi

Tämä sovellus on lisensoitu CC BY-NC-SA 4.0 -lisenssillä (https://creativecommons.org/licenses/by-nc-sa/4.0/)

## Rakenne

- `index.html` – käyttöliittymä
- `styles.css` – tyylit
- `app.js` – skannaus, API-haku, arviointi ja vaihtoehdot
- `sw.js` – service worker
- `manifest.webmanifest` – PWA-manifesti
- `icons/` – sovelluskuvakkeet
- `LICENSE` – lisenssi
