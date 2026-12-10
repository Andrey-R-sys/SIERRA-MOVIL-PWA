import { copyFileSync, cpSync, mkdirSync } from 'node:fs';
const destination = new URL('../public/vendor/leaflet/', import.meta.url);
mkdirSync(destination, { recursive: true });
for (const file of ['leaflet.js', 'leaflet.css']) copyFileSync(new URL('../node_modules/leaflet/dist/' + file, import.meta.url), new URL(file, destination));
copyFileSync(new URL('../node_modules/leaflet/LICENSE', import.meta.url), new URL('LICENSE', destination));
cpSync(new URL('../node_modules/leaflet/dist/images', import.meta.url), new URL('images', destination), { recursive: true });
