// An inert stand-in for any third-party export: callable, constructible, chainable, never awaitable.
export function any(label = "stub") {
  const target = function () {};
  const p = new Proxy(target, {
    get(_t, key) {
      if (key === "then") return undefined; // never look like a thenable
      if (key === Symbol.toPrimitive) return () => `[stub ${label}]`;
      if (key === Symbol.iterator) return () => [][Symbol.iterator](); // iterating a stub yields nothing (module-level `new Map(stub)` etc.)
      if (key === Symbol.asyncIterator) return undefined;
      if (key === "toString") return () => `[stub ${label}]`;
      return any(`${label}.${String(key)}`);
    },
    apply: () => any(`${label}()`),
    construct: () => any(`new ${label}`),
  });
  return p;
}
