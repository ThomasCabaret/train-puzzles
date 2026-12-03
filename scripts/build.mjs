import { mkdir, cp, writeFile } from 'node:fs/promises';
await mkdir('dist', { recursive: true });
for (const file of ['index.html', 'crossing.html', 'crossing-three.html', 'bridge.html', 'school.html', 'school-triangle.html', 'classic.html', 'assets', 'src', 'model', 'presentation']) await cp(file, `dist/${file}`, { recursive: true });
await writeFile('dist/.nojekyll', '');
console.log('Build statique créé dans dist/ (aucune dépendance, aucun service externe).');
