# 3D concert seat picker, prototype guide

The page opens in the middle of a concert at National Stadium Singapore. Six concerts share the stadium, each with its own seat map, stage and prices: BTS, Taylor Swift, Ed Sheeran, Coldplay, Blackpink and Dải Sáng (fictional). A visitor picks a concert, flies up to a seat map where every light is a free seat, picks a block and a seat, sits in exactly that seat, then gets a souvenir ticket printed with the view. There is no backend, payment or account.

## Run it

| Task | Command |
|---|---|
| Develop, port 5183 | `pnpm dev` |
| Test the venue and the journey | `pnpm test` |
| Build the static site | `pnpm build` |
| Serve the build, port 5184 | `pnpm preview` |

`?show=<id>` picks the concert: `bts`, `taylor-swift`, `ed-sheeran`, `coldplay`, `blackpink` or `dai-sang` (default). Changing concert loads a new page, so each page builds one stage only.

A seat can be linked directly: `#147/15/10` is block 147, row 15, seat 10. A block with two prices has two ids, such as `#135-front` and `#135-back`. If the seat is sold, the link stops at the block.

## Add or change a concert

Each concert is one record in `src/venue/shows.ts`: prices, the price of each block, floor blocks, stage, light colours and sources.

1. Copy the prices and blocks from the seat map. `['135-138', 'VIP2', 'CAT1', 0.5]` means blocks 135 to 138, with the front half of the rows in VIP2 and the rest in CAT1.
2. Read the map a second time and fill in the `PLAN` table in `src/venue/venue.test.ts`. It is written separately on purpose, to catch copying mistakes.
3. Run `pnpm test`. It also fails when floor blocks overlap each other, the stage or a speaker tower.
4. Take the preview pictures for that concert (see below).

## Checks in a browser

The scripts use the Chrome installed on this machine and the built site, so run `pnpm build` and `pnpm preview` first. Close other tabs showing this site before measuring speed, because they share the graphics card.

- `node scripts/flow.mjs desktop coldplay`: clicks through one concert like a visitor, then switches to another one. Use `mobile` for a phone-sized screen.
- `node scripts/look.mjs`: looks around the full 360° and goes through the journey by keyboard.
- `node scripts/perf.mjs desktop bts`: measures frame rate at each step. Run it alone.
- `node scripts/hitches.mjs`: lists every stalled frame in each move between steps.
- `node scripts/soak.mjs`: measures for three minutes.

## Preview pictures

`public/views/<show>/` holds pictures of the running show taken from the middle of each block, plus `open.webp` (opening shot) and `card.webp` (picture in the list of concerts). After changing a stage, its light or its seats, take them again with `node scripts/bake-views.mjs <show>`. Two commands in parallel, `1/2` and `2/2`, take half the time. For the opening shot only: `node scripts/bake-views.mjs <show> 1/1 open`. Run `pnpm build` afterwards.

Add `?dpr=1.5` to the address to lock the resolution of the show while measuring. Normally the show lowers its own resolution when the device cannot keep up.

## Structure

- `src/venue/shows.ts` holds the data of each concert.
- `src/venue/venue.ts` builds the stadium for one concert (`createVenue`) and is the only source for blocks, rows, seats and availability. The map, the 3D seats and the eye position all read from it.
- `src/scene/stage.tsx` builds the stage, `screens.tsx` the LED screens of each concert, `lights.tsx` the lights and `performers.tsx` the people on stage. A stage is either at the closed end (`end`) or in the middle (`centre`).
- `src/scene/environment.ts` holds the shared light values and the song cues (`CUES`).
- `src/scene/director.tsx` decides when the lights go out, the roof closes, the show starts, and the crowd's lights turn into price colours.
- `src/scene/camera-poses.ts` and `camera-rig.tsx` handle framing, flights and picking seats. Durations are in `TIMES`.
- `src/ui/ticket.tsx` draws the souvenir ticket from the frame on screen. The picture shown and the one saved are the same.

`src/scene/pipeline.tsx` keeps two sets of buffers: a full Retina one for the resting map and block, and a lighter one for flights and the show. Do not merge them and resize instead, because each resize stalls for 80 to 280 ms.

Behind the loading screen, every look of the scene is drawn once (`warmUp`) so the graphics card is ready. Any new object that only appears during the show must also appear in this step, or the first seat a visitor opens will stall.

Keep `three` at 0.187.x until `postprocessing` supports a newer version.

## What is real and what is estimated

- **From published figures:** the dome is 310 m wide and 83 m high, the stadium holds about 55,000 people, and the stands have three levels.
- **From the seat maps of the five real concerts:** prices, the price of each block, names of floor blocks, the shape of stages and runways, and the relative position of speaker towers and mixing desks. These maps are not drawn to scale.
- **From the same maps, for the building:** the open end is behind blocks 101 and 150. Level 4 runs from 405 to 446. Level 6 has only 606 to 620 and 631 to 645. Four corner tunnels create blocks 107A/B, 119A/B, 132A/B and 144A/B.
- **BTS is an exception:** its data comes from a fan transcription that has not been compared with an image of the official plan.
- **From photographs:** red and white seats, the sliding roof with LEDs, and the end that opens towards the city.
- **Estimated:** the row where a split block changes price, the size of floor blocks, slopes (kept below 34°), row counts, seats per block, every distance to the stage, the skyline, and eye height sitting (1.25 m above the step) and standing (1.62 m).
- **Simulated:** free and sold seats, pictures on the LED screens, lights and performers. For Dải Sáng the artist, date and prices are fictional too.
- **Left out:** Lady Gaga 2025 (the published map does not show the price of each block) and Bruno Mars 2024 (no map found).

The view from a seat has the same angle as the main lens of a phone (about 69° along the long side), so the stage looks as large as in photos taken from the seats.

Sources: [Arup](https://www.arup.com/projects/singapore_sports_hub), [Wikipedia](https://en.wikipedia.org/wiki/National_Stadium,_Singapore), seat maps on MustShareNews ([Taylor Swift, Coldplay, Blackpink](https://mustsharenews.com/national-stadium-best-seats/), [Ed Sheeran](https://mustsharenews.com/ed-sheeran-concert/)), the [BTS transcription](https://3d-bts-arirang-singapore.pages.dev/), and photos on [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:National_Stadium,_Singapore).

Photos on the LED screens are CC0. They are listed in `src/data/media-credits.ts` and under "About this project" on the page.
