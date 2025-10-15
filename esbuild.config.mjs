import esbuild from 'esbuild';
import { readFileSync } from 'fs';

const isWatch = process.argv.includes('--watch');

const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));

const options = {
  entryPoints: ['src/main.ts'],
  bundle: true,
  outfile: 'main.js',
  sourcemap: isWatch,
  format: 'cjs',
  platform: 'node',
  target: 'es2018',
  external: ['obsidian'],
  define: {
    'process.env.PLUGIN_VERSION': JSON.stringify(manifest.version)
  }
};

if (isWatch) {
  const context = await esbuild.context(options);
  await context.watch();
  console.log('👀 Watching for changes...');
} else {
  esbuild.build(options).catch(() => process.exit(1));
}
