# CS2 map geometry pipeline

The match simulator accepts real map geometry only when it is exported from the installed Counter-Strike 2 build and converted to the versioned JSON contract in `src/mapGeometry.ts`.

## Export source data

1. Install/open Source 2 Viewer (ValveResourceFormat) and point it at the local CS2 installation.
2. Open the map package under `game/csgo/maps/<map>.vpk`, then select `maps/<map>.vmap_c` (do not use the `_vanity` package).
3. Export/decompile the map. Source 2 Viewer can export glTF for mesh inspection and decompile to VMAP for Hammer.
4. Extract collision-relevant surfaces, static props, floor heights, and named tactical landmarks from that same map/build.
5. Convert the extracted data into the JSON contract below. Do not normalize coordinates to 0..100; preserve Source 2 world units and the original axis orientation.

Source 2 Viewer documentation:
- https://s2v.app/ValveResourceFormat/guides/exporting-maps
- https://s2v.app/ValveResourceFormat/guides/format-support

## Runtime JSON contract

Each map export must contain:
- `schemaVersion: 1`
- `mapName`, `source: "source2viewer"`, `sourceBuild`, and `sourceHash`
- `coordinateSystem: "source2-world-units"`
- `walls`: vertical collision segments with bottom/top heights
- `objects`: 3D collision boxes and material/destructibility properties
- `tacticalAnchors`: A site, B site, mid, attack spawn, and defence spawn in world coordinates
- `floorRegions`: XY regions with their floor Z

Use `parseMapGeometryJson` / `hydrateMapGeometry` to validate and load the data. Invalid, normalized, incomplete, or unversioned exports are rejected; the importer never guesses a scale.

## Accuracy and limitations

A decompiled VMAP is not guaranteed to reproduce every original compiled detail. The exporter documents that some compiled information is lost. Therefore, the imported geometry must be checked against the in-game map and the exact CS2 build before being described as exact. Render meshes alone are not sufficient: collision surfaces, props, floor levels, ladders, ramps, doors, and navigation links must be extracted separately where applicable.

The repository does not include Valve's proprietary map packages or extracted official map datasets. Do not commit the game's original VPK/VMAP assets. Keep generated geometry exports local or distribute only data where the user has the rights to do so.

Until a validated dataset for a particular map is installed, that map remains in abstract tactical fallback mode. It must not be presented as a physically accurate CS2 map.
