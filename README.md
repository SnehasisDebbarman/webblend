# WebBlend Studio

A local-first, performance-focused 3D modeling editor that runs entirely in a browser. This is an original editor, not a Blender clone.

## Run locally

Node.js 22.12+ or 24 is recommended.

```sh
npm ci
npm run dev
npm run check
```

## Initial editor

- Six primitives, perspective viewport, camera orbit/pan/zoom and selection.
- Move, rotate, scale with numeric fields and transform gizmos; optional snapping.
- Object hierarchy, visibility, duplicate, delete; basic PBR materials.
- Undo/redo, local recovery, validated portable project JSON and visible-mesh GLB export.
- Responsive layout and keyboard shortcuts.

## Architecture

- TypeScript + Three.js + Vite, no backend or React reconciliation in the viewport.
- Demand-driven WebGL rendering (no continuously running frame loop), capped pixel ratio.
- Shared primitive geometry; dispose deleted object materials; lazy-load GLB exporter.
- Versioned scene documents, finite-value validation, bounded undo/redo, local autosave.
- Project data remains on the device in this release; download project JSON for backup.
- UI degrades to property editing if WebGL 2 is unavailable.

## Quality

CI runs strict TypeScript, Node’s built-in unit tests, a production build, and a gzip bundle-size gate. See [performance and reliability targets](docs/quality.md) and the [roadmap](docs/roadmap.md).

## Limitations

Prototype: primitive editor only, 1,000 object safety limit (not a guaranteed performance capacity), no mesh-topology editing, imported GLB/OBJ, animation, textures, realistic shadows, cloud synchronization, or native .blend support. GPU performance needs real-device benchmarks. Local storage is not a substitute for independent backups. Use desktop keyboard/mouse for precise modeling.

