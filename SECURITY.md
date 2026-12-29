# Security policy

Security fixes target the latest official release of Zodiac. If you are using a preview, check the [current build](README.md) first.

## Report a vulnerability

Use **Security → Report a vulnerability** on [GitHub](https://github.com/IILalune/Zodiac-extension/security/advisories/new) if available. If the button is missing, open an issue asking @IILalune for a private reporting channel. Leave the details out of the public issue.

Include your Zodiac and VS Code versions, operating system, the expected and observed behavior, and the smallest safe example that demonstrates the problem. Remove personal files, credentials and private paths. Please allow time for a fix before publishing technical details.

## Dependency checks

Run `npm audit` after `npm ci` to include development tools. Use `npm audit --omit=dev` to check only production dependencies. Report the package, affected version and advisory link.
