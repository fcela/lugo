# Lugo Market Deliveries

A browser delivery game set in the old town of Lugo, Spain. Take crates of fruit and vegetables from the Praza de Abastos to restaurants of the centre, by bike or with a hand truck, through a city with its full Roman wall and ten gates.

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
- `src/deliveries.js`: orders, loading and unloading. It has no drawing or input code; the comment at the top shows how a game can use it.
- `src/cart.js`: the hand truck (movement, model, person), the crates and the signs at each stop.
- `data/facades.txt`: one line per building described from photographs, see below.
- `src/bike.js`: bike physics and model. `src/main.js`: camera, input, maps, sound.
- `src/furniture.js`: traffic lights, signs, bus stops, bins, cycle stands, hedges, walls and fences. Their map data is `data/raw/osm4.json`, fetched with the query in `data/street.overpassql`.
- `src/draft.js`: buildings without a facade description can be shown as marked blocks (`X` in the game, or `?blocks`). A `?` at the end of a line in `data/facades.txt` marks a description as a guess, so its building becomes a block too. `src/music.js`: plays the background tune (`N` turns it off). The tune was written for this game as notes in `scripts/tune.js`; `node scripts/build-music.mjs` renders it into `public/music.m4a`.
- `src/places.js`: the texts about gates, places, streets and festivals, each with its source, and lines in Galician that passers-by say near a place. `src/guide.js`: shows them as a card on arrival and in the guide (`I` in the game).
- `src/names.js`: shop names and street name plates. `src/quality.js`: the graphics levels (`G` in the game, or `?q=fast`).
- `test/ride.mjs`: a robot rides the wall both ways, every gate, the ramps and all streets. `test/ui.mjs`: keyboard and mouse. `test/deliveries.mjs`: delivery rules, and whether the hand truck can reach every restaurant. `test/traffic.mjs`: vehicles stay on the street, keep moving and stop at red lights. `test/shot.mjs`: screenshots.

## Deliveries
The bike carries 2 crates and the hand truck 5. `C` changes vehicle, `F` loads at the market and unloads at a restaurant. Three restaurants have an open order at any time. The 16 restaurants are listed in `MAIN` in `src/deliveries.js`; their names and positions come from OpenStreetMap. The orders are invented.

## Describing a facade
`59 cG drs ww ww` means: building 59 (its position in the `buildings` list of `public/world.json`), cream wall over a granite ground floor, then the openings of each floor from left to right, ground floor first. The last floor given is the top one, and the one before it repeats if the building is taller. `@18.5` sets the height in metres. `^ne` means that only the sides facing north and east have openings; the other free sides are blank walls.
Walls: `G` granite, `R` rubble, `w` white, `c` cream, `y` yellow, `o` ochre, `r` red, `p` pink, `g` green, `e` dark green, `b` blue, `s` grey, `k` brown, `n` sand, `B` brick, `T` pale brick, `W` tiles, `S` slate, `D` dark tiles, `P` thin slate courses, `m` mustard, `d` dark blue.
Openings: `w` window, `b` balcony door, `g` white gallery, `k` wooden gallery, `G` strip of glazing, `a` arched window, `W` window with shutter, `B` balcony door with shutter, `m` wide window, `M` wide balcony, `s` shop, `v` plain modern shop front, `d` door, `r` garage, `l` barred window, `A` arcade, `.` a gap of blank wall.

## What is real and what is estimated
From data: terrain, street layout, building outlines and most heights, the wall outline, gate positions, pavements, parking, shop and street names, and mapped trees, benches, monuments and fountains.
From photographs, read by eye: wall colour and material and the kind and arrangement of openings of the 714 buildings in `data/facades.txt`, mostly around Praza Maior, along the Ronda and on the main streets. A photograph often shows only part of a building, and some may have been matched to a neighbour. The chapel of San Roque, the evergreens in its garden, the clipped trees on the Ronda beside Rúa do Moucho and the plants on the wall there (`src/evergreens.js`) were placed with camera positions reconstructed from street photographs.
Estimated: the other facades (each copies a described building nearby of similar height), wall height (10 m), gate opening sizes, roof slopes, people, traffic, most street lamps, bollards, plants, the look of the shop signs and street plates and autumn colours, and the dimensions of the landmarks, which were modelled by hand from photographs.

## Place information
The texts in `src/places.js` were written for this game from the pages listed in `SOURCES` in that file, mostly Galician Wikipedia. Every entry names its source and links to it in the game. Where sources disagree, the text leaves the point out or gives an approximate date.

## Deployment
Every push to `main` builds the site and publishes it to GitHub Pages (`.github/workflows/deploy.yml`). The browser tests need a GPU and run locally only.

## Licences
Code: MIT (see `LICENSE`). Map data © OpenStreetMap contributors, ODbL. `public/world.json` is derived from it and is offered under the ODbL.
Elevation: MDT05, CC BY 4.0 scne.es. Aerial photo: PNOA, CC BY 4.0 scne.es; `public/aerial.webp` (shadows removed) and `data/roofs.txt` are derived from it. Photographed building fronts: `public/fronts`, adapted from Panoramax photographs, CC BY-SA 4.0 ([authors and photographs](public/fronts/LICENSE.md)); photographed paving: `public/ground`, same licence ([source](public/ground/LICENSE.md)). Surfaces and skies: Poly Haven (CC0). People: Microsoft Rocketbox (MIT). Trees: ez-tree (MIT). Library: three.js (MIT).
Full list and licence texts: `THIRD_PARTY_NOTICES.md`.
