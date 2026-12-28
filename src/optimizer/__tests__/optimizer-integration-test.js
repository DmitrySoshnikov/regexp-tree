/**
 * The MIT License (MIT)
 * Copyright (c) 2017-present Dmitry Soshnikov <dmitry.soshnikov@gmail.com>
 */

'use strict';

const optimizer = require('..');

describe('optimizer-integration-test', () => {
  it('optimizes a regexp', () => {
    const original = /[0-90-9a-zA-Z_$][0-9a-zA-Za-z_$]*/;
    const optimized = /[\w$]+/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('preserves dash', () => {
    let original = '/[^a-zа-яё -]+gi/';
    let optimized = '/[^ a-zа-яё-]+gi/';

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());

    original = '/[0-9\\-a-z]/';
    optimized = '/[\\da-z\\-]/';

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());

    original = /^[a-z][a-z0-9\-]{5,29}$/;
    optimized = /^[a-z][\da-z\-]{5,29}$/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());

    original = /[-\da-z]/;
    optimized = /[\da-z-]/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('handles a named capturing group', () => {
    const original = '/(?<any>.*)/';
    const optimized = '/(?<any>.*)/';

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('to single char', () => {
    const original = /[0-90-9a-zA-Z_][0-9a-zA-Za-z_]*/;
    const optimized = /\w+/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('preserve escape', () => {
    const original = /^[\^\*\$\(\)]\^\*\$\(\)\.\[\/\\$/;
    const optimized = /^[$()*^]\^\*\$\(\)\.\[\/\\$/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('whitespace', () => {
    const original = /[ \f\n\r\t\v\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+/;
    const optimized = /\s+/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('whitespace group', () => {
    const original = /[ \f\n\r\t\v\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff\]]/g;
    const optimized = /[\s\]]/g;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('quantifier {1,}', () => {
    const original = /[a-z0-9A-Za-z_]{1,}/;
    const optimized = /\w+/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('quantifier {1}', () => {
    const original = /[a-z0-9A-Za-z_]{1}/;
    const optimized = /\w/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('quantifier {3,3}', () => {
    const original = /[a-z0-9A-Za-z_]{3,3}/;
    const optimized = /\w{3}/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('quantifier other', () => {
    const original = /[a-z0-9A-Za-z_]{1,3}/;
    const optimized = /\w{1,3}/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('quantifier {0}', () => {
    const original = /[a-z0-9A-Za-z_]{0}/;
    const optimized = /\w{0}/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('quantifier {0,0}', () => {
    const original = /[a-z0-9A-Za-z_]{0,0}/;
    const optimized = /\w{0}/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('quantifier {0} keeps the match semantics', () => {
    const original = '/^a{0}b$/';
    const optimized = optimizer.optimize(original);

    // `a{0}` is zero occurrences: only "b" matches, while `a*b` also
    // matches "ab", "aab" and so on.
    expect(optimized.toString()).toBe(original);
    expect(optimized.toRegExp().exec('ab')).toBe(null);
    expect(optimized.toRegExp().exec('aab')).toBe(null);
    expect(optimized.toRegExp().exec('b')[0]).toBe('b');
  });

  it('quantifier {0} does not capture', () => {
    const original = '/^(a){0}b$/';
    const optimized = optimizer.optimize(original);

    // `(a){0}` never sets the group, while `(a)*` captures "a".
    expect(optimized.toRegExp().exec('ab')).toBe(null);
    expect(optimized.toRegExp().exec('b')[1]).toBeUndefined();
    expect(optimized.toRegExp().exec('b')[0]).toBe(
      new RegExp('^(a){0}b$').exec('b')[0]
    );
  });

  it('finds the best optimization', () => {
    const original = /a|a/;
    const optimized = /a/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('applies whitelist only', () => {
    const original = '/(?:[a])/';
    const optimized = '/[a]/';

    expect(
      optimizer.optimize(original, {whitelist: ['ungroup']}).toString()
    ).toBe(optimized.toString());
  });

  it('preserves shorter patterns', () => {
    let original = /\s?\s?/;
    let optimized = /\s?\s?/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());

    original = /\s?\s?\s?/;
    optimized = /\s{0,3}/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('sorts characters', () => {
    const original = /[åä]/;
    const optimized = /[äå]/;

    expect(optimizer.optimize(original).toString()).toBe(optimized.toString());
  });

  it('preserves character order when blacklisted charClassClassrangesMerge', () => {
    const original = /[åä]/;
    const optimized = /[åä]/;

    expect(
      optimizer
        .optimize(original, {blacklist: ['charClassClassrangesMerge']})
        .toString()
    ).toBe(optimized.toString());
  });

  [
    /(?:.|\s)*/,
    /^import ((?:.|\s)*?) from "(.*)";/gm,
    /(.|[\n\r])/, // from https://github.com/sindresorhus/eslint-plugin-unicorn/issues/1231#issue-870010385
  ].map(regexp =>
    it(`can recognise dot as "any single character" token in ${regexp}`, () => {
      expect(optimizer.optimize(regexp).toString()).toBe(regexp.toString());
    })
  );

  it('keeps regexps with the u flag valid', () => {
    expect(optimizer.optimize('/[{]a{1}[\\]]/u').toString()).toBe('/\\{a\\]/u');
    expect(optimizer.optimize('/\\$\\{(?:\\w)+\\}/u').toString()).toBe(
      '/\\$\\{\\w+\\}/u'
    );
  });

  it('merges classes with ranges only when the matches stay the same', () => {
    expect(optimizer.optimize(/[A-Z]|[a-z]/).toString()).toBe('/[A-Za-z]/');
    [
      ['/[a-c]|\\x30|\u0130/iu', '\u0130', '\u0307'],
      ['/[\\08-u]|4/', '4', '3'],
      ['/[a-c]|[\\udc00]|[\\ud801]/u', '\udc00', '\ud801\udc00'],
    ].forEach(([original, match, noMatch]) => {
      const optimized = optimizer.optimize(original).toString();
      [original, optimized].forEach(re => {
        const [, body, flags] = re.match(/^\/(.*)\/(\w*)$/);
        const exact = new RegExp(`^(?:${body})$`, flags);
        expect(exact.test(match)).toBe(true);
        expect(exact.test(noMatch)).toBe(false);
      });
    });
  });

  it('does not put a quantifier on an assertion', () => {
    expect(optimizer.optimize(/\b\b\b/).toString()).toBe('/\\b\\b\\b/');
    expect(optimizer.optimize(/(?=a)(?=a)/u).toString()).toBe('/(?=a)(?=a)/u');
    expect(optimizer.optimize('/(?<=a)(?<=a)(?<=a)/').toString()).toBe(
      '/(?:(?<=a)){3}/'
    );
  });

  it('keeps ] when a disjunction becomes a char class', () => {
    expect(optimizer.optimize('/(?:a|b|])/').toString()).toBe('/[\\]ab]/');
    // The class is not shorter here.
    expect(optimizer.optimize('/a|b|]/').toString()).toBe('/a|b|]/');
    expect(optimizer.optimize('/\\x2f|\\x5d/').toString()).toBe('/\\/|]/');
  });
});
