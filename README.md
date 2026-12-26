# Bike around Lugo

A browser bike ride through the old town of Lugo, Spain, with the full Roman wall and its ten gates.

    npm install
    npm run dev       # development server
    npm run build     # static site in dist/
    npm test          # needs Google Chrome and a server at http://localhost:5199 (npx vite --port 5199), or set URL

`npm run data` rebuilds `public/world.json` from `data/raw/` (`osm*.json`, `dem.asc`).

## Files
- `scripts/build-world.mjs`: converts map and elevation data to metres, cuts the gates out of the wall, computes hipped roofs.
- `src/world.js`: terrain height, wall-walk height, collision masks, street names.
- `src/city.js`: terrain, buildings, wall, gates, landmarks, trees, street objects.
- `src/landmarks.js`: cathedral, town hall, markets, eagle column, churches, monuments, fountains.
- `src/life.js`: pedestrians, traffic, cafe terraces, wall plants, pigeons, rain.
- `src/facade.js`: windows, balconies, galleries, doors and shopfronts; 3D parts are drawn near the rider only.
- `src/dressing.js`: flower boxes, pots, ivy, lanterns, hanging signs, bins and leaf drifts.
- `src/car.js`: the car model. `src/textures.js`: building materials and the canvas used for openings.
- `src/assets.js`: loads surfaces, skies, people and trees. `src/post.js`: ambient occlusion, glow, colour grading.
- `scripts/bake/`: converts Rocketbox avatars and ez-tree trees into `public/people/` and `public/trees/`. Only needed to change them.
- `src/bike.js`: bike physics and model. `src/main.js`: camera, input, maps, sound.
- `test/ride.mjs`: a robot rides the wall both ways, every gate, the ramps and all streets. `test/ui.mjs`: keyboard and mouse. `test/shot.mjs`: screenshots.

## What is real and what is estimated
From data: terrain, street layout, building outlines and most heights, the wall outline, gate positions, and mapped trees, benches, monuments and fountains.
Estimated: wall height (10 m), gate opening sizes, facades, roof slopes, shop names, people, traffic, most street lamps, the avenue trees along streets outside the wall, plants, signs and autumn colours, and the dimensions of the landmarks, which were modelled by hand from photographs.

## Deployment
Every push to `main` builds the site and publishes it to GitHub Pages (`.github/workflows/deploy.yml`). The browser tests need a GPU and run locally only.

## Licences
Code: MIT (see `LICENSE`). Map data © OpenStreetMap contributors, ODbL. `public/world.json` is derived from it and is offered under the ODbL.
Elevation: MDT05, CC BY 4.0 scne.es. Surfaces and skies: Poly Haven (CC0). People: Microsoft Rocketbox (MIT). Trees: ez-tree (MIT). Library: three.js (MIT).
Full list and licence texts: `THIRD_PARTY_NOTICES.md`.
