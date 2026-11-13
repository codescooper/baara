const jar = () => (globalThis.__baaraTestCookies ||= {});

export const cookies = async () => ({
  get: (name) => {
    const store = jar();
    return Object.prototype.hasOwnProperty.call(store, name) ? { name, value: store[name] } : undefined;
  },
});

export const redirect = (path) => {
  const error = new Error(`NEXT_REDIRECT:${path}`);
  error.digest = `NEXT_REDIRECT;replace;${path};`;
  throw error;
};

