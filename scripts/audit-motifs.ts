import { readFileSync } from "node:fs";
import { matchMotif } from "../src/lib/motifs.ts";
const BOOKS = ["pep-xiaoxue","pep-chuzhong","pep-gaozhong","cet4","cet6","kaoyan"];
const rows: string[] = [];
for (const b of BOOKS) {
  const pics = new Set<string>(JSON.parse(readFileSync(`./public/books/${b}/pictures.json`,"utf8")).words);
  const d = JSON.parse(readFileSync(`./public/books/${b}/index.json`,"utf8"));
  for (const r of d.words) {
    const w = r[0].toLowerCase();
    if (pics.has(w)) continue;
    const m = matchMotif(r[2], w);
    if (m) rows.push(`${m.padEnd(10)} ${r[1].padEnd(16)} ${r[2].slice(0,30)}`);
  }
}
const step = Math.floor(rows.length/70);
for (let i=0;i<rows.length && i/step<70;i+=step) console.log(rows[i]);
