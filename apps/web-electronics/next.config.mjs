/** @type {import('next').NextConfig} */
export default {
  // `npm run build:prod` sets NEXT_DIST_DIR so a measurement build never overwrites the dev server's .next folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Title, description and canonical must be inside <head> for Google: never stream them into <body> (Next does that by default for bots that run JavaScript).
  htmlLimitedBots: /.*/,
  images: { remotePatterns: [{ protocol: "https", hostname: "**" }] },
};
