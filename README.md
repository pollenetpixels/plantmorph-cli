# plantmorph

Find a real plant species at real scale and put its free 3D model in your project.

```sh
npx plantmorph search acer
npx plantmorph add acer-palmatum
```

```
Acer palmatum (Érable palmé du Japon): saved models/acer-palmatum-eco.glb (1080 KB)
Real size 4.05 m tall, 4.9 m wide. Metres, y up, origin at the collar: do not scale it.
SketchUp: File > Import, pick the .glb. three.js: new GLTFLoader().load('/models/acer-palmatum-eco.glb', (gltf) => scene.add(gltf.scene));
Credit (CC BY 4.0): Acer palmatum by PlantMorph (https://plantmorph.com/plantes/acer-palmatum), CC BY 4.0
```

No install, no account, no key. More than 500 species for landscape design: trees, shrubs, perennials, grasses, groundcovers and climbers, each with its botanical name and its real size. The GLB imports into **SketchUp** (File > Import), Blender, Twinmotion, Enscape, Unreal, Unity, Godot and three.js. Browse them on [plantmorph.com](https://plantmorph.com/plantes/) or in the [public catalogue](https://github.com/pollenetpixels/plantmorph-catalog).

## Commands

| Command | What it does |
|---|---|
| `plantmorph search <words>` | Find species by botanical name (genus, species, cultivar), English or French name, family or synonym |
| `plantmorph add <id or words>` | Save the free Éco GLB of one species in your project |
| `plantmorph info <id>` | Size, flowering, botanical status, page and credit line |
| `plantmorph packs` | Selections by type of project (town garden, country hedge…) |

| Option | Meaning |
|---|---|
| `--type <t>` | `trees`, `shrubs`, `perennials`, `grasses`, `groundcovers`, `climbers` |
| `--flowering <m>` | In flower that month: `6`, `june` or `juin` |
| `--max-height <m>`, `--max-width <m>` | Measured model at most this size, in metres |
| `--pack <id>` | Only the species of one pack |
| `--limit <n>` | Search results, 1 to 200 (default 10) |
| `--dir <path>` | Where to save. Default `public/models` if there is a `public` folder, otherwise `models` |
| `--first` | Take the best match instead of listing the candidates |
| `--force` | Replace a file that is already there |
| `--json` | Machine-readable output |

```sh
npx plantmorph search lavender
npx plantmorph search --type shrubs --flowering june --max-height 1.5
npx plantmorph search --pack ville --limit 50 --json
```

## In scripts and agents

Nothing waits for a person. If words match more than one species, `add` lists the ids and stops: search first and add by id, or pass `--first`. Use `--json` for structured output; every result carries `model_url`, `size_m`, `status` and `credit`.

| Exit code | Meaning |
|---|---|
| 0 | Done |
| 1 | Failed, or no species found |
| 2 | Bad usage, or more than one match |
| 3 | Needs PlantMorph Pro (another format, season or quality) |

Three rules, also given in [llms.txt](https://plantmorph.com/llms.txt):

- **Real scale.** Metres, y up, origin at the collar (the base of the plant). Never rescale a plant to fit: a smaller plant is another growth stage.
- **Never substitute a species.** If the one you need is missing, say so and [ask for it](https://github.com/pollenetpixels/plantmorph-catalog/issues).
- **Botanical status.** Some models are “from model knowledge, not botanically validated”; the output says so. Hardiness is not recorded, and exposure and soil are known for part of the species only: check them for the site.

## What you get

The free Éco model of each species, at the stage and season of its sheet. Other seasons, ages, habits, the 2D plan and the low poly, Standard and Détail qualities are part of [PlantMorph Pro](https://plantmorph.com/offres); the [studio](https://plantmorph.com/bibliotheque) shows them all on screen for free.

## Licence

This tool is MIT licensed. **The models are not**: they have [their own terms](https://plantmorph.com/conditions-beta). The free Éco model of every species is yours under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) or the PlantMorph licence, whichever suits you: use it, change it, share it or sell it, commercially too, keeping its credit line under CC BY, or without any credit under the PlantMorph licence as long as you do not redistribute the file itself. The one thing not allowed: using PlantMorph to build or train a commercial 3D asset generator.

---

Made by [Pollen & Pixels](https://pollenetpixels.com). En français : [plantmorph.com](https://plantmorph.com/plantes/).
