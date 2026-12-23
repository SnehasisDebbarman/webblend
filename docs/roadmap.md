# Roadmap (performance first)

## Milestone 0 — editor foundation
- [x] TypeScript/Vite/Three.js, versioned scene model and strict validation
- [x] Primitive modeling, transforms, camera, inspector and selection
- [x] Local autosave, portable JSON, bounded undo, GLB export
- [x] Unit tests, type checks, build and CI workflow
- [ ] Real-browser smoke and M1/midrange Android baseline
- [x] Enforce a 250 KiB gzip total-JS budget
- [ ] Fix all measured baseline regressions

## Milestone 1 — reliability and large scenes
- IndexedDB with backup snapshots and recovery UI; asynchronous serialization
- Profile object-heavy scenes; spatial acceleration, instancing or batching when justified
- GPU and browser recovery, accessibility and touch input regression tests
- GLB import with supported-feature validation, memory/size limits and round-trip tests

## Milestone 2 — geometry modeling
- Worker-based robust topology/CSG; vertex, edge, face selection
- Extrude, inset, bevel, boolean and snapping semantics
- Test fixtures for degenerate edges, non-manifold meshes and undo correctness

## Milestone 3 — materials, architecture and collaboration
- Textures, lighting, camera views, optional quality rendering
- Architectural tools/furniture, optional native Blender conversion service
- Cloud project sync, authentication and conflict resolution

No heavy server or AI services in milestone 0. Benchmark and pass quality gates before expanding scope.
