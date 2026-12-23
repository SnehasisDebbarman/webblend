# WebBlend Studio

A local-first, performance-focused 3D modeling editor that runs entirely in a browser. This is an original editor, not a Blender clone.

## Run locally

Node.js 22.12+ or 24 is recommended.

```sh
npm ci
npm run dev
npm run check
```

## v0.2 — editor features

- Ten primitives; 3D viewport, camera orbit/pan/zoom and selection.
- Perspective and six aligned orthographic views; solid/wireframe visual modes.
- Move, rotate, scale with numeric fields and gizmos; grid snapping, local/world axes, reset transform, and world-space bounding dimensions.
- Search scene objects, isolate, show all, rename, hide, duplicate, delete and basic opaque PBR materials.
- Undo/redo, IndexedDB autosave with one previous-save recovery snapshot, v1 migration, and validated portable project JSON.
- Import static, self-contained untextured GLB 2.0 triangle meshes; export visible meshes as GLB without exporting the viewport wireframe setting.
- Responsive layout and keyboard shortcuts (G, R, S, F, H, 1–4, Delete and Ctrl/⌘+Z).

### GLB import limits

8 MiB maximum GLB file, up to 180,000 imported vertices and 540,000 imported indices per scene (including duplicates); 1,000 total scene objects. Imported hierarchy transforms are baked into centered meshes. The initial importer rejects external resources, textures, non-triangle meshes, animation, skins, morph targets, sparse accessors, glTF extensions, mirrored transforms, transparent/emissive and vertex-color materials. Projects containing these features require conversion to supported static opaque geometry first. Do not treat this as arbitrary Blender-file compatibility.

## Architecture

- TypeScript + Three.js + Vite; no backend or React reconciliation in the viewport.
- Demand-driven WebGL rendering (no continuously running frame loop), capped pixel ratio.
- Shared primitive and imported geometry; dispose removed materials/unused assets; lazy-load GLB importer/exporter.
- Versioned scene documents, finite-value validation, immutable shared mesh assets, bounded 40-edit undo memory (large mesh history may be pruned earlier).
- IndexedDB transactional current/previous saves, fallback to legacy localStorage, and independent downloadable JSON backups. Same-origin browser storage may be cleared by the browser. Cross-tab conflict detection is not yet implemented; edit in one tab.
- UI degrades to property editing if WebGL 2 is unavailable.

## Quality

CI runs strict TypeScript, unit/integration tests, a production build, and a gzip bundle-size gate for all JS. See [performance and reliability targets](docs/quality.md) and the [roadmap](docs/roadmap.md).

## Remaining limitations

No editable mesh topology, textures, animation, native .blend support, cloud collaboration, or realistic lighting/shadows. GPU performance and UI interaction still require real-device benchmarks. Use desktop keyboard/mouse for precise modeling.
