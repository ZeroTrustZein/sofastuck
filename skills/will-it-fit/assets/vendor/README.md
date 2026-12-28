# Third-party code

Everything here is copied in so the skill works without installing or downloading anything.

| File | From | Licence |
| --- | --- | --- |
| `three.min.js` | three.js 0.188.0, only the parts the page uses | MIT, `three.LICENSE.txt` |
| `jpeg-decoder.cjs` | jpeg-js 0.4.4, `lib/decoder.js`, unchanged | Apache-2.0 header in the file, package under BSD-3-Clause, `jpeg-js.LICENSE.txt` |

To rebuild `three.min.js`: `npm i three@0.188.0 esbuild`, then
`npx esbuild three-entry.js --bundle --minify --format=esm --legal-comments=inline --outfile=three.min.js`.
