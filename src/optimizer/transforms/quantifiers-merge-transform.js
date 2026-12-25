/**
 * The MIT License (MIT)
 * Copyright (c) 2017-present Dmitry Soshnikov <dmitry.soshnikov@gmail.com>
 */

'use strict';

const {increaseQuantifierByOne} = require('../../transform/utils');

/**
 * A regexp-tree plugin to merge quantifiers
 *
 * a{2}a+ -> a{3,}
 * a{2}a{3} -> a{5}
 * a{1,2}a{0,3} -> a{1,5}
 */
module.exports = {

  Repetition(path) {
    const {node, parent} = path;

    if (
      parent.type !== 'Alternative' ||
      !path.index) {
      return;
    }

    const previousSibling = path.getPreviousSibling();

    if (!previousSibling) {
      return;
    }

    if (previousSibling.node.type === 'Repetition') {
      if (!previousSibling.getChild().hasEqualSource(path.getChild())) {
        return;
      }

      const quant = node.quantifier;
      const prevQuant = previousSibling.node.quantifier;

      // When r is unambiguous, there are three specific cases:
      // n1 = n2 = 0 and same greediness
      // r defines no groups and same greediness
      // r defines no groups, and one quantifier is greedy open
      if (isUnamb(node.expression)) {
        const noGroups = !defGroups(node.expression);
        if (
          isFromZero(prevQuant) && isFromZero(quant) &&
          prevQuant.greedy == quant.greedy
        ) {
          mergeQuantifiers(node, previousSibling, prevQuant.greedy);
          return;
        }
        if (noGroups && prevQuant.greedy == quant.greedy) {
          mergeQuantifiers(node, previousSibling, prevQuant.greedy);
          return;
        }
        if (noGroups &&
            (isGreedyOpenRange(prevQuant) || isGreedyOpenRange(quant))) {
          mergeQuantifiers(node, previousSibling, true);
          return;
        }
      }

      if (isForward(path)) {
        // r{n1}r{n2,m2} -> r{n1+n2,n1+m2}
        // r{n1}r{n2,m2}? -> r{n1+n2,n1+m2}?
        // r{n1}?r{n2,m2} -> r{n1+n2,n1+m2}
        // r{n1}?r{n2,m2}? -> r{n1+n2,n1+m2}?
        if (isForced(prevQuant)) {
          mergeQuantifiers(node, previousSibling, quant.greedy);
          return;
        }
        // r{n1,m1}r{0,m2} -> r{n1,m1+m2}
        if (prevQuant.greedy && quant.greedy && isFromZero(quant)) {
          mergeQuantifiers(node, previousSibling, true);
          return;
        }
        // r{n1,}r{0,m1} -> r{n1,}
        if (isGreedyOpenRange(prevQuant) && isFromZero(quant)) {
          mergeQuantifiers(node, previousSibling, true);
          return;
        }
        // r{n1,m1}r{0,} -> r{n1,}
        if (isGreedyOpenRange(quant) && isFromZero(quant)) {
          mergeQuantifiers(node, previousSibling, true);
          return;
        }
      } else {
        // r{n1,m1}r{n2} -> r{n1+n2,m1+n2}
        // r{n1,m1}?r{n2} -> r{n1+n2,m1+n2}?
        // r{n1,m1}r{n2}? -> r{n1+n2,m1+n2}
        // r{n1,m1}?r{n2}? -> r{n1+n2,m1+n2}?
        if (isForced(quant)) {
          mergeQuantifiers(node, previousSibling, prevQuant.greedy);
          return;
        }
        // r{0,m1}r{n2,m2} -> r{n2,m1+m2}
        if (prevQuant.greedy && quant.greedy && isFromZero(prevQuant)) {
          mergeQuantifiers(node, previousSibling, true);
          return;
        }
        // r{0,}r{n1,m1} -> r{n1,}
        if (isGreedyOpenRange(prevQuant) && isFromZero(prevQuant)) {
          mergeQuantifiers(node, previousSibling, true);
          return;
        }
        // r{0,m1}r{n1,} -> r{n1,}
        if (isFromZero(prevQuant) && isGreedyOpenRange(quant)) {
          mergeQuantifiers(node, previousSibling, true);
          return;
        }
      }
    } else if (previousSibling.hasEqualSource(path.getChild())){
      // If the path is forward
      // r r{n1, m1} -> r{n1 + 1, m1}  
      if (isForward(path)) {
        increaseQuantifierByOne(node.quantifier);
        previousSibling.remove();
          return;
      }
      // If r is unambigous and defines no groups:
      // r r{n1, m1} -> r{n1 + 1, m1}
      else if (
        isUnamb(node.expression) &&
        !defGroups(node.expression)
      ) {
        increaseQuantifierByOne(node.quantifier);
        previousSibling.remove();
        return;
      }
    } else {
      return;
    }
  }
};

