# Slick 'n' Slide: Joensuu 3D

Moderni retro-arcade 3D driftaus-, kilpa-ajo- ja poliisitakaa-ajopeli **koko Joensuun oikeilla kaduilla** (OpenStreetMap-karttadata).

## Ominaisuudet
- **Dynaaminen koko Joensuun kartta**: 10 esileivottua sektoria (`1800 × 1800 m` kpl) yhtenä saumattomana kaupunkina (**Marjala ↔ Noljakka ↔ Mehtimäki ↔ Kanervala ↔ Keskusta ↔ Penttilä ↔ Siihtala ↔ Mutala ↔ Rantakylä ↔ Niinivaara ↔ Karsikko** — 1 572 tieosuutta, 9 470 rakennusta, 1 416 liikennemerkkiä) + live OpenStreetMap -striimaus muille lähialueille!
- **Valittava 3D-kuvakulma (`V`)**:
  - **🎥 Takaviisto 3D**: Elokuvamainen jousikamera, 3D-autot sekä suorista OSM-vektoreista kohoavat 3D-rakennukset ja 3D-liikennemerkit.
  - **🗺️ Ylhäältä 2.5D**: Klassinen Slick 'n' Slide -lintuperspektiivi.
- **Kaksi pelitilaa**:
  - **Vapaa ajo (Koko Joensuu + GTA-poliisit)**: Suomalaiset nopeusrajoitusmerkit, `STOP`-merkit ja kärkikolmiot, tekoälyliikenne, 1–5 ★ porrastettu poliisijärjestelmä pysäytystaktiikoilla ja kaksitahtisireenillä sekä pyörivä GPS-minikartta (`Tab`).
  - **Kilpa-ajo**: 6 kisarataa eri kaupunginosissa, säädettävä AI-taso (*Helppo / Normaali / Vaikea*), sivukatujen kilpa-aidat, öljyläikät ja hakeutuvat ohjukset.
- **Selain + iPhone-tuki (PWA)**: Toimii ilman ulkoisia riippuvuuksia suoraan selaimessa ja iPhonella kosketusohjaimilla ("Lisää Koti-valikkoon").

## Käynnistys toisella koneella

```bash
git clone https://github.com/ScndWave/slick-n-slide.git
cd slick-n-slide
python3 -m http.server 8080
```

Avaa selaimessa: `http://localhost:8080`

## Ohjaus
- **Ajo**: Nuolinäppäimet tai `W A S D`
- **Sladi / käsijarru**: `Space` (+ kaasu pitkään sladiin)
- **Öljyläikkä**: `Z` / `Q` / `Left Shift`
- **Ohjus**: `X` / `E` / `Enter`
- **Kuvakulma (Takaviisto 3D / Ylhäältä)**: `V`
- **Kartan koko (Normaali / Iso / Koko Joensuu)**: `Tab`
- **Kamera-zoom**: `C` • **Äänet**: `M` • **Tauko**: `Esc` / `P`

## Lisäsektorien haku (OpenStreetMap)
```bash
python3 tools/fetch_joensuu_sectors.py 0,1
```

## Karttadatan lisenssi
Karttadata © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL).
