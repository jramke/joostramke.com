import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

export default defineConfig({
    site: 'https://joostramke.com',
    // the output of the former SvelteKit build: `build/about.html`, served as `/about`
    outDir: './build',
    trailingSlash: 'never',
    build: { format: 'file' },
    // the default drops the space at a line break before an inline element, which prose is full of
    compressHTML: true,
    integrations: [mdx()],
    redirects: { '/crafts': 'https://crafts.joostramke.com' },
    vite: { plugins: [tailwindcss()] },
});
