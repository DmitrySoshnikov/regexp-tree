/**
 * The MIT License (MIT)
 * Copyright (c) 2017-present Dmitry Soshnikov <dmitry.soshnikov@gmail.com>
 */

'use strict';

/**
 * A regexp-tree plugin to remove `x` flag `/foo/x` to `/foo/`.
 *
 * Note: other features of `x` flags (whitespace, comments) are
 * already removed at parsing stage.
 */
module.exports = {
  // Only run this plugin if we have `x` flag.
  shouldRun(ast) {
    return ast.flags.includes('x');
  },

  RegExp({node}) {
    node.flags = node.flags.replace('x', '');
  },

  // `\ ` and `\#` are needed only with the `x` flag, and are invalid
  // identity escapes with the `u` flag.
  Char({node}) {
    if (node.escaped && /[ #]/.test(node.value)) {
      delete node.escaped;
    }
  },
};
