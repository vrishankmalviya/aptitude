/* Builds vendor/ci.js: GitHub's own reader for workflow files and its expressions, as one file for the page. Run it only to update them:
   npm i --no-save esbuild @actions/workflow-parser @actions/expressions && node tools/build-ci.mjs */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const from = process.env.CI_PACKAGES || fileURLToPath(new URL('../', import.meta.url)), esbuild = createRequire(`${from}/x.js`)('esbuild');
const source = `
export { parseWorkflow, convertWorkflowTemplate, NoOperationTraceWriter } from '@actions/workflow-parser';
export { Lexer, Parser, Evaluator, data } from '@actions/expressions';
export { parseDocument } from 'yaml';`;
const r = await esbuild.build({ stdin: { contents: source, resolveDir: from, loader: 'js' }, bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: fileURLToPath(new URL('../vendor/ci.js', import.meta.url)), legalComments: 'eof', metafile: true });
console.log('vendor/ci.js', Object.values(r.metafile.outputs)[0].bytes, 'bytes');
