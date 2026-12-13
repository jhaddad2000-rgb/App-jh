// Build: compiles Tailwind and JSX ahead of time and inlines both into index.html.
// Usage: NODE_PATH=<dir with tailwindcss and @babel/standalone> node build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const require = createRequire(path.join(process.env.NODE_PATH || here, 'x.js'));
const Babel = require('@babel/standalone');
const twBin = path.join(process.env.NODE_PATH || path.join(here, 'node_modules'), 'tailwindcss/lib/cli.js');

const css = execFileSync('node', [twBin, '-c', path.join(here, 'tailwind.config.js'), '-i', path.join(here, 'src/styles.css'), '--minify'], { cwd: here }).toString();
const jsx = readFileSync(path.join(here, 'src/app.jsx'), 'utf8');
const js = Babel.transform(jsx, { presets: [['react', { runtime: 'classic' }]], comments: false }).code;
const html = readFileSync(path.join(here, 'src/template.html'), 'utf8')
  .replace('/*CSS*/', () => css)
  .replace('/*JS*/', () => js.replace(/<\/script/gi, '<\\/script'));
writeFileSync(path.join(here, 'index.html'), html);
console.log('index.html', (html.length / 1024).toFixed(1) + ' KB');
