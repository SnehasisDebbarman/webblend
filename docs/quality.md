# Performance and reliability: P0 release gates

Targets are acceptance criteria, not results already achieved.

| Metric | Target |
| --- | --- |
| Total JS chunks (gzip, including deferred exporter) | <= 250 KiB |
| Idle rendering | 0 recurring frames after camera/scene settle |
| Input response | <= 100 ms p95 in the reference browser |
| Orbit, 100 basic objects | >= 55 FPS median on M1 Air, Chrome, 1080p |
| Orbit, 1,000 basic objects | >= 30 FPS median on M1 Air, Chrome, 1080p |
| Undo/redo | 40 committed edits, no corruption |
| Save/reload | exact round-trip of valid project metadata/object data |
| GPU context recovery | no lost project data; resume viewport after restoration |
| Unit tests and production build | required for merges |

## Measurement

Record version, hardware, browser, viewport size, device pixel ratio, object count, triangle count and draw calls. Measure warm orbit with 100/1,000 mixed primitives for 10 seconds, 3 runs. Record median and p95 frame time, p95 input latency and memory before/after 10 add/delete cycles. No unsupported device claims.

## Reliability strategy

Treat serialized project data as the source of truth. Do not allow malformed or unsupported projects to replace the current scene. Use a version field and migrations for format changes. Save on committed operations, debounce writes, and flush on page hide. Preserve unreadable saved data until an intentional edit; show quota/storage failures. Keep user-downloadable project backups. Never store credentials in the repository.

Next: move large scene serialization to a Worker/IndexedDB after measurement; add Playwright browser smoke checks, GLB roundtrip fixtures, context loss/reset and reload tests. Add instancing or batching only where profiling proves a bottleneck.
