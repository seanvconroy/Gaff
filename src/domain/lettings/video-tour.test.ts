import { describe, expect, it } from 'vitest';
import { galleryTour, videoTour } from './video-tour';

describe('Private listing video tours', () => {
  it.each([
    ' https://youtu.be/abc123def45?si=example ',
    'm.youtube.com/watch?v=abc123def45&list=test',
    'www.youtube.com/shorts/abc123def45',
    'https://youtube.com/embed/abc123def45',
  ])('keeps only the video from %s', (url) => {
    expect(videoTour(url)).toBe('https://www.youtube.com/watch?v=abc123def45');
  });
  it('keeps Vimeo access hashes and drops share parameters', () => {
    expect(videoTour('vimeo.com/123456789?share=copy')).toBe('https://vimeo.com/123456789');
    expect(videoTour('https://player.vimeo.com/video/123?h=abc')).toBe('https://vimeo.com/123/abc');
    expect(videoTour('https://vimeo.com/123/abc')).toBe('https://vimeo.com/123/abc');
  });
  it.each([
    undefined,
    '',
    '  ',
    'youtube.com',
    'https://youtube.com/watch?v=bad',
    'https://youtube.com.evil.example/watch?v=abc123def45',
    'https://evil.example@youtu.be/abc123def45',
    'https://vimeo.com/channels/123',
    'https://vimeo.com/123?h=bad%20hash',
    'vimeo.com/' + '1'.repeat(500),
    'https://example.com/tour.mp4',
    'javascript:alert(1)',
  ])('never publishes a missing or invalid link %s', (url) => {
    expect(videoTour(url)).toBeUndefined();
  });
});

describe('Gallery tours', () => {
  it.each([
    [
      'https://youtu.be/abc123def45?list=123',
      'https://www.youtube-nocookie.com/embed/abc123def45?autoplay=1&playsinline=1',
    ],
    [
      'https://player.vimeo.com/video/123?h=abc&autoplay=0',
      'https://player.vimeo.com/video/123?h=abc&autoplay=1&playsinline=1&dnt=1',
    ],
    [
      'https://my.matterport.com/show/?m=abc123&other=1',
      'https://my.matterport.com/show/?m=abc123&play=1',
    ],
  ])('builds a player for %s', (href, src) => {
    expect(galleryTour(href)).toMatchObject({ href, src });
  });
  it('only offers a fallback for allowed links without usable IDs', () => {
    expect(galleryTour('https://youtube.com/channel/abc')).toMatchObject({ src: undefined });
    expect(galleryTour('https://my.matterport.com/show/?m=abc%26extra')).toMatchObject({
      src: undefined,
    });
    expect(galleryTour('https://youtube.com.example.org/watch?v=abc123def45')).toBeNull();
    expect(galleryTour()).toBeNull();
  });
});
