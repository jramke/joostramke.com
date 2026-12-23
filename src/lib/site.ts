export const site = {
    name: 'Joost Ramke',
    title: 'Joost Ramke – Design Engineer',
    description: "Hello I'm Joost, a designer and developer crafting digital experiences.",
    keywords:
        'Joost, Ramke, Joost Ramke, Portfolio, Design Engineer, Developer, Designer, Photographer',
    url: 'https://joostramke.com',
    ogImage: 'https://joostramke.com/og.png',
};

export interface Page {
    href: string;
    title: string;
    target?: '_blank';
}

export const pages = {
    home: { href: '/', title: 'Home' },
    projects: { href: '/projects', title: 'Projects' },
    crafts: { href: 'https://crafts.joostramke.com', title: 'Crafts', target: '_blank' },
    gallery: { href: '/gallery', title: 'Gallery' },
    about: { href: '/about', title: 'About' },
    cv: { href: 'https://cv.joostramke.com', title: 'CV', target: '_blank' },

    colophon: { href: '/colophon', title: 'Colophon' },
    privacy: { href: '/privacy', title: 'Privacy' },
    imprint: { href: '/imprint', title: 'Imprint' },

    twitter: { href: 'https://twitter.com/jstrmk_', title: 'x.com', target: '_blank' },
    github: { href: 'https://github.com/jramke', title: 'Github', target: '_blank' },
    instagram: { href: 'https://instagram.com/jstrmk', title: 'Instagram', target: '_blank' },
    email: { href: 'mailto:hey@joostramke.com', title: 'Email' },
} satisfies Record<string, Page>;

const { home, projects, crafts, gallery, about, cv, colophon, privacy, imprint } = pages;

export const mainPages: Page[] = [projects, crafts, gallery, about];
export const offcanvasPages: Page[] = [...mainPages, cv, colophon];
export const footerPages: Page[] = [home, ...mainPages, cv];
export const legalPages: Page[] = [colophon, privacy, imprint];
export const socialPages: Page[] = [pages.twitter, pages.github, pages.instagram, pages.email];

export const emailAddress = pages.email.href.replace('mailto:', '');
