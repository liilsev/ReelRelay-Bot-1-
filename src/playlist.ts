export function parsePlaylist(input: string): string[] {
  const unique = new Set<string>();
  for (const raw of input.split(/[\s\r\n]+/)) {
    const value = raw.trim().replace(/[),]+$/,'');
    if (!value) continue;
    let url: URL;
    try { url = new URL(value); } catch { continue; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
    unique.add(url.toString());
  }
  return [...unique];
}
