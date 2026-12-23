import type { APIRoute } from 'astro';
import { getProjects } from '@/lib/projects';
import { site } from '@/lib/site';

const pages = ['about', 'gallery', 'crafts', 'projects', 'colophon', 'privacy', 'imprint'];

export const GET: APIRoute = async () => {
    const projects = (await getProjects()).map(({ id }) => `projects/${id}`);
    const urls = [site.url, ...[...pages, ...projects].map(path => `${site.url}/${path}`)];

    return new Response(
        `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `    <url><loc>${url}</loc><priority>0.5</priority></url>`).join('\n')}
</urlset>
`,
        { headers: { 'Content-Type': 'application/xml' } }
    );
};
