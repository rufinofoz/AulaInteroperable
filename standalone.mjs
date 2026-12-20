import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

let html = readFileSync('dist/template.html', 'utf8');
function embed(pattern, tag, directive) {
  const match = html.match(pattern);
  if (!match) throw new Error('Falta el recurso ' + tag);
  const content = readFileSync('dist/' + match[1], 'utf8');
  const hash = createHash('sha256').update(content).digest('base64');
  html = html.replace(directive + " 'self'", directive + " 'sha256-" + hash + "'")
    .replace(pattern, () => '<' + tag + '>' + content + '</' + tag.split(' ')[0] + '>');
}
embed(/<script type="module" crossorigin src="\.\/(assets\/[^"]+\.js)"><\/script>/, 'script type="module"', 'script-src');
embed(/<link rel="stylesheet" crossorigin href="\.\/(assets\/[^"]+\.css)">/, 'style', 'style-src');
for (const path of ['dist/index.html', 'index.html']) writeFileSync(path, html);
