# Concert seat view

Pick a seat at National Stadium Singapore and sit in it, in 3D, while the show is running.

![Opening shot of the Dải Sáng show](public/views/dai-sang/open.webp)

The page opens in the middle of a concert. Choose a concert, fly up to a seat map where every light is a free seat, pick a block and a seat, then look around from exactly that seat. At the end you get a souvenir ticket printed with your view.

This is a prototype that runs entirely in the browser. There is no backend, payment or account, and no real tickets are sold.

## The journey

| 1. Seat map: every light is a free seat | 2. Block: pick a seat |
|---|---|
| ![Seat map of the Dải Sáng show with prices per area](docs/images/seat-map.jpg) | ![Block 147 with free seats lit and one seat highlighted](docs/images/block.jpg) |
| **3. Seat: look around from exactly there** | **4. Ticket: keep the view as a souvenir** |
| ![View of the stage from block 147, row 15, seat 9](docs/images/seat-view.jpg) | ![Souvenir ticket for block 147, row 15, seat 9](docs/images/ticket.jpg) |

It works on a phone too, shown here with the Ed Sheeran stage in the middle of the stadium:

| Seat map | Block | Seat | Ticket |
|---|---|---|---|
| ![Seat map on a phone](docs/images/phone-map.jpg) | ![Floor block PC2 on a phone](docs/images/phone-block.jpg) | ![View from the seat on a phone](docs/images/phone-seat-view.jpg) | ![Souvenir ticket on a phone](docs/images/phone-ticket.jpg) |

## Concerts

| Concert | Tour | `?show=` |
|---|---|---|
| Dải Sáng (fictional, default) | An Miên | `dai-sang` |
| BTS | Arirang | `bts` |
| Taylor Swift | The Eras Tour | `taylor-swift` |
| Ed Sheeran | +–=÷× Tour | `ed-sheeran` |
| Coldplay | Music of the Spheres | `coldplay` |
| Blackpink | Born Pink | `blackpink` |

| BTS | Taylor Swift | Ed Sheeran |
|---|---|---|
| ![Opening shot of the BTS concert](public/views/bts/open.webp) | ![Opening shot of the Taylor Swift concert](public/views/taylor-swift/open.webp) | ![Opening shot of the Ed Sheeran concert](public/views/ed-sheeran/open.webp) |
| **Coldplay** | **Blackpink** | **Dải Sáng** |
| ![Opening shot of the Coldplay concert](public/views/coldplay/open.webp) | ![Opening shot of the Blackpink concert](public/views/blackpink/open.webp) | ![Opening shot of the Dải Sáng concert](public/views/dai-sang/open.webp) |

For the real concerts, prices, blocks and stage shapes follow seat maps found online. Free seats, screens and lighting are simulated, and many distances are estimates. See [what is real and what is estimated](docs/prototype-guide.md#what-is-real-and-what-is-estimated).

## Getting started

You need [pnpm](https://pnpm.io) and Node.js 22.12 or later in the 22 line, 24, or 26 and later.

```sh
pnpm install
pnpm dev
```

Then open <http://localhost:5183>. Add `?show=coldplay` to choose a concert, or a seat such as `#147/15/10` (block, row, seat) to go straight to it.

| Command | What it does |
|---|---|
| `pnpm dev` | Development server on port 5183 |
| `pnpm test` | Tests for the seat data and the journey |
| `pnpm typecheck` | Type check only |
| `pnpm build` | Type check, then build the static site into `dist/` |
| `pnpm preview` | Serve the build on port 5184 |
| `pnpm run deploy` | Build and publish to <https://concert-seat-view.ninggiangboy.com> (needs `cf auth login`) |

## Project layout

| Path | Contents |
|---|---|
| `src/venue/` | Concert data and the stadium model: blocks, rows, seats, availability |
| `src/scene/` | The 3D scene: stage, crowd, lights, screens, camera |
| `src/ui/` | Interface over the scene, and the souvenir ticket |
| `src/store.ts` | State of the journey |
| `public/views/` | Preview pictures taken from each block |
| `scripts/` | Browser checks, speed measurements and preview baking |

Built with React, Three.js through React Three Fiber, Zustand, Vite and TypeScript.

The [prototype guide](docs/prototype-guide.md) explains how to add a concert, run the browser checks, bake the preview pictures and work on the scene.

## Credits

Seat map and stadium sources are listed in the [prototype guide](docs/prototype-guide.md#what-is-real-and-what-is-estimated). Photos on the stage screens are CC0 from Wikimedia Commons, listed in [`src/data/media-credits.ts`](src/data/media-credits.ts).
