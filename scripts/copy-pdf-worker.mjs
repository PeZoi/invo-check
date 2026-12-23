import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const candidates = [
  path.join(rootDir, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.min.mjs'),
  path.join(rootDir, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.mjs'),
];

const sourcePath = candidates.find((candidate) => fs.existsSync(candidate));
const publicDir = path.join(rootDir, 'public');
const targetPath = path.join(publicDir, 'pdf.worker.min.mjs');

if (!sourcePath) {
  console.warn('[copy-pdf-worker] Không tìm thấy pdf.worker.min.mjs trong node_modules/pdfjs-dist/build. Bỏ qua.');
  process.exit(0);
}

fs.mkdirSync(publicDir, { recursive: true });
fs.copyFileSync(sourcePath, targetPath);
console.log(`[copy-pdf-worker] Đã sao chép PDF.js worker -> public/pdf.worker.min.mjs`);
