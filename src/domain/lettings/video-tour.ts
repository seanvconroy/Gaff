import { isTourUrl, tourLink } from './more-facts';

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

// Construct player URLs from identifiers only. Older listings may have valid provider
// links without an embeddable ID, so keep the original link available as a fallback.
export function galleryTour(input?: string) {
  const link = tourLink({ tourUrl: input });
  if (!link) return null;
  const virtual = link.host === 'Matterport';
  const label = virtual ? 'Virtual tour' : 'Video tour';
  const canonical = videoTour(link.href);
  let src: string | undefined;
  if (virtual) {
    const url = new URL(link.href);
    const model = url.searchParams.get('m');
    if (
      url.hostname === 'my.matterport.com' &&
      /^\/show\/?$/.test(url.pathname) &&
      model &&
      /^[\w-]+$/.test(model)
    ) {
      src = 'https://my.matterport.com/show/?m=' + model + '&play=1';
    }
  } else if (canonical) {
    const url = new URL(canonical);
    if (url.hostname === 'vimeo.com') {
      const [, id, hash] = url.pathname.split('/');
      src =
        'https://player.vimeo.com/video/' +
        id +
        '?' +
        (hash ? 'h=' + hash + '&' : '') +
        'autoplay=1&playsinline=1&dnt=1';
    } else {
      src =
        'https://www.youtube-nocookie.com/embed/' +
        url.searchParams.get('v') +
        '?autoplay=1&playsinline=1';
    }
  }
  return { ...link, label, src };
}
