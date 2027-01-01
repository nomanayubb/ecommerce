/** Small product photo for the admin lists. Photos that are a path ("/cs/...", "/uploads/...") live on the shop's own address, found from its API address. */
export function ProductThumb({ src, api }: { src?: string; api: string }) {
  const shop = api.replace("//api-", "//").replace("//api.", "//").replace(/\/api\/v1\/?$/, "");
  if (!src) return <span className="block h-10 w-10 rounded border border-line" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src.startsWith("/") ? `${shop}${src}` : src} alt="" loading="lazy" className="h-10 w-10 rounded border border-line bg-white object-contain" />;
}
