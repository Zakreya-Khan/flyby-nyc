# Flyby NYC · Manhattan

Download the [standalone game](Flyby%20NYC.html) using GitHub’s Download raw file button. Open the downloaded HTML file in Chrome or another browser with WebGL 2. The city is embedded in the game and works offline. Select the speaker for audio.

![Flyby NYC on Greene Street](Preview.jpg)

Press **B** to browse the current block. [Building sources and credits](Sources.md) explain the model coverage. Download [Street comparison](Street%20comparison.html) to compare the two most recent builds offline.

## Street-level update

You start above Fifth Avenue in free flight. Press F or use the eye icon to switch between the chase and first-person cameras. G returns to the street. In free flight, normal acceleration and vertical speeds are reduced below 16 meters for easier control. Shift still gives full boost.

Close views use local 3D props, image-based materials, a reflected view of static scenery, and more detailed foliage. Press / or open M and select Find an address or business. Enter a street address, a listed business or a neighborhood. Press Enter to visit the first result. Drag to look around from the street. Forward flight recenters along the road. Try 75 Greene St, 129 West 119th Street, 24 Pell St or 63 Wall St.

Windows and storefronts use generated textures. Signs draw from business records matched by address and proximity. A match does not confirm a business is still open, the location of its door, its graphics or the appearance of its interior. Some businesses share addresses, and some buildings have fewer usable storefronts than listings. Unmatched shops use addresses or unbranded windows. Materials, people and window displays recur. Vehicle bodywork is generated from custom meshes. Eight rigged pedestrian models use walk animations and clothing variations. Pedestrian assets are adapted from [Avatar Studio](https://github.com/memoriesrohit/avatar-studio) and [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox). See AvatarLicense.txt and THIRD_PARTY_NOTICES.md for MIT terms.

The game does not simulate a full pedestrian or vehicle traffic network. It works best with hardware-accelerated WebGL 2.

The façade, storefront and foliage textures were generated for this project. The game uses Poly Haven's [Worn Asphalt](https://polyhaven.com/a/worn_asphalt) and [Concrete Pavement](https://polyhaven.com/a/concrete_pavement) diffuse and normal textures, released under [CC0](https://polyhaven.com/license). The image files are bundled by esbuild. No external texture service is needed to play.

## Flight

Hold W to accelerate and release to glide. Steer with A and D, climb with Space, dive with S, brake with X and boost with Shift. The arrow keys also work. Descend onto buildings or moving traffic to land. Press Space to launch again. Mobile players can use the on-screen buttons.

Drag the view to look around, then release to recenter. Scroll to zoom. H hides the display. T switches between golden hour, night and clear skies. Escape pauses. R resets the flight.

M opens fast travel and the route selector. Pick a destination or click the map to start a free flight. Track down twelve bagels or choose one of the six timed courses. Fly into the first ring to start the timer. Personal bests and collected bagels use browser storage when available.

## City data

The game uses an offline extract of NYC Open Data. The local grid is measured in meters, rotated to follow the main avenues and centered near the Empire State Building. The in-game compass uses geographic north. The model includes Manhattan borough geometry and simplifies coastlines and building perimeters. Heights are derived from roof measurements with fallback heights for missing values. Water features, bridges, landmark details, rooftop props, pedestrians and traffic are stylized. Trees combine surveyed locations with generated park plantings. The terrain is flat and the map does not model interiors. Neighboring boroughs serve as background.

- [NYC building outlines and roof heights](https://data.cityofnewyork.us/d/5zhs-2jue)
- [Street centerlines](https://data.cityofnewyork.us/d/inkn-q76z)
- [Borough boundaries](https://data.cityofnewyork.us/d/gthc-hcne)
- [Park properties](https://data.cityofnewyork.us/d/enfh-gkve)
- [Neighborhood tabulation areas](https://data.cityofnewyork.us/d/9nt8-h7nd)
- [2015 street tree census](https://data.cityofnewyork.us/d/uvpi-gqnh)

- [PLUTO tax lots](https://data.cityofnewyork.us/d/64uk-42ks)
- [Landmarks and historic districts](https://data.cityofnewyork.us/d/gpmc-yuvp)
- [Restaurant inspection records](https://data.cityofnewyork.us/d/43nn-pn8j)
- [Issued licenses](https://data.cityofnewyork.us/d/w7w3-xahh)
- [NYC 2024 aerial survey](https://tiles.arcgis.com/tiles/yG5s3afENB5iO9fj/arcgis/rest/services/NYC_Orthos_2024/MapServer)

Of 45,169 building footprints, 45,115 matched a tax lot and 13,925 matched landmark database entries. The directory includes 5,379 municipal business matches and 7,176 additional Overture matches before display filtering. See Sources.md for references, credits and the block browser. Street-facing edges are estimated from street centerlines and addresses. Construction year, building class, retail area, floor count, district and recorded materials guide façade generation. Aerial brightness sampled near a point inside each footprint influences roof tones. Trees, shadows and adjacent buildings can affect samples. No aerial photographs are bundled.

## Build

Use Node.js 22 or later. Run npm ci followed by node make.cjs. The result is Flyby NYC.html. No server or API key is required. Edit game.js for the renderer and game logic, base.html for controls and styles, and city.json for the converted map. Coordinates in city.json are flattened x, z pairs. B holds height, construction year and outline. S holds street name, width, class, direction and centerline. T holds tree coordinates and height. L, P and N hold land, parks and neighborhoods. Three.js is distributed under the included MIT license.

The details array parallels B. Each record contains address, building class, retail flag, floor count, neighborhood index, material, roof sample, frontage indices, business names, historic district architectural style and optional Overture storefront display codes. The taxBlocks array contains corresponding Manhattan block numbers.
