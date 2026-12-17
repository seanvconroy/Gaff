import { isTourUrl } from './more-facts';

// Keep only the video ID and, for unlisted Vimeo tours, the access hash.
// No external requests or embeds are needed to check the shape of the link.
export function videoTour(input?: string): string | undefined {
  const value = input?.trim();
  if (!value) return;
  const href = /^https?:\/\//i.test(value) ? value : 'https://' + value;
  if (!isTourUrl(href) || /[\s\\]/.test(href)) return;
  const url = new URL(href);
  const host = url.hostname.replace(/^www\./, '');
  const path = url.pathname.replace(/\/$/, '');
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const parts = (host === 'vimeo.com' ? /^\/(\d+)(?:\/([a-z0-9]+))?$/i : /^\/video\/(\d+)$/).exec(
      path,
    );
    if (!parts?.[1] || parts[1].length > 20) return;
    const hash = parts[2] ?? url.searchParams.get('h');
    if (hash !== null && !/^[a-z0-9]{1,64}$/i.test(hash)) return;
    return 'https://vimeo.com/' + parts[1] + (hash ? '/' + hash : '');
  }
  let id;
  if (host === 'youtu.be') id = path.slice(1);
  if (host === 'youtube.com' || host === 'm.youtube.com')
    id =
      path === '/watch'
        ? url.searchParams.get('v')
        : /^\/(?:shorts|embed|live)\/([\w-]+)$/.exec(path)?.[1];
  if (id && /^[\w-]{11}$/.test(id)) return 'https://www.youtube.com/watch?v=' + id;
}
export const tourError = 'Enter a YouTube or Vimeo video link, or leave this field blank.';
