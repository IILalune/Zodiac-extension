# Contributing to Zodiac

Found a file that should be linked but isn’t? A tiny example helps more than an entire project. For example, show the folder layout, the import or wiki link, and the connection you expected. Use sample data and leave private notes out.

For a larger change, open an issue first so the design can be discussed. For security concerns, follow [SECURITY.md](SECURITY.md).

## Make a change

1. Fork the repository and create a branch from `Projects`.
2. Use Node.js 22 and npm. Run `npm ci` in the repository root.
3. Edit the source in `src/`. Run `npm run build` to regenerate `dist/`.
4. Run `npm test`. For graph or editor changes, run the relevant browser test with Chrome installed, for example `node src/tests/hover.test.js` after building.
5. Open a pull request against `Projects`. Describe what changed and how you checked it. Include a screenshot for visual changes.

Keep sample projects small and use files you can share. Leave generated builds out of ordinary pull requests. Code is covered by the [MIT license](LICENSE). See [branding](BRANDING.md) for artwork and name permissions.
