const CTX = "__vanilla_ctx";

export default function signals({ types: t }: any): any {
  const get = (name: string) => t.callExpression(t.identifier(name), [t.identifier(CTX)]);
  const set = (name: string, val: any) => t.callExpression(t.identifier(name), [t.identifier(CTX), val]);

  function imported(p: any, callee: any, name: string): boolean {
    if (!t.isIdentifier(callee)) return false;
    const binding = p.scope.getBinding(callee.name)?.path;
    return binding?.isImportSpecifier() && binding.parent.source.value === "vanilla-bean" &&
      binding.node.imported.name === name;
  }

  function rewriteSignal(p: any): void {
    const { node } = p;
    if (!t.isIdentifier(node.id) || !node.init) return;
    if (!t.isCallExpression(node.init) || !imported(p, node.init.callee, "signal"))
      return;
    const name = node.id.name;
    const binding = p.scope.getBinding(name);
    if (!binding) return;

    for (const ref of binding.referencePaths) {
      const parent = ref.parentPath;
      if (parent.isCallExpression() && parent.node.callee === ref.node) {
        const args = parent.node.arguments;
        if (!(t.isIdentifier(args[0]) && args[0].name === CTX)) args.unshift(t.identifier(CTX));
        ref.skip();
        continue;
      }
      if (parent.isAssignmentExpression() && parent.node.left === ref.node) continue;
      if (parent.isUpdateExpression()) continue;
      if (parent.isReturnStatement()) continue;
      ref.replaceWith(get(name));
      ref.skip();
    }

    for (const v of binding.constantViolations) {
      if (v.isAssignmentExpression() && t.isIdentifier(v.node.left, { name })) {
        const op = v.node.operator;
        const right = v.node.right;
        const operator = op.slice(0, -1);
        const logical = ["&&", "||", "??"].includes(operator);
        const value = op === "=" || logical ? right : t.binaryExpression(operator, get(name), right);
        const tmp = v.scope.generateDeclaredUidIdentifier("value");
        const write = t.sequenceExpression([t.assignmentExpression("=", tmp, value), set(name, tmp), tmp]);
        v.replaceWith(logical ? t.logicalExpression(operator, get(name), write) : write);
      } else if (v.isUpdateExpression() && t.isIdentifier(v.node.argument, { name })) {
        const tmp = v.scope.generateDeclaredUidIdentifier("value");
        const result = v.scope.generateDeclaredUidIdentifier("result");
        v.replaceWith(t.sequenceExpression([
          t.assignmentExpression("=", tmp, get(name)),
          t.assignmentExpression("=", result, t.updateExpression(v.node.operator, tmp, v.node.prefix)),
          set(name, tmp),
          result,
        ]));
      }
    }
  }

  function rewriteTupleSignal(p: any): void {
    const { node } = p;
    if (!t.isArrayPattern(node.id) || !t.isCallExpression(node.init)) return;
    const callee = node.init.callee;
    if (!imported(p, callee, "useTransition")) return;
    const first = node.id.elements[0];
    if (!t.isIdentifier(first)) return;
    const binding = p.scope.getBinding(first.name);
    if (!binding) return;
    for (const ref of binding.referencePaths) {
      const parent = ref.parentPath;
      if (parent.isCallExpression() && parent.node.callee === ref.node) {
        const args = parent.node.arguments;
        if (!(t.isIdentifier(args[0]) && args[0].name === CTX)) args.unshift(t.identifier(CTX));
        ref.skip();
        continue;
      }
      if (parent.isReturnStatement()) continue;
      ref.replaceWith(get(first.name));
      ref.skip();
    }
  }

  function rewriteDestructure(p: any): void {
    const { node } = p;
    if (!t.isObjectPattern(node.id) || !t.isCallExpression(node.init)) return;
    const callee = node.init.callee;
    if (!imported(p, callee, "useLocation")) return;
    for (const prop of node.id.properties) {
      if (!t.isObjectProperty(prop) || !t.isIdentifier(prop.value) || !t.isIdentifier(prop.key)) continue;
      const binding = p.scope.getBinding(prop.value.name);
      if (!binding) continue;
      for (const ref of binding.referencePaths) {
        ref.replaceWith(t.memberExpression(t.callExpression(t.cloneNode(callee), []), t.identifier(prop.key.name)));
        ref.skip();
      }
    }
  }

  return {
    name: "framework-signals",
    visitor: {
      VariableDeclarator(path: any) {
        rewriteSignal(path);
        rewriteTupleSignal(path);
        rewriteDestructure(path);
      },
    },
  };
}
