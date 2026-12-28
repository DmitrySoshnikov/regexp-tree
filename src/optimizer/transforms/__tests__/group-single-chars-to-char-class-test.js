/**
 * The MIT License (MIT)
 * Copyright (c) 2017-present Dmitry Soshnikov <dmitry.soshnikov@gmail.com>
 */

'use strict';

const parser = require('../../../parser');
const {transform} = require('../../../transform');
const singleCharsGroupToCharClass = require('../group-single-chars-to-char-class');

describe('(a|b|c) -> ([abc])', () => {
  it('replaces single chars disjunction to char class', () => {
    const re = transform(/a|b|c/, [singleCharsGroupToCharClass]);
    expect(re.toString()).toBe('/[abc]/');
  });

  it('merges single chars disjunction with character class', () => {
    const re = transform(/[43]|a|b|[53]|c|[9]/, [singleCharsGroupToCharClass]);
    expect(re.toString()).toBe('/[3459abc]/');
  });

  it('merges character classes with ranges', () => {
    [
      ['/[A-Z]|[a-z]/', '/[A-Za-z]/'],
      ['/([a-f]|_|[0-9])/', '/([0-9_a-f])/'],
      ['/(?:[a-c]|[a-c]|x)/', '/[a-cx]/'],
      ['/[+-9]|-|]/', '/[+-9-\\]]/'],
    ].forEach(([original, expected]) => {
      const re = transform(original, [singleCharsGroupToCharClass]);
      expect(re.toString()).toBe(expected);
    });
  });

  it('merges ranges only with plain chars', () => {
    [
      '/[\\ud800-\\ud802]|\\udc00/u',
      '/[a-c]|[\\udc00]|[\\ud801]/u',
      '/[\\8-Z]|[!-#]/',
      '/\\8|[\\x05-\\x10]/',
      '/[\\08-u]|4/',
      '/[\\c]|[d-f]/',
      '/[!-\\c]|[d-f]/',
      '/[\\c]|[1-3]|c/',
      '/\\x|a|[b-d]/',
      '/\\u|a|[b-d]/',
    ].forEach(original => {
      const re = transform(original, [singleCharsGroupToCharClass]);
      expect(re.toString()).toBe(original);
    });
  });

  it('checks the chars on the right side of a nested disjunction', () => {
    const ast = parser.parse('/a|[\\ud800-\\ud802]|\\udc00/u');
    const {left, right} = ast.body;
    ast.body = {
      type: 'Disjunction',
      left: left.left,
      right: {type: 'Disjunction', left: left.right, right},
    };

    const re = transform(ast, [singleCharsGroupToCharClass]);
    expect(re.toString()).toBe('/a|[\\ud800-\\ud802]|\\udc00/u');
  });

  it('replaces single chars group to char class', () => {
    const re = transform(/(a|b|c)/, [singleCharsGroupToCharClass]);
    expect(re.toString()).toBe('/([abc])/');
  });

  it('works with metachars too', () => {
    const re = transform(/(\d|\n)/, [singleCharsGroupToCharClass]);
    expect(re.toString()).toBe(/([\d\n])/.toString());
  });

  it('merges duplicates in group', () => {
    const re = transform(/(a|b|a|b)/, [singleCharsGroupToCharClass]);
    expect(re.toString()).toBe('/([ab])/');
  });

  it('removes non-capturing group', () => {
    const re = transform(/(?:a|b|c)/, [singleCharsGroupToCharClass]);
    expect(re.toString()).toBe('/[abc]/');
  });

  it('have no effect on multichar values', () => {
    const re = transform(/(a|b|no)/, [singleCharsGroupToCharClass]);
    expect(re.toString()).toBe('/(a|b|no)/');
  });

  it('have no effect on "any single character" token', () => {
    const re = transform(/(\r|\n|.)/, [singleCharsGroupToCharClass]);
    expect(re.toString()).toBe(/(\r|\n|.)/.toString());
  });

  it('has no effet on empty values', () => {
    const re = transform(/(a|b|)/, [singleCharsGroupToCharClass]);
    expect(re.toString()).toBe('/(a|b|)/');
  });

  it('does not merge in negative class', () => {
    const re = transform(/(_|[^\s\w])/g, [singleCharsGroupToCharClass]);
    expect(re.toString()).toBe('/(_|[^\\s\\w])/g');
  });

  it('escapes ] in the new char class', () => {
    [
      ['/a|b|]/', '/[\\]ab]/'],
      ['/(]|a)/', '/([\\]a])/'],
      ['/(?:[a\\]]|])/', '/[\\]a]/'],
      ['/\\]|a/u', '/[\\]a]/u'],
    ].forEach(([original, expected]) => {
      const re = transform(original, [singleCharsGroupToCharClass]);
      expect(re.toString()).toBe(expected);
    });
  });
});
