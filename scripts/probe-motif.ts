import { matchMotif, splitSenses } from "../src/lib/motifs.ts";
const cases: [string, string][] = [
  ["taikonaut", "n. 中国航天员"],
  ["sue", "vt. 控告；请求"],
  ["echo", "n. 回音；效仿"],
  ["means", "n. 手段；方法；财产"],
  ["punch", "n. 冲压机；打洞器；钻孔机"],
  ["hugo award", "雨果奖（科幻文学奖）"],
  ["I", "n. 碘元素；英语字母I"],
  ["snail", "n. 蜗牛；迟钝的人"],
  ["arm", "n. 胳膊"],
];
for (const [w, zh] of cases) console.log(w.padEnd(12), JSON.stringify(splitSenses(zh)), "→", matchMotif(zh, w));
