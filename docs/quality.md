# Performance and reliability: P0 release gates

Targets are acceptance criteria, not results already achieved.

| Metric | Target |
| --- | --- |
| Total JS chunks (gzip, including deferred import/export) | <= 250 KiB |
| Idle rendering | 0 recurring frames after camera/scene settle |
| Input response | <= 100 ms p95 in the reference browser |
| Orbit, 100 basic objects | >= 55 FPS median on M1 Air, Chrome, 1080p |
| Orbit, 1,000 basic objects | >= 30 FPS median on M1 Air, Chrome, 1080p |
| Undo/redo | Up to 40 commits (mesh asset memory budget), no corruption |
| Save/reload | exact round-trip of valid project metadata/object data |
| GPU context recovery | no lost project data; resume viewport after restoration |
| Unit tests and production build | required for merges |

## Measurement

Record version, hardware, browser, viewport size, device pixel ratio, object count, triangle count and draw calls. Measure warm orbit with 100/1,000 mixed primitives for 10 seconds, 3 runs. Record median and p95 frame time, p95 input latency and memory before/after 10 add/delete cycles. No unsupported device claims.

## Reliability strategy

Treat serialized project data as the source of truth. Do not allow malformed or unsupported projects to replace the current scene. Use a version field and migrations for format changes. Save on committed operations, debounce writes, and request a flush on page hide. Use transactional IndexedDB current/previous snapshots, migrate old local data, and report recovery or quota failures. Keep user-downloadable project backups. Never store credentials in the repository.

Next: add Playwright browser smoke checks, GLB export/import interoperability tests, concurrent-tab protection, context loss/reset and reload tests. Profile serialization; move expensive processing to Workers if measurement warrants. Add instancing or batching only where profiling proves a bottleneck.
