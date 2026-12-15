# Ruokaskanneri

PWA-sovellus suomalaisten ruokapakettien viivakoodien skannaamiseen. Sovellus hakee tuotetiedot avoimesta Open Food Facts -tietokannasta ja antaa sydän- ja kolesteroliterveyteen painottuvan arvion.

**Versio:** 0.1.0

## Live

👉 **[Avaa Ruokaskanneri (live)](https://hyotynen.github.io/ruokaskanneri/)**

- **Repositorio:** https://github.com/hyotynen/ruokaskanneri
- **Releases:** https://github.com/hyotynen/ruokaskanneri/releases
- **Versio:** 0.1.0

## About

Ruokaskanneri on selainpohjainen PWA, joka auttaa tekemään sydänystävällisempiä ruokavalintoja kaupassa. Skannaa tuotteen viivakoodi puhelimella, niin sovellus näyttää ravintoarvot ja antaa selkeän arvion suolan, sokerin, tyydyttyneen rasvan ja kuidun perusteella. Sovellus ehdottaa myös parempia vaihtoehtoja samasta tuotekategoriasta.

## Ominaisuudet

- Skannaa EAN/UPC-viivakoodeja laitteen kameralla (BarcodeDetector + ZXing-varapolku)
- Hakee tuotteen ravintoarvot Open Food Facts API:sta
- Arvioi tuotteen pisteillä (0–100) sydänterveyden näkökulmasta
- Näyttää keskeiset ravintoarvot: suola, sokerit, tyydyttynyt rasva, kuitu
- Antaa suosituksia ja ehdottaa parempia vaihtoehtoja samasta kategoriasta
- Toimii PWA:na (asennettava Android/desktop, offline-välimuisti sovelluskuorelle)

## Asennus puhelimeen (PWA)

- **Android (Chrome):** avaa live-linkki, napauta selaimen valikosta “Asenna sovellus” tai sivun “Asenna”-painiketta.
- **iPhone (Safari):** avaa live-linkki, napauta Jaa → “Lisää Koti-valikkoon”.

## Käyttö paikallisesti

Kameraskannaus vaatii suojatun yhteyden (HTTPS) tai `localhost`-ympäristön.

```bash
python3 -m http.server 8765
```

Avaa selaimessa: `http://localhost:8765`

## Julkaisu (GitHub Pages)

```bash
gh repo create ruokaskanneri --public --source=. --remote=origin --push
OWNER=$(gh api user -q .login)
gh api "repos/$OWNER/ruokaskanneri/pages" -X POST -f build_type=legacy -f "source[branch]=main" -f "source[path]=/"
```

## Tietolähde ja vastuu

- Tuotetiedot: [Open Food Facts](https://world.openfoodfacts.org/) (avoin data, ODbL)
- Arvio on suuntaa-antava eikä korvaa lääkärin tai ravitsemusterapeutin ohjeita.

## Lisenssi

Tämä teos on lisensoitu [Creative Commons Nimeä-EiKaupallinen-JaaSamoin 4.0 Kansainvälinen (CC BY-NC-SA 4.0)](https://creativecommons.org/licenses/by-nc-sa/4.0/) -lisenssillä.

## Rakenne

- `index.html` – käyttöliittymä
- `styles.css` – tyylit
- `app.js` – skannaus, API-haku, arviointi ja vaihtoehdot
- `sw.js` – service worker
- `manifest.webmanifest` – PWA-manifesti
- `icons/` – sovelluskuvakkeet
- `LICENSE` – lisenssi
