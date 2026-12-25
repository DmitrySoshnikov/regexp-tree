/**
 * The MIT License (MIT)
 * Copyright (c) 2017-present Dmitry Soshnikov <dmitry.soshnikov@gmail.com>
 */

'use strict';

const {transform} = require('../../../transform');
const charClassClassrangesMerge = require('../char-class-classranges-merge-transform');

describe('char-class-classranges-merge', () => {

  it('sorts control chars by their code points', () => {
    const re = transform('/[a\\cA-]/', [charClassClassrangesMerge]);
    expect(re.toString()).toBe('/[\\cAa-]/');
  });

  it('merges chars in meta', () => {
    let re = transform(/[\wa_z]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\w]/');

    re = transform(/[\d1509]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\d]/');

    re = transform(/[\s\t\u2000 ]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\s]/');
  });

  it('merges chars in \w with i and u flags', () => {
    const re = transform('/[\\u212a\\w\\u017fa]/iu', [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\w]/iu');
  });

  it('merges class ranges in meta', () => {
    let re = transform(/[\wa-dh-u]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\w]/');

    re = transform(/[\d1-5]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\d]/');

    re = transform(/[\s\u2000-\u2007]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\s]/');
  });

  it('does not merge class ranges with chars out of the meta', () => {
    [
      ['/[A-z\\w]/', '/[\\wA-z]/'],
      ['/[0-z\\w]/', '/[\\w0-z]/'],
      ['/[ -~\\D]/', '/[\\D -~]/'],
      ['/["-<\\W]/', '/[\\W"-<]/'],
      ['/[\\t-\\u00a0\\s]/', '/[\\s\\t-\\u00a0]/'],
      ['/[!-\\u2029\\S]/', '/[\\S!-\\u2029]/'],
      ['/[!-\\u3001\\S]/', '/[\\S!-\\u3001]/'],
      ['/[\\u017e-\\u0180\\W]/iu', '/[\\W\\u017e-\\u0180]/iu'],
    ].forEach(([source, expected]) => {
      const re = transform(source, [charClassClassrangesMerge]);
      expect(re.toString()).toBe(expected);
    });

    [
      ['/[!-/\\W]/', '/[\\W]/'],
      ['/[!-~\\S]/', '/[\\S]/'],
      ['/[A-Z\\D]/', '/[\\D]/'],
      ['/[\\t-\\r\\s]/', '/[\\s]/'],
      ['/[\\u017e-\\u0180\\W]/i', '/[\\W]/i'],
    ].forEach(([source, expected]) => {
      const re = transform(source, [charClassClassrangesMerge]);
      expect(re.toString()).toBe(expected);
    });
  });

  it('merges meta in meta', () => {
    let re = transform(/[\w\d]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\w]/');

    re = transform(/[\W\D\s]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\D]/');

    re = transform(/[\W\s]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\W]/');

    re = transform(/[\w\S\d]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\S]/');
  });

  it('merges \\w chars and char codes in class ranges', () => {
    let re = transform(/[fb-eg]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[b-g]/');

    re = transform(/[bva-g15dt-z0-7]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[0-7a-gt-z]/');

    re = transform(/[\u0024-\u0035\u0027]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\u0024-\\u0035]/');

    re = transform('/[\\u{24}-\\u{35}\\u0027\\u{28}]/u', [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\u{24}-\\u{35}]/u');

    re = transform('/[\\ud83d\\ude80-\\ud83d\\ude88\\ud83d\\ude83]/u', [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\ud83d\\ude80-\\ud83d\\ude88]/u');
  });

  it('does not merge non \\w chars into class ranges to keep readability', () => {
    let re = transform(/[@A-E]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[@A-E]/');
  });

  it('merges ranges together', () => {
    let re = transform(/[a-fc-u0-56-8]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[0-8a-u]/');

    re = transform(/[\u0024-\u0035\u0036-\u0042]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\u0024-\\u0042]/');

    re = transform('/[\\u{24}-\\u{35}\\u0036-\\u0042]/u', [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\u{24}-\\u0042]/u');

    re = transform(
      '/[\\u{1F680}-\\ud83d\\ude88\\ud83d\\ude89-\\ud83d\\ude9b]/u',
      [
        charClassClassrangesMerge,
      ]
    );
    expect(re.toString()).toBe('/[\\u{1F680}-\\ud83d\\ude9b]/u');

    re = transform(
      '/[a-zA-Z]/',
      [
        charClassClassrangesMerge,
      ]
    );
    expect(re.toString()).toBe('/[A-Za-z]/');

    re = transform(
      '/[A-Za-z]/',
      [
        charClassClassrangesMerge,
      ]
    );
    expect(re.toString()).toBe('/[A-Za-z]/');
  });

  it('combines \\w sequential chars and char codes into class ranges', () => {
    let re = transform(/[facbdemlpqno]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[a-fl-q]/');

    re = transform(/[\u0014\u0015\u0016]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\u0014-\\u0016]/');

    re = transform(/[a\u0062c\u0064]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[a-\\u0064]/');

    re = transform('/[a\\u{62}c\\u{64}]/u', [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[a-\\u{64}]/u');

    re = transform('/[\\ud83d\\ude88\\ud83d\\ude89\\ud83d\\ude8a]/u', [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\ud83d\\ude88-\\ud83d\\ude8a]/u');
  });

  it('does not combine unicode property chars with \\w chars', () => {
    const re = transform('/[\\w\\p{L}]/u', [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\w\\p{L}]/u');
  });

  it('does not combine sequential chars that are nor \\w chars nor char codes', () => {
    const re = transform(/[<=>?]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[<=>?]/');
  });

  it('keeps a `^` sorted to the front escaped, not turning the class negative', () => {
    // `^` (0x5e) sorts before `a` (0x61), so the class is reordered to put
    // `^` first. The leading `^` must be escaped, otherwise `[^a]` would be a
    // negative class matching the opposite set.
    let re = transform(/[a^]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\^a]/');

    re = transform(/[a^bc]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[\\^a-c]/');

    // A genuine negative class is left untouched.
    re = transform(/[^a]/, [
      charClassClassrangesMerge,
    ]);
    expect(re.toString()).toBe('/[^a]/');
  });

  it('does not change the class when a range starts with `^` or `-`', () => {
    [
      ['/[}^-z]/', '/[\\^-z}]/'],
      ['/[--_(]/', '/[(\\--_]/'],
    ].forEach(([original, expected]) => {
      const re = transform(original, [charClassClassrangesMerge]);
      expect(re.toString()).toBe(expected);
    });
  });
});
