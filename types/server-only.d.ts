// Ambient declaration for the `server-only` marker module.
// Next.js aliases `server-only` to its own guard at build time (client bundles
// fail to compile if a server-only module is imported from a Client Component),
// but the bare specifier has no standalone type package installed here.
declare module "server-only";
