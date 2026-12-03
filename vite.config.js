export default {
  base: './',
  resolve: { preserveSymlinks: true },
  test: { environment: 'jsdom', clearMocks: true, pool: 'threads' },
};
