import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/buvette', '/dashboard', '/unsubscribe'],
      },
    ],
    sitemap: 'https://seraingbuggyclub.cloud/sitemap.xml',
  };
}
