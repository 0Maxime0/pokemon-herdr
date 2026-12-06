# Third-party notices

The `pokedex-spaces`, `pokedex-agents`, `pokedex-tabs` and `pokedex-pane`
mods derive from Herdr's shipped native mods, through the personal clones
recorded in their `mod.json` files. Their changes adapt the presentation to
the Pokedex device palette, pixel typography and Pokemon agent scenes.
Original source attribution comments and clone metadata are retained.

The inherited Herdr source license is included in
[LICENSE-APACHE-2.0.txt](LICENSE-APACHE-2.0.txt). This notice does not apply
that license to separately licensed font files, Pokemon artwork or trademarks.

- PxPlus IBM VGA font terms:
  [LICENSE-PxPlus.txt](mods/pokedex-spaces/fonts/LICENSE-PxPlus.txt), CC BY-SA 4.0.
- Pixelated MS Sans Serif Regular/Bold: lou 2017, FontStruct, CC BY-SA 3.0;
  [LICENSE-MSSansSerif.txt](mods/pokedex-spaces/fonts/LICENSE-MSSansSerif.txt).
- Pokemon sprites were inherited unchanged from the existing personal
  layout. The shiny sprites in `mods/pokedex-agents/pokemon/shiny/` are the
  PokeAPI sprites repository's `sprites/pokemon/shiny/<id>.png`, unchanged.
  The animation frames in `mods/pokedex-agents/pokemon/anim/<id>/` were cut by
  `scripts/anim-frames.py` from the same repository's
  `sprites/pokemon/versions/generation-v/black-white/animated/<id>.gif`
  (up to 12 frames each, cropped and scaled 2x).
  This package does not grant rights to Pokemon artwork or names.
