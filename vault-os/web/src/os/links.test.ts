// (Opus 5.5) Stage 10, B4: an empty constant hides its entry, a set one shows it.
import { describe, expect, it } from 'vitest';
import { previewLinks } from './links';

describe('previewLinks', () => {
  it('hides every entry when the values are empty', () => {
    expect(previewLinks({ feedback: '', discord: '', email: '' })).toEqual({
      feedback: null,
      community: null,
      contact: null,
    });
  });

  it('treats blank values as empty', () => {
    expect(previewLinks({ feedback: '  ', discord: '\t', email: ' ' })).toEqual({
      feedback: null,
      community: null,
      contact: null,
    });
  });

  it('shows each entry once its value is set', () => {
    expect(
      previewLinks({
        feedback: 'https://example.org/feedback',
        discord: 'https://example.org/community',
        email: 'team@example.org',
      }),
    ).toEqual({
      feedback: 'https://example.org/feedback',
      community: 'https://example.org/community',
      contact: 'mailto:team@example.org',
    });
  });

  it('decides each entry on its own', () => {
    const links = previewLinks({ feedback: 'https://example.org/f', discord: '', email: '' });
    expect(links.feedback).not.toBeNull();
    expect(links.community).toBeNull();
    expect(links.contact).toBeNull();
  });
});
