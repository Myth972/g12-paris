// Restaure les couvertures de galerie legacy dont l'URL en base commence
// par /uploads/… (fichiers écrits sur le disque local en dev, absents du
// déploiement Vercel → 404 en production).
//
// Les images sources sont versionnées en base64 (client/legacy-covers/)
// et décodées + converties en PNG optimisé dans dist/public/uploads/…
// après le build Vite, aux chemins exacts référencés en base : aucune
// modification de base nécessaire. À retirer une fois les couvertures
// ré-uploadées via l'admin (Vercel Blob) et les URLs en base mises à jour.
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const COVERS = [
  {
    source: "client/legacy-covers/psaume-9-2.jpg.b64",
    output:
      "dist/public/uploads/gallery/covers/1781377936945-Psaume 9.2.png",
  },
  {
    source: "client/legacy-covers/matthieu-19-26.jpg.b64",
    output:
      "dist/public/uploads/gallery/covers/1781377979937-Matthieu 19.26.png",
  },
];

for (const cover of COVERS) {
  const base64 = await readFile(cover.source, "utf8");
  const jpeg = Buffer.from(base64.replace(/\s/g, ""), "base64");
  await mkdir(path.dirname(cover.output), { recursive: true });
  await sharp(jpeg)
    .png({ palette: true, quality: 85, compressionLevel: 9 })
    .toFile(cover.output);
  console.log(`legacy cover restored: ${cover.output}`);
}
