# Barbell Calculator

A mobile-friendly plate calculator with no build step or runtime dependencies. Open `index.html` to try it. Serve the files together over HTTPS or localhost for installation and offline use.

## Gym use

- Enter the **total** you want, including the bar, and press **Load**. You can also tap a weight to add one plate to each side. The minus below removes one pair.
- Read **Per side** from the collar outward. The drawing uses representative iron plate dimensions and a 50 mm sleeve. When the stack exceeds the illustrated sleeve length, it shows one disc per size. The per-side list always shows the actual counts.
- Switch **lb / kg** to convert the display. The main plate labels always match the markings on the equipment. Changing the equipment in Settings resets the plates.
- Settings also lets you select or save a bar, adjust precision and theme, and enter your inventory. Count plates individually. Three identical plates give you one usable pair.
- **Undo** reverses up to 20 plate edits, including Clear bar, in the current session. Equipment and inventory changes clear this history.

The loader treats the target as a maximum using unrounded weights. It finds the heaviest achievable total up to that limit, then minimizes the number of pairs and favors larger plates on ties. Converted values are approximate. For example, 135 lb weighs just over 61.2 kg, so a 61.2 kg target with standard plates and a 45 lb bar loads 130 lb.

## Development

Run `node --test calculator.test.js` with Node.js 20 or newer. The tests include a brute-force comparison across 4,800 combinations of equipment, inventory, units, bars and targets.

The app stores settings and the current load under `barLoaderPro_v3` in the browser. It reads earlier unit-based saves too. Data stays on the original browser and origin.

For a release, bump the cache version in `sw.js` and deploy the HTML, CSS, both scripts, manifest, icons and service worker together. After an online visit completes installation, the app can reopen offline.
