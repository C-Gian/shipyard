# Shipyard

A Windows 10 and 11 desktop dashboard that shows personal software projects at a glance: what they are, how far along they are, whether the online ones are alive, where they run and what they cost.

It is under construction: for now there is only the window, its protections and the updates. See [the specification](docs/SPEC.md).

## Installation

1. Download `Shipyard-Setup-x.y.z.exe` from the [latest release](https://github.com/C-Gian/shipyard/releases/latest).
2. Open it. Windows may show **"Windows protected your PC"**: choose **More info**, then **Run anyway**.
3. Shipyard installs for your user only, without administrator rights, and opens.

### Why Windows shows that warning

Shipyard has no digital signature: a certificate that Windows recognises costs money every year. Without one, Windows cannot tell who made the program and warns about every file that few people have downloaded. The warning does not mean that something was found.

Install Shipyard only from this repository's Releases page. The installer is built there by [GitHub Actions](.github/workflows/release.yml) from the public code, never on someone's PC.

### Updates

Settings > Updates > **Check for updates**. Shipyard downloads the new version from this repository's Releases and installs it when you choose **Restart to update**. Your data stays where it is.

## Development

You need [Node.js](https://nodejs.org) 24 or later, and Git.

```
npm install
npm run dev
```

`npm install` also turns on the check that stops a commit containing secrets, or made with a personal email address. `npm run check` runs every check, `npm run dist` builds the installer in `release/`.

The [Geist](https://github.com/vercel/geist-font) typeface is included under the [SIL Open Font License](src/renderer/src/assets/fonts/Geist-OFL.txt).
