import { describe, expect, it } from 'vitest';
import { videoTour } from './video-tour';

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
