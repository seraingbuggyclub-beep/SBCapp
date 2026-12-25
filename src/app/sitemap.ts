import type { MetadataRoute } from 'next';

const BASE_URL = 'https://seraingbuggyclub.cloud';

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    { path: '/', priority: 1, changeFrequency: 'daily' as const },
    { path: '/adhesion', priority: 0.9, changeFrequency: 'monthly' as const },
    { path: '/events', priority: 0.8, changeFrequency: 'weekly' as const },
    { path: '/check-in', priority: 0.7, changeFrequency: 'daily' as const },
    { path: '/pit-lane', priority: 0.7, changeFrequency: 'weekly' as const },
    { path: '/confidentialite', priority: 0.3, changeFrequency: 'yearly' as const },
    { path: '/mentions-legales', priority: 0.3, changeFrequency: 'yearly' as const },
  ];

  return routes.map((route) => ({
    url: `${BASE_URL}${route.path}`,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
