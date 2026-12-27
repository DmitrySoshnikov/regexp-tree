/**
 * The MIT License (MIT)
 * Copyright (c) 2017-present Dmitry Soshnikov <dmitry.soshnikov@gmail.com>
 */

const parser = require('../../parser');
const generator = require('..');

function test(re) {
  const reStr = re.toString();
  const parsed = parser.parse(reStr);
  const generated = generator.generate(parsed);
  expect(generated).toBe(reStr);
}

describe('generator-basic', () => {
  it('simple char', () => {
    test(/a/);
  });

  it('space char', () => {
    test(/ /);
  });

  it('escaped char', () => {
    test(/\z/);
  });

  it('unicode char', () => {
    test(/\u0036/);
  });

  it('hex char', () => {
    test(/\x3B/);
  });

  it('octal char', () => {
    test(/\073/);
  });

  it('meta char', () => {
    test(/\n/);
    test(/\r/);
    test(/\s/);
    test(/\S/);
    test(/\d/);
    test(/\D/);
    test(/\w/);
    test(/\W/);
    test(/\v/);
    test(/\f/);
  });

  it('alternative', () => {
    test(/abc/);
  });

  it('disjunction', () => {
    test(/a|b/);
  });

  it('disjunction - empty left', () => {
    test(/|a/);
  });

  it('disjunction - empty right', () => {
    test(/a|/);
  });

  it('capturing group', () => {
    test(/(ab)/);
  });

  it('empty capturing group', () => {
    test(/()/);
  });

  it('non-capturing group', () => {
    test(/(?:ab)/);
  });

  it('named group', () => {
    test('/(?<foo\\u003B\\u{003B}>bar)/u');
  });

  it('empty named group', () => {
    test('/(?<foo\\u003B\\u{003B}>)/u');
  });

  it('empty non-capturing group', () => {
    test(/(?:)/);
  });

  it('numeric backreference', () => {
    test(/(a)\1/);
  });

  it('named backreference', () => {
    test('/(?<foo\\u003B\\u{003B}>)\\k<foo\\u003B\\u{003B}>/u');
  });

  it('basic-assertion', () => {
    test(/^/);
    test(/$/);
    test(/\b/);
    test(/\B/);
  });

  it('positive character class', () => {
    test(/[a-z0]/);
  });

  it('empty positive character class', () => {
    /*eslint no-empty-character-class:0*/
    test(/[]/);
  });

  it('negative character class', () => {
    test(/[^a-z0]/);
  });

  it('empty negative character class', () => {
    test(/[^]/);
  });

  it('escapes a leading `^` in a non-negative character class', () => {
    // An AST whose first class member is a literal `^` (e.g. after a
    // transform reorders `[a^]`) must be generated as `[\^a]`, otherwise
    // `[^a]` would be read back as a negative class.
    const ast = parser.parse('/[a^]/');
    ast.body.expressions.reverse();
    const generated = generator.generate(ast);
    expect(generated).toBe('/[\\^a]/');

    // The escaped output round-trips to a non-negative class.
    const reparsed = parser.parse(generated);
    expect(reparsed.body.negative).toBeFalsy();
  });

  it('positive lookahead assertion', () => {
    test(/(?=abc)/);
  });

  it('empty positive lookahead assertion', () => {
    test(/(?=)/);
  });

  it('negative lookahead assertion', () => {
    test(/(?!abc)/);
  });

  it('empty negative lookahead assertion', () => {
    test(/(?!)/);
  });

  it('positive lookbehind assertion', () => {
    test('/(?<=abc)/');
  });

  it('empty positive lookbehind assertion', () => {
    test('/(?<=)/');
  });

  it('negative lookbehind assertion', () => {
    test('/(?<!abc)/');
  });

  it('empty negative lookbehind assertion', () => {
    test('/(?<!)/');
  });

  it('does not merge a numeric escape with a digit', () => {
    function generate(expressions) {
      return generator.generate({type: 'Alternative', expressions});
    }

    const zero = {type: 'Char', kind: 'simple', value: '0'};
    const reference = {
      type: 'Backreference',
      kind: 'number',
      number: 1,
      reference: 1,
    };
    const nul = {type: 'Char', kind: 'decimal', value: '\\0'};

    expect(generate([reference, zero])).toBe('(?:\\1)0');
    expect(generate([nul, zero])).toBe('(?:\\0)0');
    expect(
      generator.generate({type: 'CharacterClass', expressions: [nul, zero]})
    ).toBe('[\\0\\x30]');

    test('/(a)\\1b/');
    test('/(a)\\1(?:0)/');
    test('/\\1234/');
    test('/\\0123/');
    test('/\\18/');
    test('/\\400/');
    test('/\\08/');
    test('/[\\0a]/');
  });

  it('simple greedy quantifier', () => {
    test(/a?/);
    test(/a*/);
    test(/a+/);
  });

  it('simple non-greedy quantifier', () => {
    test(/a??/);
    test(/a*?/);
    test(/a+?/);
  });

  it('range greedy quantifier', () => {
    test(/a{1}/);
    test(/a{1,}/);
    test(/a{1,3}/);
  });

  it('range non-greedy quantifier', () => {
    test(/a{1}?/);
    test(/a{1,}?/);
    test(/a{1,3}?/);
  });

  it('escapes a leading caret of a class range', () => {
    const ast = parser.parse('/[\\^-z]/');
    ast.body.expressions[0].from.escaped = false;
    expect(generator.generate(ast)).toBe('/[\\^-z]/');

    test('/[a^-z]/');
    test('/[^^-z]/');
  });

  it('escapes a dash that would make a range', () => {
    // Swap the first two entries, as sorting in the optimizer may do.
    function swap(source) {
      const ast = parser.parse(source);
      const {expressions} = ast.body;
      [expressions[0], expressions[1]] = [expressions[1], expressions[0]];
      return generator.generate(ast);
    }

    expect(swap('/[-ab]/')).toBe('/[a\\-b]/');
    expect(swap('/[--_a]/')).toBe('/[a\\--_]/');

    // Between a class escape and a range.
    expect(swap('/[-\\wa-c]/')).toBe('/[\\w\\-a-c]/');
    // `[\w-a]` is invalid with the `u` flag.
    expect(swap('/[-\\wa]/')).toBe('/[\\w-a]/');
    expect(swap('/[-\\wa]/u')).toBe('/[\\w\\-a]/u');

    // Not ambiguous.
    test('/[-a]/');
    test('/[\\w-a]/');
    test('/[a-]/');
    test('/[a\\-b]/');
    test('/[a-c-e]/');
    test('/[a-c--e]/');
    test('/[--a]/');
  });
});
