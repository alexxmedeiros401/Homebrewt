#!/usr/bin/env node
// Node 22.18+ runs the TypeScript sources directly (type stripping). Install with "npm link" from a clone of this
// repo: Node won't strip types inside node_modules, so a plain "npm install -g" from the registry isn't supported yet.
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  console.error(`Homebrewt needs Node 22.18 or newer (you have ${process.versions.node}).`);
  process.exit(1);
}
await import('../src/cli.ts');
