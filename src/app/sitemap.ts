import type { MetadataRoute } from "next";

const CANONICAL_ORIGIN = "https://thedecodernexus.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    {
      url: CANONICAL_ORIGIN,
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${CANONICAL_ORIGIN}/lite`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.8,
    },
  ];
}
