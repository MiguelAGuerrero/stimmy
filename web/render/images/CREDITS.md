# Where the images come from

| Images | From | Licence |
| --- | --- | --- |
| smoke, wisp, moon, bubble, rays, ink, bloom, splat, enso, range, stars, high cloud, pool light, foil, marble, opal, paper, velvet | made for stimmy, by a script (velvet by `velvet.py`) | ours |
| fire, torch, column, incense, fireball, explosion, cloud, fog | [VFX image sequences](https://unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks) by Unity Labs Paris: Flame02, Flame03, DiscSmoke01, CandleSmoke01, FireBall02, Explosion02, Cloud01, WispySmoke01 | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| all the others | [Particle Pack 1.1](https://kenney.nl/assets/particle-pack) by Kenney Vleugels, with filter templates by Indigo Ray, Craig Nisbet, Zoltan Erdokovy, Heliagon, ThreeDee, Killst4r and Tim2501 | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |

`unity.py` makes the films from its flipbooks (`python3 unity.py <their .tga files> <out>`), and `kenney.py` makes the sheets from the pack: `python3 kenney.py <the pack's PNGs> <out>`. `ink.py` makes ink, bloom, splat, enso and range from nothing: `python3 ink.py <out>`.
