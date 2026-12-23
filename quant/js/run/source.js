/* Where the engines come from. Two CDNs hand out the single files of an npm package. If neither works, the npm registry
   hands out the whole package as one compressed file, which is unpacked here.
   A source only counts once the engine has started with it: a CDN may deliver the small first file and refuse a big one. */
const CDN = ['https://cdn.jsdelivr.net/npm/', 'https://unpkg.com/'], INSIDE = 'https://quant.desk/', text = new TextDecoder(), packed = new Map(); let ready = false;

/* From now on files of an unpacked package are answered from memory, and a refusal is an error instead of a page of text. */
function prepare() {
  if (ready) return; ready = true; const plain = self.fetch.bind(self);
  self.fetch = async (what, options) => {
    const url = String(what?.url ?? what);
    if (url.startsWith(INSIDE)) { const file = packed.get(url.slice(INSIDE.length)); if (!file) throw new Error(`${url} did not load`); return new Response(file, { headers: { 'content-type': url.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } }); }
    const r = await plain(what, options); if (!r.ok) throw new Error(`${url} did not load, the server answered ${r.status}`); return r;
  };
}
/* A tar file is a list of blocks of 512 bytes: a header with name and size, then the content. */
export function untar(bytes) {
  const files = new Map(); let at = 0; const field = (from, n) => text.decode(bytes.subarray(at + from, at + from + n)).split('\0')[0];
  while (at + 512 <= bytes.length && bytes[at]) { const size = parseInt(field(124, 12), 8) || 0; files.set([field(345, 155), field(0, 100)].filter(Boolean).join('/').replace(/^package\//, ''), bytes.subarray(at + 512, at + 512 + size)); at += 512 + Math.ceil(size / 512) * 512; }
  return files;
}
async function fromRegistry(name, version, entry, says) {
  const r = await fetch(`https://registry.npmjs.org/${name}/-/${name.split('/').pop()}-${version}.tgz`), total = Number(r.headers.get('content-length')); let done = 0;
  const count = new TransformStream({ transform(chunk, out) { done += chunk.length; if (total) says(Math.min(1, done / total)); out.enqueue(chunk); } });
  const files = untar(new Uint8Array(await new Response(r.body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())); for (const [file, bytes] of files) packed.set(`${name}/${file}`, bytes);
  // Modules made from memory cannot find their neighbours by themselves, so every address inside them is filled in.
  const folder = entry.replace(/[^/]*$/, ''), made = new Map(), link = (file) => { if (!made.has(file)) made.set(file, URL.createObjectURL(new Blob([text.decode(files.get(file)).replace(/\b(from|import)(\s*\(?\s*)"\.\/([\w.-]+\.js)"/g, (_, word, gap, near) => `${word}${gap}"${link(folder + near)}"`).replaceAll('import.meta.url', JSON.stringify(`${INSIDE}${name}/${file}`))], { type: 'text/javascript' }))); return made.get(file); };
  return import(link(entry));
}
/* start gets the loaded module and must not return before the engine works. says(0 to 1) hears about the last source only, the engines report on the others. */
export async function fromNpm(name, version, entry, start, says = () => {}) {
  prepare(); let bad; const sources = [...CDN.map((base) => () => import(`${base}${name}@${version}/${entry}`)), () => fromRegistry(name, version, entry, says)];
  for (const get of sources) { try { return await start(await get()); } catch (e) { bad = e; console.info(`An engine source did not work: ${e?.message || e}`); } } throw bad;
}
