# Ghrazi Spec Tracker

An [Alt1](https://runeapps.org/alt1) app for the Ghrazi Blood Knights fight. It shows:

- **The current boss phase** (1–5), read from the phase box under the boss health bar.
- **The next special attack** in phases 4 and 5, plus the one after it.

## Install

With Alt1 running, paste this into Alt1's browser, or open it from any browser:

```
alt1://addapp/https://bmlrs.github.io/ghrazi-spec-tracker/appconfig.json
```

The app needs **pixel** permission.

## How it works

- **Phase:** the app finds the `Phase: N` box on screen and compares it against a reference image for each phase.
- **Specs:** the app reads your chatbox for the boss lines:

| Chat line | Spec |
|---|---|
| Your blood becomes tribute! | Bleed |
| FALL IN LINE / SUFFER UNTO ME | Crosscut |
| Nowhere is beyond our reach! | Lunge |
| BEAR THE CRIMSON MARK | Meatball |
| Drown in Blood! | Waves |
| LET THE SANGUINE ENGULF YOU | Diamond |

Tiles has no chat line. It always comes with bleed.

- **Cycles:** both phases have a 6-spec cycle. Phase 4 starts at spec 1. On entering phase 5 the count carries on in the phase 5 cycle: if phase 4's last spec was #2, phase 5 starts at #3.

| # | Phase 4 | Phase 5 |
|---|---|---|
| 1 | Bleed + tiles | Bleed + tiles |
| 2 | Crosscut | Crosscut |
| 3 | Lunge + waves | Lunge + meatball |
| 4 | Bleed + meatball | Bleed + tiles |
| 5 | Crosscut | Crosscut |
| 6 | Lunge + waves | Lunge + waves/diamond |

- **Resets:** the tracker resets on the boss death line ("No... This cannot be!"), on "Welcome to your session against…", or when the phase box has been gone for 10 seconds.
- **Manual correction:** if the tracker gets out of step, use **◀ Back** and **Spec done ▶** to fix it.

## Troubleshooting

- **Always "No boss phase shown":** phase detection uses reference images taken at one interface scale. A different interface scale won't match. Send a screenshot of your phase box so a matching image can be added.
- **Specs don't advance:** the chatbox must be visible and show game messages, with the boss lines on screen.

## Development

```
npm ci
npm run build    # outputs to dist/
```

For local testing, add `dist/appconfig.json` in Alt1 (not the one in `src/`).

Every push to `main` builds the app and deploys it to GitHub Pages through `.github/workflows/pages.yml`.
