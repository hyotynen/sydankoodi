# Ruokaskanneri

PWA-sovellus suomalaisten ruokapakettien viivakoodien skannaamiseen. Sovellus hakee tuotetiedot avoimesta Open Food Facts -tietokannasta ja antaa sydän- ja kolesteroliterveyteen painottuvan arvion.

## Live-versio

<!-- Korvaa alla oleva linkki oman GitHub Pages -osoitteesi kanssa julkaistun version jälkeen -->
- Live: `https://<github-kayttaja>.github.io/ruokaskanneri/`

## Mitä sovellus tekee

- Skannaa EAN/UPC-viivakoodeja laitteen kameralla (BarcodeDetector + ZXing-varapolku)
- Hakee tuotteen ravintoarvot Open Food Facts API:sta
- Arvioi tuotteen pisteillä (0–100) sydänterveyden näkökulmasta
- Näyttää keskeiset ravintoarvot: suola, sokerit, tyydyttynyt rasva, kuitu
- Antaa suosituksia ja ehdottaa parempia vaihtoehtoja samasta kategoriasta
- Toimii PWA:na (asennettava, perus offline-välimuisti sovelluskuorelle)

## Käyttö paikallisesti

Kameraskannaus vaatii suojatun yhteyden (HTTPS) tai `localhost`-ympäristön.

```bash
python3 -m http.server 8765
```

Avaa selaimessa: `http://localhost:8765`

## Julkaisu GitHub Pagesiin

1. Luo GitHub-repo ja puske koodi:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Ruokaskanneri PWA"
   gh repo create ruokaskanneri --public --source=. --remote=origin --push
   ```
2. Ota GitHub Pages käyttöön:
   ```bash
   gh api repos/<owner>/ruokaskanneri/pages -X POST -f build_type=legacy -f source[branch]=main -f source[path]=/
   ```
   Tai GitHubin käyttöliittymässä: **Settings → Pages → Deploy from a branch → main / (root)**.
3. Päivitä live-linkki tämän README:n "Live-versio"-kohtaan.

## Tietolähde ja vastuu

- Tuotetiedot: [Open Food Facts](https://world.openfoodfacts.org/) (avoin data, ODbL)
- Arvio on suuntaa-antava eikä korvaa lääkärin tai ravitsemusterapeutin ohjeita.

## Rakenne

- `index.html` – käyttöliittymä
- `styles.css` – tyylit
- `app.js` – skannaus, API-haku, arviointi ja vaihtoehdot
- `sw.js` – service worker
- `manifest.webmanifest` – PWA-manifesti
- `icons/` – sovelluskuvakkeet
