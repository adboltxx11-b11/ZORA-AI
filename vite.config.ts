import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'inline-singlefile-index',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const distIndexPath = path.join(distDir, 'index.html');
          if (!fs.existsSync(distIndexPath)) {
            return;
          }

          let html = fs.readFileSync(distIndexPath, 'utf8');

          // Inline CSS stylesheets (and embed woff2 fonts cleanly)
          html = html.replace(
            /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']\/?(assets\/[^"']+\.css)["'][^>]*>/gi,
            (fullTag, relCssPath: string) => {
              const cssPath = path.join(distDir, relCssPath);
              if (!fs.existsSync(cssPath)) return fullTag;
              let css = fs.readFileSync(cssPath, 'utf8');
              css = css.replace(/url\(\/?(assets\/[^)]+\.woff2)\)/gi, (uMatch, relFont: string) => {
                const fontPath = path.join(distDir, relFont);
                if (!fs.existsSync(fontPath)) return uMatch;
                const b64 = fs.readFileSync(fontPath).toString('base64');
                return `url(data:font/woff2;base64,${b64})`;
              });
              return `<style>${css}</style>`;
            },
          );

          // Load image assets from src/assets/images to embed as data URIs inside the JS bundle
          const srcImagesDir = path.resolve(__dirname, 'src/assets/images');
          const imageDataMap = new Map<string, string>();
          if (fs.existsSync(srcImagesDir)) {
            for (const file of fs.readdirSync(srcImagesDir)) {
              const ext = path.extname(file).toLowerCase();
              if (ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp') {
                const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
                const b64 = fs.readFileSync(path.join(srcImagesDir, file)).toString('base64');
                imageDataMap.set(`/src/assets/images/${file}`, `data:${mime};base64,${b64}`);
              }
            }
          }

          // Inline module JS scripts cleanly
          html = html.replace(
            /<script\b[^>]*type=["']module["'][^>]*src=["']\/?(assets\/[^"']+\.js)["'][^>]*><\/script>/gi,
            (fullTag, relJsPath: string) => {
              const jsPath = path.join(distDir, relJsPath);
              if (!fs.existsSync(jsPath)) return fullTag;
              let js = fs.readFileSync(jsPath, 'utf8');
              for (const [assetPath, dataUri] of imageDataMap.entries()) {
                js = js.split(assetPath).join(dataUri);
              }
              js = js.replace(/<\/script/gi, '<\\/script');
              return `<script type="module">${js}</script>`;
            },
          );

          fs.writeFileSync(distIndexPath, html, 'utf8');

          const standaloneDir = path.resolve(__dirname, 'standalone');
          fs.mkdirSync(standaloneDir, {recursive: true});
          fs.writeFileSync(path.join(standaloneDir, 'index.html'), html, 'utf8');
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
