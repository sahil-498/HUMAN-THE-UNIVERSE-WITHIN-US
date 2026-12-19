# HUMAN — The Universe Within

HUMAN is an interactive, browser-based anatomy observatory. Explore 3D human anatomy, step through simplified physiology simulations, and move from the whole body to cells and experimental molecular structures.

![HUMAN entrance showing a full-body anatomical specimen and the guided tour](docs/images/entrance.jpg)

## Explore

- **Atlas** · Browse male and female reference anatomy, search by structure name, and inspect, isolate, compare, or section structures. This snapshot includes 52 model bundles and 24 organ studios.
- **Journey** · Follow eight cinematic chapters across body, organ, tissue, cellular, and molecular scales.
- **Physiology** · Explore nine interactive teaching models, including cardiac, respiratory, and neural dynamics.
- **Learn** · Work through guided lessons and identification questions. Tutorial settings, reading level, and study progress are stored locally in your browser.

| Atlas and structure inspector | Phone layout |
| --- | --- |
| ![Atlas with the left femur selected and the structure inspector open](docs/images/atlas.jpg) | ![Phone-sized HUMAN entrance with chapter navigation and tutorial controls](docs/images/mobile.jpg) |

## Run locally

Use Node.js 24 and npm. A WebGL 2 browser with graphics acceleration gives the full 3D experience. A searchable anatomy directory is available when WebGL 2 is unavailable.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. For a production build and local Pages simulation, use `npm run build:pages` and `npm run preview:pages`. See the [Pages runbook](docs/PAGES.md) for preflight, upload, and rollback. This repository does not automatically publish the website.

```sh
npm run typecheck
npm test
npm run assets:validate
npm run licenses:audit
```

The Playwright suite uses Chrome on Windows by default. Set `HUMAN_CHROME_PATH` to select your Chrome binary, or set `HUMAN_E2E_URL` to test an already-running preview.

## Scientific scope and credits

HUMAN is for education and exploration. The registered anatomy comes from reference datasets with coverage and specimen-specific limitations. The simulations illustrate physiology with simplified models and are unsuitable for diagnosis or clinical decisions. Physical-device testing and independent specialist and assistive-technology review remain open.

First-party code is available under the [MIT License](LICENSE). Individual anatomical assets, tissue images, fonts, and libraries retain their upstream terms. See the [licensing and attribution ledger](docs/LICENSE_LEDGER.md), [software and font notices](docs/THIRD_PARTY_NOTICES.txt), and the in-app Licenses panel.

This public source snapshot is derived from CP-14. The [deployment inventory](docs/mission14/assets.json) and [hosting report](docs/mission14/HOSTING.md) describe the static Pages artifact.
