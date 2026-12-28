/**
 * The MIT License (MIT)
 * Copyright (c) 2017-present Dmitry Soshnikov <dmitry.soshnikov@gmail.com>
 */

'use strict';

/**
 * A regexp-tree plugin to replace single char character classes with
 * just that character.
 *
 * [\d] -> \d, [^\w] -> \W
 */
module.exports = {
  _hasUFlag: false,
  _hasXFlag: false,
  init(ast) {
    this._hasUFlag = ast.flags.includes('u');
    this._hasXFlag = ast.flags.includes('x');
  },
  CharacterClass(path) {
    const {node} = path;

    if (
      node.expressions.length !== 1 ||
      !hasAppropriateSiblings(path) ||
      !isAppropriateChar(node.expressions[0])
    ) {
      return;
    }

    let {value, kind, escaped} = node.expressions[0];

    if (node.negative) {
      // For negative can extract only meta chars like [^\w] -> \W
      // cannot do for [^a] -> a (wrong).
      if (!isMeta(value)) {
        return;
      }

      value = getInverseMeta(value);
    }

    // With the u flag \- is a syntax error outside of a class.
    if (this._hasUFlag && value === '-') {
      escaped = false;
    }

    // Outside of a class \1 may become a reference to a group.
    if (kind === 'oct' && /^\\[1-9]/.test(value)) {
      return;
    }
    if (kind === 'simple' && /\d/.test(value)) {
      escaped = false;
    }

    // With the x flag white space can't be a literal outside of a class. Only
    // the plain space can be escaped with any flags.
    if (this._hasXFlag && kind === 'simple' && /[^\S ]/.test(value)) {
      return;
    }

    path.replace({
      type: 'Char',
      value,
      kind,
      escaped: escaped || shouldEscape(value, this._hasXFlag),
    });
  },
};

function isAppropriateChar(node) {
  return (
    node.type === 'Char' &&
    // We don't extract [\b] (backspace) since \b has different
    // semantics (word boundary).
    node.value !== '\\b'
  );
}

function isMeta(value) {
  return /^\\[dwsDWS]$/.test(value);
}

function getInverseMeta(value) {
  return /[dws]/.test(value) ? value.toUpperCase() : value.toLowerCase();
}

function hasAppropriateSiblings(path) {
  const {parent, index} = path;

  if (parent.type !== 'Alternative') {
    return true;
  }

  const previousNode = parent.expressions[index - 1];
  if (previousNode == null) {
    return true;
  }

  // Don't optimized \1[0] to \10
  if (previousNode.type === 'Backreference' && previousNode.kind === 'number') {
    return false;
  }

  // Don't optimized \2[0] to \20
  if (
    previousNode.type === 'Char' &&
    (previousNode.kind === 'decimal' || previousNode.kind === 'oct')
  ) {
    return false;
  }

  return true;
}

// Note: \{ and \} are always preserved to avoid `a[{]2[}]` turning
// into `a{2}`.
function shouldEscape(value, hasXFlag) {
  // With the x flag a space is skipped, and # starts a comment.
  if (hasXFlag && /[ #]/.test(value)) {
    return true;
  }

  return /[*[()+?$./{}|]/.test(value);
}
