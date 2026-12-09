import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { build } from 'vite';

const output = process.argv[2];
if (!output) throw Error('Supply an output HTML path.');
const root = fileURLToPath(new URL('../', import.meta.url));
const entry = resolve(root, 'src/accounting/lab.ts');
const result = await build({
  root,
  configFile: false,
  logLevel: 'warn',
  build: {
    target: 'es2022',
    write: false,
    cssCodeSplit: false,
    lib: { entry, name: 'AccountingPreview', formats: ['iife'] },
  },
});
const files = (Array.isArray(result) ? result[0] : result).output;
const js = files.find((f) => f.type === 'chunk').code.replaceAll('</script', '<\\/script');
const siteCss = await readFile(resolve(root, 'src/style.css'), 'utf8');
const css = files.find((f) => f.type === 'asset' && f.fileName.endsWith('.css')).source;
await writeFile(
  resolve(output),
  '<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>How bank accounting works | Banking Rails</title><style>' +
    siteCss +
    "\n#app.topic-layout-wide { margin-inline: auto; max-width: 1280px; }\n" +
    css +
    '</style><main id="app" class="topic-layout-wide"><header class="topic-header"><span class="eyebrow">Today’s rails</span><h1>How bank accounting works</h1></header><div id="topicBody"></div></main><script>' +
    js +
    ';AccountingPreview.mountLab(document.getElementById("topicBody"));</script></html>'
);
