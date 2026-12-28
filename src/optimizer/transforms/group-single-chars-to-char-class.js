/**
 * The MIT License (MIT)
 * Copyright (c) 2017-present Dmitry Soshnikov <dmitry.soshnikov@gmail.com>
 */

'use strict';

/**
 * A regexp-tree plugin to replace single char group disjunction to char group
 *
 * a|b|c -> [abc]
 * [12]|3|4 -> [1234]
 * [A-Z]|[a-z] -> [A-Za-z]
 * (a|b|c) -> ([abc])
 * (?:a|b|c) -> [abc]
 * (?:a|b|]) -> [\]ab]
 */
module.exports = {
  Disjunction(path) {
    const {node, parent} = path;

    if (!handlers[parent.type]) {
      return;
    }

    const charset = new Map();

    // All the chars and ranges, also those with the same key.
    const nodes = [];

    if (!shouldProcess(node, charset, nodes) || !charset.size) {
      return;
    }

    if (!canMergeRanges(nodes)) {
      return;
    }

    const characterClass = {
      type: 'CharacterClass',
      expressions: Array.from(charset.keys())
        .sort()
        .map(key => escapeInCharClass(charset.get(key))),
    };

    handlers[parent.type](path.getParent(), characterClass);
  },
};

const handlers = {
  RegExp(path, characterClass) {
    const {node} = path;

    node.body = characterClass;
  },

  Group(path, characterClass) {
    const {node} = path;

    if (node.capturing) {
      node.expression = characterClass;
    } else {
      path.replace(characterClass);
    }
  },
};

/**
 * A bare ] is fine outside of a class, but would close the new class.
 */
function escapeInCharClass(node) {
  if (node.kind === 'simple' && node.value === ']') {
    return Object.assign({}, node, {escaped: true});
  }
  return node;
}

/**
 * Whether chars and ranges can become one char class. With a range, only
 * chars which mean the same next to any other char are accepted. For example,
 * [\ud800-\ud802]|\udc00 would get a surrogate pair with the u flag, and
 * [\c]|[d-f] would get \cd. Decimal and octal escapes can have a wrong code
 * point, so the next transforms could merge them into a range by mistake.
 */
function canMergeRanges(nodes) {
  return (
    !nodes.some(({type}) => type === 'ClassRange') ||
    nodes.every(node =>
      node.type === 'ClassRange'
        ? isPlainChar(node.from) && isPlainChar(node.to)
        : isPlainChar(node)
    )
  );
}

function isPlainChar({kind, value, escaped}) {
  if (kind === 'simple') {
    // One char, but not a surrogate: the lower case of \u0130 has two chars.
    return (
      /^[^\ud800-\udfff]$/.test(value) && !(escaped && /[cxu]/.test(value))
    );
  }
  return kind === 'meta' || kind === 'hex';
}

function shouldProcess(expression, charset, nodes) {
  if (!expression) {
    // Abort on empty disjunction part
    return false;
  }

  const {type} = expression;

  if (type === 'Disjunction') {
    const {left, right} = expression;

    return (
      shouldProcess(left, charset, nodes) &&
      shouldProcess(right, charset, nodes)
    );
  } else if (type === 'Char') {
    if (expression.kind === 'meta' && expression.symbol === '.') {
      return false;
    }

    const {value} = expression;

    charset.set(value, expression);
    nodes.push(expression);

    return true;
  } else if (type === 'ClassRange') {
    const {from, to} = expression;

    charset.set(`${from.value}-${to.value}`, expression);
    nodes.push(expression);

    return true;
  } else if (type === 'CharacterClass' && !expression.negative) {
    return expression.expressions.every(expression =>
      shouldProcess(expression, charset, nodes)
    );
  }

  return false;
}
