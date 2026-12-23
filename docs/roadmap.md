# Roadmap (performance first)

## Milestone 0 — editor foundation
- [x] TypeScript/Vite/Three.js, versioned scene model and strict validation
- [x] Primitive modeling, transforms, camera, inspector and selection
- [x] Local autosave, portable JSON, bounded undo, GLB export
- [x] Unit tests, type checks, build and CI workflow
- [x] Enforce a 250 KiB gzip total-JS budget
- [ ] Real-browser smoke and M1/midrange Android baseline
- [ ] Fix all measured baseline regressions

## Milestone 1 — reliability and large scenes
- [x] IndexedDB transactional saves, one previous snapshot and recovery, v1 migration and integration tests
- [x] Static untextured GLB import, size limits, binary fixtures, GLB round-trip and project round-trip checks
- [x] Orthographic views, wireframe, scene filtering and isolation, local/world axes, reset and bounds
- [ ] Cross-tab conflict detection, recovery UI, real-browser storage/quota and context loss tests
- [ ] Profile object-heavy scenes; spatial acceleration, instancing or batching where justified
- [ ] Texture and broader GLB material support; import/export interoperability fixtures

## Milestone 2 — geometry modeling
- Worker-based robust topology/CSG; vertex, edge, face selection
- Extrude, inset, bevel, boolean and snapping semantics
- Test fixtures for degenerate edges, non-manifold meshes and undo correctness

## Milestone 3 — materials, architecture and collaboration
- Textures, lighting, camera views, optional quality rendering
- Architectural tools/furniture, optional native Blender conversion service
- Cloud project sync, authentication and conflict resolution

No heavy server or AI services in milestones 0–1. Benchmark and pass quality gates before expanding scope.
