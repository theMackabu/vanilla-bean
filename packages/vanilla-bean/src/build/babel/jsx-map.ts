export default function jsxMap({ types: t }: any): any {
  const warned = new Set<string>();

  const isMapCall = (node: any): boolean =>
    t.isCallExpression(node) &&
    t.isMemberExpression(node.callee) &&
    !node.callee.computed &&
    t.isIdentifier(node.callee.property, { name: "map" });

  const keyExprOf = (attr: any): any => {
    if (!attr.value) return t.booleanLiteral(true);
    if (t.isStringLiteral(attr.value)) return t.stringLiteral(attr.value.value);
    if (t.isJSXExpressionContainer(attr.value)) return attr.value.expression;
    return null;
  };

  const takeKey = (node: any): any => {
    if (!t.isJSXElement(node)) return null;
    const attrs = node.openingElement.attributes;
    for (let i = 0; i < attrs.length; i++) {
      const attr = attrs[i];
      if (!t.isJSXAttribute(attr) || !t.isJSXIdentifier(attr.name, { name: "key" })) continue;
      attrs.splice(i, 1);
      return keyExprOf(attr);
    }
    return null;
  };

  const warnMissingKey = (state: any): void => {
    const file = state.file?.opts?.filename || "<unknown>";
    if (warned.has(file)) return;
    warned.add(file);
    if (process.env.NODE_ENV === "production") return;
    console.warn(`[vanilla-bean] JSX .map() in ${file} has no key prop; using item identity/index fallback.`);
  };

  return {
    name: "jsx-map",
    visitor: {
      JSXExpressionContainer(path: any, state: any) {
        const expr = path.node.expression;
        if (!isMapCall(expr)) return;
        if (!t.isJSXElement(path.parent) && !t.isJSXFragment(path.parent)) return;

        const render = expr.arguments[0];
        if (!t.isArrowFunctionExpression(render) && !t.isFunctionExpression(render)) return;

        if (expr.arguments.length !== 1 || render.params.length > 2 || render.params.some((p: any) => t.isRestElement(p))) return;
        const body = render.body;
        const element = t.isBlockStatement(body) && body.body.length === 1 && t.isReturnStatement(body.body[0])
          ? body.body[0].argument : body;
        if (!t.isJSXElement(element) && !t.isJSXFragment(element)) return;
        let key = takeKey(element);
        let keyParams = render.params.map((param: any) => t.cloneNode(param));
        if (!key) {
          warnMissingKey(state);
          keyParams = [t.identifier("item"), t.identifier("index")];
          key = t.logicalExpression("??", t.identifier("item"), t.identifier("index"));
        }

        const keyFn = t.arrowFunctionExpression(keyParams, key);
        path.node.expression = t.jsxElement(
          t.jsxOpeningElement(t.jsxIdentifier("For"), [
            t.jsxAttribute(t.jsxIdentifier("each"), t.jsxExpressionContainer(t.cloneNode(expr.callee.object))),
            t.jsxAttribute(t.jsxIdentifier("key"), t.jsxExpressionContainer(keyFn)),
          ]),
          t.jsxClosingElement(t.jsxIdentifier("For")),
          [t.jsxExpressionContainer(render)],
        );
      },
    },
  };
}