/*
 * Identifies a regex which is greedy and has an open
 * range, meaning it has no limit on it's range
 */
function isGreedyOpenRange(quantifier) {
  return quantifier.greedy &&
    (
      quantifier.kind === '+' ||
      quantifier.kind === '*' ||
      (quantifier.kind === 'Range' && quantifier.to === undefined)
    );
}

/**
 * Extracts the from and to values of a quantifier.
 */
function extractFromTo(quantifier) {
  let from, to;
  if (quantifier.kind === '*') {
    from = 0;
  } else if (quantifier.kind === '+') {
    from = 1;
  } else if (quantifier.kind === '?') {
    from = 0;
    to = 1;
  } else {
    from = quantifier.from;
    if (quantifier.to !== undefined) {
      to = quantifier.to;
    }
  }
  return {from, to};
}

/**
 * A quantifier is forced if its minimum number of iterations
 * is equal to its maximum (e.g. a{3}).
 */
function isForced(quantifier) {
  let {from, to} = extractFromTo(quantifier);
  return from == to;
}

/**
 * A quantifier is FromZero if it has no
 * minimum iterations.
 */
function isFromZero(quantifier) {
  let {from, to} = extractFromTo(quantifier);
  return from == 0;
}

/**
 * Merges two quantifier nodes.
 * Adds the from and to values into the current node,
 * and deletes the previous node.
 */
function mergeQuantifiers(node, previous, greedy) {
  let {from: prevFrom, to: prevTo} = extractFromTo(previous.node.quantifier);
  let {from: nodeFrom, to: nodeTo} = extractFromTo(node.quantifier);

  node.quantifier.kind = 'Range';
  if (prevTo !== undefined && nodeTo !== undefined) {
    node.quantifier.to = prevTo + nodeTo;
  } else {
    delete node.quantifier.to;
  }
  node.quantifier.from = prevFrom + nodeFrom;
  node.quantifier.greedy = greedy;
  previous.remove();
  return;
}

/**
 * Indicates if the matching direction of a path is forward.
 *
 * This means that the deepest lookaround of the path is not a
 * lookbehind. This ensures that the current node will be
 * matched in the forward direction.
 */
function isForward(path) {
  let parent = path.parentPath;

  if (!parent || parent.node.kind == 'Lookahead') {
    return true;
  }

  return parent.node.kind !== 'Lookbehind' && isForward(parent);
}

/**
 * Indicates if the current regex in non ambiguous.
 *
 * This means that the regex can match only in one way for any input.
 * This function does not englobes all possible non ambiguous regex,
 * but is assured to return false in case of an ambiguous regex.
 */
function isUnamb(node) {
  if (
    node.type == 'Epsilon' ||
    node.type == 'Char' ||
    node.type == 'CharacterClass' ||
    node.type == 'UnicodeProperty' ||
    node.type == 'Backreference' ||
    node.type == 'Assertion'
  ) {
    return true;
  } else if (node.type == 'Alternative') {
    return node.expressions.every(x => isUnamb(x));
  } else if (node.type == 'Group') {
    return isUnamb(node.expression);
  } else if (node.type == 'Repetition' && isForced(node.quantifier)) {
    return isUnamb(node.expression);
  } else {
    return false;
  }
}

/**
 * Indicates if the current regex defines a group or not.
 */
function defGroups(node) {
  if (node.type == 'Group') {
    return node.capturing || defGroups(node.expression);
  } else if (node.type == 'Disjunction') {
    return defGroups(node.left) || defGroups(node.right);
  } else if (node.type == 'Alternative') {
    return node.expressions.some(x => defGroups(x));
  } else if (node.type == 'Repetition') {
    return defGroups(node.expression);
  } else if (
    node.type == 'Assertion' &&
    (node.kind == 'Lookahead' || node.kind == 'Lookbehind')
  ) {
    return node.assertion !== null && defGroups(node.assertion);
  } else {
    return false;
  }
}
