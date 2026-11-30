/* SITES: edit this list when a subdomain goes live.
   status: 'live' | 'building' | 'planned' */
export const SITES = [
  { id: 'resume',    name: 'Résumé',      host: 'resume.roobinseo.com',    status: 'live',     accent: '--gold',
    text: 'Research, roles and results, written up like a physics paper. Prints cleanly to PDF.' },
  { id: 'pantheon',  name: 'Pantheon AI', host: 'pantheon.roobinseo.com',  status: 'building', accent: '--violet',
    text: 'My personal AI agents, each one handling a different part of my work and life.' },
  { id: 'studywith', name: 'studywith.',  host: 'studywith.roobinseo.com', status: 'live',     accent: '--green',
    text: "An unfinished understanding of the universe: my notes, library, thought lab and problems, open for anyone to learn alongside me." },
  { id: 'physics',   name: 'Physics lab', host: 'physics.roobinseo.com',   status: 'planned',  accent: '--blue',
    text: 'Practice problems and simulations, built for the fun of the physics.' },
  { id: 'demo',      name: 'Demos',       host: 'demo.roobinseo.com',      status: 'building', accent: '--coral',
    text: 'Software and physical products from my work and ventures, ready to try.' },
];
export const LABEL = { live: 'Live', building: 'Building', planned: 'Planned' };
export const MEMORIES = [{ id: 'home', text: 'Robin Seo' }, ...SITES.map(s => ({ id: s.id, text: s.name }))];
