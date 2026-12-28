/**
 * The MIT License (MIT)
 * Copyright (c) 2017-present Dmitry Soshnikov <dmitry.soshnikov@gmail.com>
 */

'use strict';

const {transform} = require('../../../transform');
const charClassToSingleChar = require('../char-class-to-single-char-transform');

describe('char-class-to-single-char', () => {
  it('simple char', () => {
    const re = transform('/[a]/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/a/');
  });

  it('only one char', () => {
    const re = transform('/[ab]/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/[ab]/');
  });

  it('escaped char', () => {
    const re = transform('/[\\a]/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/\\a/');
  });

  it('should escape', () => {
    const re = transform('/[(]/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/\\(/');
  });

  it('meta', () => {
    let re = transform('/[\\n]/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/\\n/');

    re = transform('/[\\d]/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/\\d/');
  });

  it('backspace', () => {
    const re = transform('/[\\b]/', [charClassToSingleChar]);

    // Stays the same, since \b would have different semantics.
    expect(re.toString()).toBe('/[\\b]/');
  });

  it('inverse meta', () => {
    let re = transform('/[^\\d]/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/\\D/');

    re = transform('/[^\\w]/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/\\W/');

    re = transform('/[^\\W]/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/\\w/');
  });

  it('do not extract simple negative', () => {
    const re = transform('/[^a]/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/[^a]/');
  });

  it('does not extract with reference sibling', () => {
    const re = transform('/(.)\\1[0]/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/(.)\\1[0]/');
  });

  it('does not extract with char number sibling', () => {
    const re = transform('/(.)\\2[0]/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/(.)\\2[0]/');
  });

  it('octal escapes and escaped digits', () => {
    let re = transform('/(a)[\\1]/', [charClassToSingleChar]);

    // Stays the same, since \1 would be a reference to the group.
    expect(re.toString()).toBe('/(a)[\\1]/');

    re = transform('/[\\01]/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/\\01/');

    re = transform('/[\\8]/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/8/');
  });

  it('does not leave an escaped dash with the u flag', () => {
    let re = transform('/[\\-]a/u', [charClassToSingleChar]);
    expect(re.toString()).toBe('/-a/u');
    expect(() => re.toRegExp()).not.toThrow();

    re = transform('/[\\-]a/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/\\-a/');
  });

  it('keeps white space and # with the x flag', () => {
    let re = transform('/a[ ]b[#]c/x', [charClassToSingleChar]);
    expect(re.toString()).toBe('/a\\ b\\#c/x');

    re = transform('/a[\t]b/x', [charClassToSingleChar]);
    expect(re.toString()).toBe('/a[\t]b/x');

    re = transform('/a[ ]b[#]c/', [charClassToSingleChar]);
    expect(re.toString()).toBe('/a b#c/');
  });
});
