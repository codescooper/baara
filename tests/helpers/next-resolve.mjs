// Route handlers import "next/headers" and "next/navigation", which cannot run outside a
// Next server. These hooks let the test suite execute the real handlers by resolving those
// two specifiers to a local stub, so no route code is modified for testability.
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "next/headers" || specifier === "next/navigation") {
    return { url: new URL("./next-stub.mjs", import.meta.url).href, shortCircuit: true };
  }
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    // Next resolves extensionless relative imports; Node ESM does not.
    if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier)) {
      for (const suffix of [".ts", ".tsx", "/index.ts", "/index.tsx"]) {
        try {
          return await nextResolve(`${specifier}${suffix}`, context);
        } catch { /* essai suivant */ }
      }
    }
    throw error;
  }
}

