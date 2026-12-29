# Continental Defense map data

## Playable locations

The world roster uses the U.S. Department of State’s [GENC table](https://fam.state.gov/fam/04FAH01/04FAH010830.html), checked December 29, 2026. Two-letter IDs are GENC codes. Only the 197 rows classified as independent appear as countries. The 66 other playable areas include dependencies, the separately listed French overseas regions, Taiwan, the West Bank and the Gaza Strip. The last two have distinct boundaries and geographic codes under [State Department guidance](https://fam.state.gov/fam/08FAM/08FAM040304.html) and in the [U.S. Census international database](https://www.census.gov/programs-surveys/international-programs/about/idb/countries-and-areas.html). The roster uses the current [Naoero](https://history.state.gov/countries/naoero) name.

Each location belongs to one gameplay group. North America includes Central America and the Caribbean. Oceania includes Australia and the Pacific islands. Russia is grouped with Europe, Turkey and the Caucasus with Asia, and Egypt with Africa. Separately coded overseas areas generally play in their geographic region. These groupings and the connections across water are game design choices.

[Antarctica](https://2021-2025.state.gov/antarctic/) has no national divisions. Its 16 playable sites use local three-letter IDs and locations from the [COMNAP Antarctic facilities inventory](https://github.com/PolarGeospatialCenter/comnap-antarctic-facilities/blob/master/dist/kml/COMNAP_Antarctic_Facilities_Master.kml). Connections represent fictional game routes. A station’s operator has no effect on territory.

## Map layers

- The U.S. Department of State, Office of the Geographer and Global Issues, publishes [World Polygons and Large Scale International Boundaries](https://data.geodata.state.gov/). The map uses the February 24, 2025 11.4 release, including the generalized World Polygons beta. It is a simplified game map. Shading indicates game state.
- `world.json` groups the G99_5 polygons by GENC code. Subdivisions share the parent’s location where appropriate. The polygon fills use simplified SVG paths with coordinates in hundredths of a degree east and south, omitting minor islands at this scale. Each location has a marker on a representative landmass, a silhouette view box and a size rank for label placement.
- `coast.json` overlays the matching shoreline and three LSIB line ranks. Its separate polar outline and station coordinates use a south polar azimuthal equidistant projection for Antarctica alone.
- `routes.ts` records each shared boundary or separation line once. Additional links cover islands, stations, crossings and continent pairs without a common border. These links have a distinct dotted map treatment. Changes to the order of locations and routes can affect saved mission replays.
- The world relief uses [Natural Earth Gray Earth, 1:50m](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-gray-earth/). The classic European operations retain their original Natural Earth map, projection and border order.
