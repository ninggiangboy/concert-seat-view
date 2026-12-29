# Real concerts in the same stadium

Status: done

**Outcome:** the prototype offers several concerts at National Stadium Singapore. Each one uses the block-to-price map, floor layout and stage of its own published seat plan.

**Concerts:** Taylor Swift (Eras), Coldplay (Music of the Spheres), Blackpink (Born Pink), Ed Sheeran (Mathematics), BTS (Arirang), plus the fictional Dải Sáng.

**Left out:** Lady Gaga 2025 (the published plan has no price per block) and Bruno Mars 2024 (no plan found).

**Constraints:** no artist photos or logos; real shows are labelled as past and the free seats as simulated; same flow, speed and controls as before.

## Work

1. `src/venue/shows.ts`: one record per concert, copied from the plans. Tests compare each block with the plan.
2. `src/venue/venue.ts`: one venue built from one concert. Tunnel blocks 107A/B, 119A/B, 132A/B, 144A/B; no blocks 621 to 630; blocks may be split between two prices; standing pens.
3. Scene: stage at the end or in the middle, own screens, light positions, performers, standing fans.
4. Interface: concerts on the opening screen, price list for up to 18 prices, texts and ticket per concert.
5. Previews baked per concert, scripts and guide updated.

## Accepted when

- Every block in every concert has the category of its plan, checked by test.
- No floor place overlaps a stage, tower or mixing desk.
- The journey works for every concert on desktop, and on a phone-sized screen.
- The show stays near 60 fps on the development machine.
