# Next.js App Router Example

This example consumes `open-loan-calculator`, `open-loan-calculator/react`, and `open-loan-calculator/styles.css` in Next.js App Router.

## Local Development & Build

In Next.js 16, **Turbopack** fails to resolve a `file:../..` symlink pointing outside the app directory (`Module not found` errors for subpath exports). The package `exports` map itself is valid; choose either supported workflow below:

### Option 1 — Local symlink with Webpack bundler

```bash
npm install
npx next build --webpack
```

### Option 2 — Packed tarball with default Turbopack bundler (matches npm consumers)

From the repository root:

```bash
npm run build
npm pack --pack-destination examples/nextjs-app
```

Then inside `examples/nextjs-app`:

1. Temporarily point `"open-loan-calculator"` in `package.json` to `"file:./open-loan-calculator-0.1.0.tgz"`.
2. Run:

```bash
npm install
npm run build
```

*(Remember to remove the temporary `.tgz` and restore `"file:../.."` before committing.)*
