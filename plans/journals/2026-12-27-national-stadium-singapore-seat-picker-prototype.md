---
title: National Stadium Singapore seat picker prototype
date: 2026-12-27
summary: "Built the flow of seat map, 3D zone and view from the seat; 60 fps on a MacBook Air M2"
---

# National Stadium Singapore seat picker prototype

## What was done
A single 3D scene serves all three steps. The flat seat map is the stadium model itself, seen from above through a very long lens.

## Decisions
- A stand zone is viewed from the stage side, unlike the approved mockup (viewed from behind). The stands slope at 25 to 36 degrees, so the seat surfaces cannot be seen from behind. Floor zones are still viewed from behind.
- Red seats are free and folded white seats are sold, based on the stadium's real seat pattern.
- `three` stays at 0.187 because `postprocessing` does not accept 0.188 yet.

## Lessons
- The show scene was once entirely black because `pow` received a negative number in the beam light shader, and bloom spread the NaN across the whole screen.
- MSAA anti-aliasing costs about 5.5 ms per frame; turning it off while the screen is dark helps the show scene reach 60 fps.
- Nearby people and hidden seats once took more than 4 million triangles.

## Next
Measure on a real phone and choose where to host the public link.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
