// Sert la version web exportée (dist-web) ; toute adresse inconnue renvoie index.html (routes Expo Router).
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path, { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist-web');
const port = Number(process.env.PORT ?? 4173);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' };

createServer((req, res) => {
  const chemin = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  let fichier = join(racine, chemin);
  if (!fichier.startsWith(racine) || !existsSync(fichier) || statSync(fichier).isDirectory()) fichier = join(racine, 'index.html');
  res.writeHead(200, { 'Content-Type': types[extname(fichier)] ?? 'application/octet-stream' });
  createReadStream(fichier).pipe(res);
}).listen(port, () => console.log(`dist-web sur http://localhost:${port}`));
