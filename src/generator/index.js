/**
 * The MIT License (MIT)
 * Copyright (c) 2017-present Dmitry Soshnikov <dmitry.soshnikov@gmail.com>
 */

'use strict';

/**
 * Helper `gen` function calls node type handler.
 */
function gen(node) {
  return node ? generator[node.type](node) : '';
}

/**
 * Whether a whole regexp without the `u` flag is being generated. The flags
 * are not known when generating a separate node.
 */
let isNonUnicode = false;

/**
 * AST handler.
 */
const generator = {
  RegExp(node) {
    isNonUnicode = !node.flags.includes('u');
    try {
      return `/${gen(node.body)}/${node.flags}`;
    } finally {
      isNonUnicode = false;
    }
  },

  Alternative(node) {
    const expressions = node.expressions || [];

    return expressions
      .map((expression, i) => {
        const source = gen(expression);
        const next = expressions[i + 1];

        // Keep `(a)(?:\1)0` or `(?:\0)1` from turning into `(a)\10` or `\01`.
        // A quantifier may follow the digit, so wrap the escape, not the digit.
        return next && absorbsDigit(expression, gen(next))
          ? `(?:${source})`
          : source;
      })
      .join('');
  },

  Disjunction(node) {
    return `${gen(node.left)}|${gen(node.right)}`;
  },

  Group(node) {
    const expression = gen(node.expression);

    if (node.capturing) {
      // A named group.
      if (node.name) {
        return `(?<${node.nameRaw || node.name}>${expression})`;
      }

      return `(${expression})`;
    }

    return `(?:${expression})`;
  },

  Backreference(node) {
    switch (node.kind) {
      case 'number':
        return `\\${node.reference}`;
      case 'name':
        return `\\k<${node.referenceRaw || node.reference}>`;
      default:
        throw new TypeError(`Unknown Backreference kind: ${node.kind}`);
    }
  },

  Assertion(node) {
    switch (node.kind) {
      case '^':
      case '$':
      case '\\b':
      case '\\B':
        return node.kind;

      case 'Lookahead': {
        const assertion = gen(node.assertion);

        if (node.negative) {
          return `(?!${assertion})`;
        }

        return `(?=${assertion})`;
      }

      case 'Lookbehind': {
        const assertion = gen(node.assertion);

        if (node.negative) {
          return `(?<!${assertion})`;
        }

        return `(?<=${assertion})`;
      }

      default:
        throw new TypeError(`Unknown Assertion kind: ${node.kind}`);
    }
  },

  CharacterClass(node) {
    const expressions = node.expressions.map(gen);

    // Keep `[\0\x31]` from turning into `[\01]`.
    for (let i = 1; i < expressions.length; i++) {
      const previous = node.expressions[i - 1];

      if (
        absorbsDigit(
          previous.type === 'ClassRange' ? previous.to : previous,
          expressions[i]
        )
      ) {
        const digit = expressions[i][0];
        expressions[i] = `\\x3${digit}${expressions[i].slice(1)}`;
      }
    }

    // A non-negative class whose first element is a literal `^` must escape
    // it, otherwise the generated `[^...]` is parsed back as a negative class.
    // This surfaces when a transform reorders the class (e.g. the optimizer
    // sorting `[a^]` into `[^a]`) or when generating from a hand-built AST.
    if (!node.negative && isLeadingCaret(node.expressions[0])) {
      expressions[0] = '\\' + expressions[0];
    }

    // Same for a `-` that would make a range with its neighbors: an unescaped
    // `-` between two chars, or a range that starts with it (`--a`).
    node.expressions.forEach((expression, i) => {
      if (isAmbiguousDash(node.expressions, i)) {
        expressions[i] = '\\' + expressions[i];
      }
    });

    const body = expressions.join('');

    if (node.negative) {
      return `[^${body}]`;
    }

    return `[${body}]`;
  },

  ClassRange(node) {
    return `${gen(node.from)}-${gen(node.to)}`;
  },

  Repetition(node) {
    return `${gen(node.expression)}${gen(node.quantifier)}`;
  },

  Quantifier(node) {
    let quantifier;
    const greedy = node.greedy ? '' : '?';

    switch (node.kind) {
      case '+':
      case '?':
      case '*':
        quantifier = node.kind;
        break;
      case 'Range':
        // Exact: {1}
        if (node.from === node.to) {
          quantifier = `{${node.from}}`;
        }
        // Open: {1,}
        else if (!node.to) {
          quantifier = `{${node.from},}`;
        }
        // Closed: {1,3}
        else {
          quantifier = `{${node.from},${node.to}}`;
        }
        break;
      default:
        throw new TypeError(`Unknown Quantifier kind: ${node.kind}`);
    }

    return `${quantifier}${greedy}`;
  },

  Char(node) {
    const value = node.value;

    switch (node.kind) {
      case 'simple': {
        if (node.escaped) {
          return `\\${value}`;
        }
        return value;
      }

      case 'hex':
      case 'unicode':
      case 'oct':
      case 'decimal':
      case 'control':
      case 'meta':
        return value;

      default:
        throw new TypeError(`Unknown Char kind: ${node.kind}`);
    }
  },

  UnicodeProperty(node) {
    const escapeChar = node.negative ? 'P' : 'p';
    let namePart;

    if (!node.shorthand && !node.binary) {
      namePart = `${node.name}=`;
    } else {
      namePart = '';
    }

    return `\\${escapeChar}{${namePart}${node.value}}`;
  },
};
/**
 * Whether a node is a numeric escape that would absorb the digit its next
 * sibling starts with: `\1`, `\12`, `\0`.
 */
