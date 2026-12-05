import { describe, expect, it } from 'vitest';

import { appendJournal, parseJournal } from '../src/journal.js';
import { stripManagedBlock, upsertManagedBlock } from '../src/blocks.js';

describe('journal', () => {
  it('appends entries and reads them back, including windows newlines', () => {
    let markdown = '# Journal\n\n<!-- comment -->\n';
    markdown = appendJournal(markdown, {
      at: '2026-12-05T00:00:00.000Z',
      text: 'First line\n\nSecond line',
    });
    markdown = appendJournal(markdown, {
      at: '2026-12-05T01:00:00.000Z',
      text: 'Later',
    });

    expect(parseJournal(markdown.replace(/\n/g, '\r\n'))).toEqual([
      { at: '2026-12-05T00:00:00.000Z', text: 'First line\n\nSecond line' },
      { at: '2026-12-05T01:00:00.000Z', text: 'Later' },
    ]);
  });

  it('skips a heading that has no body', () => {
    expect(parseJournal('# Journal\n\n## 2026-01-01T00:00:00.000Z\n\n\n')).toEqual([]);
  });
});

describe('managed blocks', () => {
  it('inserts, replaces, and strips a block without dropping surrounding text', () => {
    const original = '# Notes\n\nBe kind.\n';
    const once = upsertManagedBlock(original, '## Arbor\n\nHello');
    const twice = upsertManagedBlock(once, '## Arbor\n\nUpdated');

    expect(twice.match(/<!-- arbor:begin -->/g)).toHaveLength(1);
    expect(twice).toContain('Be kind.');
    expect(twice).toContain('Updated');
    expect(twice).not.toContain('Hello');
    expect(stripManagedBlock(twice)).toContain('Be kind.');
    expect(stripManagedBlock(upsertManagedBlock('', 'Hello')).trim()).toBe('');
  });
});
