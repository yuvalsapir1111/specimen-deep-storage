# SPECIMEN: Deep Storage

**Play in your browser:** https://yuvalsapir1111.github.io/specimen-deep-storage/

A brutal, dark 2D side-scroller. You are a spore that escapes its cage in an underground facility. Possess a scientist, mutate into something worse, and fight your way through seven zones to the ship. About 15 minutes long.

Made by Yuval at OYO Studios.

## Controls

| Action | Keys |
|---|---|
| Move / climb | W A S D (arrow keys also work) |
| Leap / drop (spore), cling to a wall (every form) | Space (then W / S to climb) |
| Pounce / take / feed | E |
| Attack | J |
| Heavy attack (hold to crush) | hold J |
| Dodge | Shift |
| Special (mutant forms only): tap = lash, hold = scream (Choir) or charge (Abomination) | Q (W + Q lashes a light) |
| Show all controls for your current body | hold Tab |
| Restart | R |

Click the game once so it gets keyboard focus. Best played on desktop with sound on.

## Tech

Plain JavaScript and HTML5 Canvas, with no build step and no libraries. All art and sound are generated in code.

## Part 2 (v0.7): Level 2, Crash Site

The escape is now Level 1. After the launch, a cutscene shows the ship being shot down and the body torn into
five parts (2 arms, legs, chest, head). Level 2 is a stealth level at night in the desert canyon:

- You are a spore again with **no arms: no attacks** (J is locked until you win the right arm).
- Stay in the dark, climb the rock, and keep out of the **searchlights**: they call every soldier nearby.
- In the floodlit recovery camp, press **E** next to a crew member (or above one) to **hide inside** them.
  A host only hides you: you can't attack from inside. A / D walk, E gets out.
- Take the **right arm** from the glowing crate on the truck. Progress saves in localStorage; **C** on the title
  continues from Level 2.

Dev links: `#crash` (the cutscene, then Level 2), `#level2` (straight into Level 2). Level 2 numbers are in
`TUNE.crash` in `src/config.js`; the level itself is `src/crash.js`.
