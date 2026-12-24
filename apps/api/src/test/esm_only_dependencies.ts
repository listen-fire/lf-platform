// The domutils override (root package.json) brings in 4.x, which is an ES module only
// package along with the packages it depends on. Node 24 loads them through `require`;
// jest's CommonJS runtime cannot, so jest rewrites their `.js` files.
export const esmOnlyPackages = ['domutils', 'domhandler', 'dom-serializer', 'domelementtype', 'entities'];

export const esmOnlyTransform = {
  '/node_modules/\\.pnpm/(?:domutils|domhandler|dom-serializer|domelementtype|entities)@[^/]+/.+\\.js$': [
    'babel-jest',
    { babelrc: false, configFile: false, presets: [['@babel/preset-env', { targets: { node: 'current' } }]] },
  ],
};

// The pnpm store path contains `/node_modules/` twice, so both the store directory and the
// package's own folder are let through. `extra` is a regex alternative for other packages.
export const transformIgnorePatternsFor = (extra?: string): string[] => {
  const names = esmOnlyPackages.join('|');
  return [`/node_modules/(?!\\.pnpm/(?:${names})@|(?:${names})/${extra ? `|${extra}` : ''})`];
};
