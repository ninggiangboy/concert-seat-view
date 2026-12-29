# One continuous concert night

Status: completed on 2026-12-27, still waiting to be tried on a real phone. The user chose direction A on 2026-12-27, replacing "lit model, then lights out" and "no home page". Preview: `../visuals/ui-night-direction.html`.

## Scope
1. The page opens on the running show, with the show name in large type and one button leading to the seat map.
2. A dark seat map where every light is a free seat, six colours for six prices, with a view picture for each zone.
3. Seat selection screen: free seats glow on their own, the dome roof and the city are visible, with a view picture.
4. After choosing, the visitor gets a souvenir ticket printed with the exact view on screen, which can be saved to the device.

Not doing: payment, accounts, audio, multiple seats.

## Acceptance criteria
- The seat map and the zone are drawn at full Retina sharpness while at rest.
- No dropped frames when moving between steps; 60 fps on every screen on this machine.
- Going back stays fast: 0.85 / 0.75 / 1.05 seconds.
- The desktop, mobile and keyboard flows all complete; text reaches a 4.5:1 contrast ratio.
