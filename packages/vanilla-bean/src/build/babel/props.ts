// A component's props arrive as getters when the caller wrote an expression
// (`<Card value={total} />`), so they stay reactive. Rewrite each read of a
// prop inside the component to `__read(prop)`, which lets props be used like
// plain values in attributes, text and logic alike.
export default function props({ types: t }: any): any {
  const isCap = (name?: string): boolean => !!name && /^[A-Z]/.test(name);
  const read = (node: any) => t.callExpression(t.identifier("__read"), [node]);

  function isComponent(p: any): boolean {
    const parent = p.parentPath;
    if (parent.isExportDefaultDeclaration()) return true;
    if (p.isFunctionDeclaration()) return isCap(p.node.id?.name);
    if (parent.isVariableDeclarator()) return t.isIdentifier(parent.node.id) && isCap(parent.node.id.name);
    return (
      parent.isAssignmentExpression() &&
      t.isMemberExpression(parent.node.left) &&
      t.isIdentifier(parent.node.left.property, { name: "fallback" })
    );
  }

  function rewriteBinding(scope: any, name: string): void {
    const binding = scope.getBinding(name);
    if (!binding || binding.constantViolations.length) return;
    for (const ref of binding.referencePaths) {
      if (!ref.isIdentifier()) continue;
      const parent = ref.parentPath;
      if (parent.isObjectProperty() && parent.node.shorthand) parent.node.shorthand = false;
      ref.replaceWith(read(t.identifier(name)));
      ref.skip();
    }
  }

  // `children` is left alone: it is built by the parent, not read as a value.
  function rewritePattern(pattern: any, scope: any): void {
    for (const prop of pattern.properties) {
      if (!t.isObjectProperty(prop) || t.isIdentifier(prop.key, { name: "children" })) continue;
      const target = t.isAssignmentPattern(prop.value) ? prop.value.left : prop.value;
      if (t.isIdentifier(target)) rewriteBinding(scope, target.name);
    }
  }

  function rewriteObject(scope: any, name: string): void {
    const binding = scope.getBinding(name);
    if (!binding || binding.constantViolations.length) return;
    for (const ref of binding.referencePaths) {
      const parent = ref.parentPath;
      if (parent.isVariableDeclarator() && parent.node.init === ref.node && t.isObjectPattern(parent.node.id)) {
        rewritePattern(parent.node.id, parent.scope);
        continue;
      }
      if (!parent.isMemberExpression() || parent.node.object !== ref.node) continue;
      if (!parent.node.computed && t.isIdentifier(parent.node.property, { name: "children" })) continue;
      const outer = parent.parentPath;
      if (outer.isAssignmentExpression() && outer.node.left === parent.node) continue;
      if (outer.isUpdateExpression() || outer.isUnaryExpression({ operator: "delete" })) continue;
      parent.replaceWith(read(parent.node));
      parent.skip();
    }
  }

  function visit(p: any): void {
    if (!isComponent(p)) return;
    const param = p.node.params[0];
    if (t.isObjectPattern(param)) rewritePattern(param, p.scope);
    else if (t.isIdentifier(param)) rewriteObject(p.scope, param.name);
  }

  return {
    name: "framework-props",
    visitor: {
      FunctionDeclaration: visit,
      FunctionExpression: visit,
      ArrowFunctionExpression: visit,
    },
  };
}
