import { getCollection } from 'astro:content';

/** Every project to show, the newest first. */
export async function getProjects() {
    const projects = await getCollection(
        'projects',
        ({ data }) => import.meta.env.DEV || !data.hidden
    );
    return projects.toSorted((a, b) => b.data.date.getTime() - a.data.date.getTime());
}
