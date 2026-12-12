// Used by babel-jest only: the sources are ES modules, Jest runs CommonJS.
module.exports = {
  presets: [['@babel/preset-env', { targets: { node: 'current' } }]],
};
