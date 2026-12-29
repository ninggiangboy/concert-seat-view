# 3D concert seat picker prototype at National Stadium Singapore

Status: build complete; still to do: measure on a real phone and publish a public link

**Required outcome:** a flat seat map, zones as a 3D model, then the lights go out and the concert is seen in 360° from exactly the chosen seat.
**Not doing:** home page, payment, accounts, backend, audio, multi-seat selection, photo-realistic people.
**Constraints:** desktop first, mobile completes the whole flow; `three` 0.187.x, React < 19.4; Vietnamese interface; fictional show and prices; one 3D scene for all three steps.
**Reference:** `plans/visuals/explain-concert-seat-view-preview.html` (approved, venue changed to National Stadium).

## Steps
- [x] Venue data and geometry tests
- [x] Stands, seats, dome roof, stage, crowd, skyline
- [x] Camera and transitions in both directions
- [x] Interface, keyboard, mobile, reduced motion
- [x] Performance measurement, visual review, build

## Done criteria
- [x] Every zone on sale is clickable, every free seat opens a view from that seat's coordinates
- [x] Moving forward and back does not reload the page
- [x] The view from a seat runs at 60 fps on a MacBook Air M2, measured for 3 minutes continuously
- [ ] The view from a seat runs at 30 fps or more on a phone (needs a real device)
- [x] At 375px the whole flow can be completed by touch
- [x] Images have a source and a license
- [ ] Public link (needs the user's account)
