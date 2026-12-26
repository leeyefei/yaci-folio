import { readFileSync } from "node:fs";
import { pickMotif, matchMotif } from "../src/lib/motifs.ts";

const BOOKS = ["pep-xiaoxue", "pep-chuzhong", "pep-gaozhong", "cet4", "cet6", "kaoyan"];
const atlas = JSON.parse(readFileSync("./public/atlas/index.json", "utf8"));
const have = new Set<string>();
for (const w of atlas.words) if (w[6] & 1) have.add(w[0].toLowerCase());

let all = 0, hit = 0, withReal = 0, need = 0, needHit = 0;
const miss: string[] = [];
const all_miss: string[] = [];
for (const b of BOOKS) {
  const pics = JSON.parse(readFileSync(`./public/books/${b}/pictures.json`, "utf8"));
  const pic = new Set<string>(pics.words);
  const d = JSON.parse(readFileSync(`./public/books/${b}/index.json`, "utf8"));
  let h = 0, r = 0, m = 0;
  for (const row of d.words) {
    const [w, word, zh] = [row[0].toLowerCase(), row[1], row[2]];
    all++;
    if (pic.has(w)) { withReal++; r++; }
    else {
      m++;
      if (matchMotif(zh, w)) { h++; needHit++; miss.push(""); }
      else { miss.push(`${word}\t${zh}`); all_miss.push(`${word}|${zh}`); }
    }
    if (matchMotif(zh, w)) hit++;
  }
  console.log(`${b.padEnd(14)} 词 ${String(d.words.length).padStart(5)}  实图 ${String(r).padStart(5)}  程序图 ${String(m).padStart(4)}（其中对上题材 ${h}，${(h/Math.max(1,m)*100).toFixed(0)}%）`);
}
console.log(`\n总词 ${all}，实图 ${withReal}（${(withReal/all*100).toFixed(0)}%），程序图 ${all-withReal}，规则命中 ${needHit}（${(needHit/(all-withReal)*100).toFixed(0)}%）`);
console.log(`\n未命中样本（前 40）：`);
console.log(miss.filter(Boolean).slice(0, 40).join("\n"));
import("node:fs").then(fs=>fs.writeFileSync("/tmp/miss.txt", all_miss.join("\n")));
