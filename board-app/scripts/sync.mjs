// The game lives in ../game. This makes the Board copy: bundled font instead of a web one, plus the Board SDK.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const game = new URL("../../game/", import.meta.url);
const html = readFileSync(new URL("index.html", game), "utf8")
  .replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]*>\n?/, "")
  .replace("</body>", '<script type="module" src="./src/board.js"></script>\n</body>');
writeFileSync(new URL("../index.html", import.meta.url), html);
mkdirSync(new URL("../public/", import.meta.url), { recursive: true });
for (const f of ["voice.js", "kit.js", "game.js"]) copyFileSync(new URL(f, game), new URL(`../public/${f}`, import.meta.url));
