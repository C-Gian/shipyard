# Shipyard

A Windows 10 and 11 desktop dashboard that shows personal software projects at a glance: what they are, how far along they are, whether the online ones are alive, where they run and what they cost.

It is under construction: for now there is only an empty window with its protections. See [the specification](docs/SPEC.md).

## Development

You need [Node.js](https://nodejs.org) 24 or later, and Git.

```
npm install
npm run dev
```

`npm install` also turns on the check that stops a commit containing secrets, or made with a personal email address. `npm run check` runs every check.

The [Geist](https://github.com/vercel/geist-font) typeface is included under the [SIL Open Font License](src/renderer/src/assets/fonts/Geist-OFL.txt).
