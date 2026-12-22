export function download(filename: string, content: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Opens the phone's share sheet, or downloads the file where there is none. */
export async function shareFile(file: File): Promise<void> {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  download(file.name, file, file.type);
}

export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}

/** Draws a poem as a picture. Long lines wrap with a small indent. */
export async function poemImage(title: string, text: string, author: string): Promise<File> {
  const W = 1080, pad = 110, size = 46, lead = 72;
  await Promise.all([document.fonts.load(`${size}px "Tiro Devanagari Hindi"`), document.fonts.load(`${size}px "Tiro Devanagari Hindi"`, 'क')]);
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d')!;
  const font = (px: number) => { c.font = `${px}px "Tiro Devanagari Hindi", Georgia, serif`; };
  const wrap = (line: string, max: number) => {
    const out: string[] = [];
    let row = '';
    for (const word of line.split(/\s+/)) {
      const next = row ? `${row} ${word}` : word;
      if (row && c.measureText(next).width > max) { out.push(row); row = word; } else row = next;
    }
    return [...out, row];
  };
  font(size);
  const rows = text.trim().split('\n').flatMap((l) => wrap(l, W - pad * 2 - 40).map((t, i) => ({ t, x: pad + (i ? 40 : 0) })));
  font(68);
  const heads = wrap(title, W - pad * 2);
  canvas.width = W;
  canvas.height = Math.max(1080, pad * 2 + heads.length * 84 + 60 + rows.length * lead + 100);
  c.fillStyle = '#0b4a50';
  c.fillRect(0, 0, W, canvas.height);
  c.textBaseline = 'top';
  c.fillStyle = '#ffb3cf';
  font(68);
  let y = pad;
  for (const h of heads) { c.fillText(h, pad, y); y += 84; }
  y += 60;
  c.fillStyle = '#ffffff';
  font(size);
  for (const r of rows) { c.fillText(r.t, r.x, y); y += lead; }
  if (author) { c.fillStyle = '#a9d5d3'; font(36); c.fillText(author, pad, canvas.height - pad - 20); }
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('The picture could not be made.');
  return new File([blob], `${title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').slice(0, 40) || 'poem'}.png`, { type: 'image/png' });
}
