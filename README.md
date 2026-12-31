# plantmorph

Find a real plant species at real scale and put its free 3D model in your project.

```sh
npx plantmorph search acer
npx plantmorph add acer-palmatum
```

```
Acer palmatum (Érable palmé du Japon): saved models/acer-palmatum-eco.glb (1955 KB)
Real size 4.71 m tall, 6.22 m wide. Metres, y up, origin at the collar: do not scale it.
SketchUp 2024 Pro or Studio: File > Import, pick the .glb. three.js: new GLTFLoader().load('/models/acer-palmatum-eco.glb', (gltf) => scene.add(gltf.scene));
Licence: free for personal and commercial projects, handing the project to a client included; a site or an app may host the models its scene shows; do not sell, share or re-host the file itself (https://plantmorph.com/conditions-beta)
Credit: Acer palmatum by PlantMorph (https://plantmorph.com/plantes/acer-palmatum)
```

No install, no account, no key. More than 860 species for landscape design: trees, shrubs, perennials, grasses, groundcovers and climbers, each with its botanical name and its real size. The GLB imports into **SketchUp** 2024 Pro or Studio (File > Import; [free extension](https://plantmorph.com/sketchup/plantmorph.rbz) for earlier versions), Blender, Twinmotion, Enscape, Unreal, Unity, Godot and three.js. Browse them on [plantmorph.com](https://plantmorph.com/plantes/) or in the [public catalogue](https://github.com/pollenetpixels/plantmorph-catalog).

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

The free Éco model of each species, at the stage and season of its sheet. Other seasons, ages, habits, the 2D plan and the low poly, Standard and Détail qualities are part of [PlantMorph Pro](https://plantmorph.com/offres) (coming soon, not on sale yet); the [studio](https://plantmorph.com/bibliotheque) shows them all on screen for free.

## Licence

This tool is MIT licensed. **The models are not**: they are under the [PlantMorph licence](https://plantmorph.com/conditions-beta) (in French, with an [English summary](https://plantmorph.com/conditions-beta#licence-en)).

- **Free** in your personal and commercial projects, as many as you like: plans, images, videos, games, apps, work for clients. You may modify the models and hand over a project that contains them.
- **Not allowed**: selling, sharing or re-hosting the model files themselves, collecting them in bulk, or using them to create or train a 3D model generator.
- A site or an app that shows a scene may host the models of that scene, without offering them for download. Keep the files out of public repositories.
- A tool whose users pick plants loads each file from plantmorph.com, at its `model_url`, names itself in the `User-Agent` header and says the plants come from PlantMorph. A site or tool mainly meant to offer 3D models for download, ours alone or among others, needs a written agreement.
- Please credit PlantMorph when you publish (a request, not a condition): `add` prints the line to copy.

Éco files obtained from 13 December 2026 until this licence took over on 26 December 2026 were also offered under CC BY 4.0 and keep that licence, with its required credit line. The licence is written inside each file.

---

Made by [Pollen & Pixels](https://pollenetpixels.com). En français : [plantmorph.com](https://plantmorph.com/plantes/).
