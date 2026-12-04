// Refait les bibliothèques embarquées dans app/js/vendor/ (Firebase et QR code).
// L'appli n'a pas d'étape de compilation : ces deux fichiers sont des copies figées.
//   npm install && npm run vendor
import { build } from 'esbuild';

const common = { bundle: true, format: 'esm', minify: true, target: 'es2020', legalComments: 'none' };
await build({ ...common, entryPoints: ['tools/vendor/firebase-entry.js'], outfile: 'app/js/vendor/firebase.js' });
await build({ ...common, entryPoints: ['tools/vendor/qr-entry.js'], outfile: 'app/js/vendor/qrcode.js' });
console.log('app/js/vendor/ à jour');
