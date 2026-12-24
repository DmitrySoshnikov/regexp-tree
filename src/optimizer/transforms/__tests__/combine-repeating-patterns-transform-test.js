/**
 * The MIT License (MIT)
 * Copyright (c) 2017-present Dmitry Soshnikov <dmitry.soshnikov@gmail.com>
 */

'use strict';

const {transform} = require('../../../transform');
const combineRepeatingPatterns = require('../combine-repeating-patterns-transform');

describe('abcdefabcdef -> (?:abcdef){2}', () => {

  it('combines repeating patterns', () => {
    const re = transform(/abcdefabcdef/, [
      combineRepeatingPatterns
    ]);
    expect(re.toString()).toBe('/(?:abcdef){2}/');
  });

  it('combines complex repeating patterns', () => {
    const re = transform(/a{5,}[\d\W]{3}a{5,}[\d\W]{3}/, [
      combineRepeatingPatterns
    ]);
    expect(re.toString()).toBe('/(?:a{5,}[\\d\\W]{3}){2}/');
  });

  it('combines multiple repeating patterns', () => {
    const re = transform(/(?:a|bc)(?:a|bc)(?:a|bc)defdefdef/, [
      combineRepeatingPatterns
    ]);
    expect(re.toString()).toBe('/(?:a|bc){3}(?:def){3}/');
  });

});

describe('(?:abc){4}abc -> (?:abc){5}', () => {

  it('combines pattern with repetition on the left', () => {
    let re = transform(/(?:abc){4}abc/, [
      combineRepeatingPatterns
    ]);
    expect(re.toString()).toBe('/(?:abc){5}/');

    re = transform(/(?:abc)+abc/, [
      combineRepeatingPatterns
    ]);
    expect(re.toString()).toBe('/(?:abc){2,}/');
  });

});

describe('abc(?:abc){4} -> (?:abc){5}', () => {

  it('combines repetition with pattern on the left', () => {
    const re = transform(/abc(?:abc){4}/, [
      combineRepeatingPatterns
    ]);
    expect(re.toString()).toBe('/(?:abc){5}/');
  });

});

describe('abc(?:abc){4}abcabc -> (?:abc){7}', () => {

  it('combine all those repeating patterns at once', () => {
    const re = transform(/abc(?:abc){4}abcabc/, [
      combineRepeatingPatterns
    ]);
    expect(re.toString()).toBe('/(?:abc){7}/');
  });

});

describe('\\b\\b\\b -> (?:\\b){3}', () => {

  // An assertion can not take a quantifier: /\b{3}/ is not a valid regexp.
  it('wraps a repeated assertion in a group', () => {
    const cases = [
      [/\b\b\b/, '/(?:\\b){3}/'],
      [/\B\B/, '/(?:\\B){2}/'],
      [/^^/, '/(?:^){2}/'],
      [/$$/, '/(?:$){2}/'],
      [/x\b\by/, '/x(?:\\b){2}y/'],
      [/(?=a)(?=a)/u, '/(?:(?=a)){2}/u'],
      [/(?!a)(?!a)/, '/(?:(?!a)){2}/'],
      ['/(?<=a)(?<=a)/', '/(?:(?<=a)){2}/'],
      ['/(?<!a)(?<!a)/', '/(?:(?<!a)){2}/'],
    ];

    for (const [original, expected] of cases) {
      const re = transform(original, [
        combineRepeatingPatterns
      ]);
      expect(re.toString()).toBe(expected);
      expect(() => re.toRegExp()).not.toThrow();
    }
  });

  it('ignores empty groups', () => {
    ['/a(?:)b/', '/a(?:)?/', '/aa(?:)*?/', '/(?:)?a/', '/a+(?:)/'].forEach(
      source => {
        const re = transform(source, [combineRepeatingPatterns]);
        expect(() => re.toRegExp()).not.toThrow();
      }
    );

    const re = transform('/aa(?:)*b/', [combineRepeatingPatterns]);
    expect(re.toString()).toBe('/a{2}(?:)*b/');
  });

  it('compares only the nodes it needs to in a long pattern', () => {
    let source = '';
    for (let i = 0; i < 200; i++) {
      source += String.fromCodePoint(0x4e00 + i);
    }

    // All chars are different, so each comparison stops at the first node.
    const stringify = jest.spyOn(JSON, 'stringify');
    const re = transform(`/${source}/`, [combineRepeatingPatterns]);
    const size = stringify.mock.calls.reduce(
      (sum, [node]) => sum + (node.expressions ? node.expressions.length : 1),
      0
    );
    stringify.mockRestore();

    expect(re.toString()).toBe(`/${source}/`);
    expect(size).toBeLessThan(2 * 200 * 200);
  });
});