function absorbsDigit(node, nextSource) {
  if (node.type === 'Backreference' && node.kind === 'number') {
    return /^\d/.test(nextSource) && /^\\\d{1,2}$/.test(gen(node));
  }

  // An octal escape has up to three digits, and is not greater than \377.
  // `\08` is fine too, but only without the `u` flag.
  return (
    node.type === 'Char' &&
    (node.kind === 'decimal' || node.kind === 'oct') &&
    (isNonUnicode ? /^[0-7]/ : /^\d/).test(nextSource) &&
    /^\\[0-3]?[0-7]$/.test(node.value)
  );
}


/**
 * Whether a node is an unescaped literal `^` char, which is special when it
 * appears first in a non-negative character class.
 */
function isLeadingCaret(node) {
  if (node != null && node.type === 'ClassRange') {
    return isLeadingCaret(node.from);
  }

  return (
    node != null &&
    node.type === 'Char' &&
    node.kind === 'simple' &&
    node.value === '^' &&
    !node.escaped
  );
}

/**
 * Whether an element of a character class starts with an unescaped literal
 * `-` that would be parsed back as a range between its neighbors.
 */
function isAmbiguousDash(expressions, index) {
  const node = expressions[index];
  const previous = expressions[index - 1];

  // `[-a]`, and `[a-c-e]` are fine.
  if (!previous || previous.type === 'ClassRange') {
    return false;
  }

  if (node.type === 'ClassRange') {
    return isDash(node.from);
  }

  const next = expressions[index + 1];

  // `[a-]` is fine.
  if (!isDash(node) || next == null) {
    return false;
  }

  // `[\w-a]`, and `[a-\w]` are fine too, but only without the `u` flag.
  return !(
    isNonUnicode &&
    next.type !== 'ClassRange' &&
    (isClassEscape(previous) || isClassEscape(next))
  );
}

function isDash(node) {
  return (
    node.type === 'Char' &&
    node.kind === 'simple' &&
    node.value === '-' &&
    !node.escaped
  );
}

/**
 * `\d`, `\w`, `\s`, `\p{...}`, etc: can't be a boundary of a range.
 */
function isClassEscape(node) {
  return (
    node.type === 'UnicodeProperty' ||
    (node.type === 'Char' &&
      node.kind === 'meta' &&
      /^\\[dws]$/i.test(node.value))
  );
}

module.exports = {
  /**
   * Generates a regexp string from an AST.
   *
   * @param Object ast - an AST node
   */
  generate: gen,
};
