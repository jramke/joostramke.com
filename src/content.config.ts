import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const projects = defineCollection({
    loader: glob({ pattern: '*/index.mdx', base: './src/content/projects' }),
    schema: ({ image }) =>
        z.object({
            title: z.string(),
            date: z.coerce.date(),
            tags: z.array(z.enum(['Design', 'Development'])),
            client: z.string(),
            thumbnail: image(),
            thumbnailAlt: z.string().default(''),
            externalLink: z.url().optional(),
            githubLink: z.url().optional(),
            /** Shown in the slider on the home page. */
            highlight: z.boolean().default(false),
            /** Only shown in development. */
            hidden: z.boolean().default(false),
        }),
});

const gallery = defineCollection({
    loader: glob({ pattern: '*/index.md', base: './src/content/gallery' }),
    schema: ({ image }) => z.object({ image: image(), print: z.url() }),
});

export const collections = { projects, gallery };
