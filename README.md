This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Build and deploy

This repo builds and attests the image only. `.github/workflows/build.yml` publishes
`ghcr.io/rrbanda/alt-ui@sha256:…` with a signed build attestation on every push to `main`.

Deployment lives entirely in the private repo **rrbanda/alt-infra**. To deploy:
1. Pin the digest in its `releases/images.yml`.
2. Run its `ansible/deploy.yml`.

That repo also holds the pod spec and the runtime config: the configmap and the
`altoguarda-ui-env` secret, injected at runtime (no key is baked into the image). The app is
served on 127.0.0.1:3000 on the host.
