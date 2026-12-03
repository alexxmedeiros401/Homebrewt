<p align="center">
  <img src="./assets/prod/t3-black-web-icon-192x192.png" width="80" height="80" alt="Homebrewt logo" />
</p>

<h1 align="center">Homebrewt</h1>

<p align="center">Make games with AI and publish them to Homebrew Arcade.</p>

> **Homebrewt is an unofficial fork based on the [T3 Code](https://github.com/pingdotgg/t3code) source code.**
> It is not affiliated with, endorsed by, or maintained by T3 Tools, Inc. "T3 Code" and the T3 marks belong to
> T3 Tools, Inc.; Homebrewt uses its own name, logo and icons.

Homebrewt runs the coding agents already on your computer (Claude Code, Codex and others) and points them at making
games: a game beside the chat, playtesting, art and sound, and one-click test builds on Homebrew Arcade. You bring
your own AI subscription; Homebrewt sells nothing on top of it.

## What's here

| Folder                                                   | What it is                                                                                                                         |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `apps/server`, `apps/web`, `apps/desktop`, `apps/mobile` | The app: T3 Code's server, web, desktop and phone clients, renamed and restyled as Homebrewt                                       |
| `kit/`                                                   | The Homebrewt kit: the `hb` command (Godot web export, play server, size check, pack build and publish), game templates and skills |
| `packages/`                                              | Shared code from T3 Code                                                                                                           |

Homebrewt installs beside T3 Code without touching it: its own data folder (`~/.homebrewt`), app id
(`com.homebrewt.app`), link scheme (`homebrewt://`) and terminal command (`homebrewt`).

## Develop

Requirements: [Vite+](https://viteplus.dev/guide/) (`vp`), which provides the pinned Node version.

```sh
vp i
vp run dev
```

Open the pairing URL the dev runner prints. More in [docs/operations/00_development.md](./docs/operations/00_development.md).

The kit has its own README: [kit/README.md](./kit/README.md).

## Upstream

`upstream` is [pingdotgg/t3code](https://github.com/pingdotgg/t3code); its full history is mirrored on the
`upstream-mirror` branch here. Pull in their work with:

```sh
git remote add upstream https://github.com/pingdotgg/t3code
git fetch upstream main
git merge upstream/main
vp run homebrewt:rename                               # put the Homebrewt name back
vp run i18n:generate                                  # in apps/web, apps/mobile and apps/desktop
vp run homebrewt:rename --i18n upstream/main          # carry upstream's translations over
vp fmt apps/*/src/i18n/translations
```

Homebrewt keeps upstream's code paths and component names where it can (for example `T3Wordmark` now draws the
Homebrewt mark) so merges stay small.

## License

MIT, like the T3 Code source code it is based on. See [LICENSE](./LICENSE). The MIT license covers code only; see
[TRADEMARK.md](./TRADEMARK.md) for T3 Tools' trademark policy, which this fork follows.
