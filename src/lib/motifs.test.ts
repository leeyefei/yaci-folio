import assert from "node:assert/strict";
import { test } from "node:test";
import { matchMotif, pickMotif, splitSenses } from "./motifs.ts";

test("义项拆分去掉词性与括注", () => {
  assert.deepEqual(splitSenses("n. 观点；看法，意见"), ["观点", "看法", "意见"]);
  assert.deepEqual(splitSenses("adj. 快乐的（常用）"), ["快乐的"]);
});

test("单字关键词不会吃进长词里", () => {
  // 旧版「蜗牛」会命中「牛」，「作曲家」会命中「家」
  assert.notEqual(matchMotif("n. 蜗牛；迟钝的人"), "cow");
  assert.notEqual(matchMotif("n. 作曲家"), "home");
  assert.notEqual(matchMotif("n. 冲压机；打洞器"), "run");
});

test("义项本身就是一个字时仍然命中", () => {
  assert.equal(matchMotif("n. 山"), "mountain");
  assert.equal(matchMotif("n. 鱼"), "fish");
});

test("否定会翻转情绪类题材", () => {
  assert.equal(matchMotif("adj. 不礼貌的"), "sad");
  assert.equal(matchMotif("adj. 礼貌的"), "smile");
});

test("长关键词压过短关键词", () => {
  assert.equal(matchMotif("n. 中国航天员", "taikonaut"), "star");
});

test("功能词按词形直接给出答案", () => {
  assert.equal(matchMotif("pron. 我", "me"), "person");
  assert.equal(matchMotif("num. 五", "five"), "number");
  assert.equal(matchMotif("adv. 然后；那时", "then"), "clock");
  assert.equal(matchMotif("prep. 在……上面", "on"), "arrow");
});

test("空释义回落到山水散列，而不是随机乱给", () => {
  const a = pickMotif("zephyr", "");
  const b = pickMotif("zephyr", "");
  assert.equal(a, b, "同一个词必须稳定");
  assert.ok(a.length > 0);
});

test("撒娇式长释义不会把次要义项当主语", () => {
  // want 的第一义是「需要」，不该被第三义「贫困」里的「困」带去 sleep
  assert.notEqual(matchMotif("n. 需要；缺乏；贫困；必需品", "want"), "sleep");
});

test("尾字白名单救回短复合词，但不放动物字进来", () => {
  assert.equal(matchMotif("熬夜"), "night");
  assert.equal(matchMotif("存钱，攒钱"), "coin");
  assert.equal(matchMotif("北京烤鸭"), "eat");
  // 蜗牛、河马这类不能因为尾字是动物就被当成那个动物
  assert.notEqual(matchMotif("n. 蜗牛；迟钝的人"), "cow");
  assert.notEqual(matchMotif("n. 河马"), "horse");
});

test("文书、约定、阶梯、铃各有专属图元", () => {
  assert.equal(matchMotif("v. 揭露；暴露"), "scroll");
  assert.equal(matchMotif("n. 联盟；社团"), "handshake");
  assert.equal(matchMotif("n. 阶梯；途径"), "ladder");
  assert.equal(matchMotif("n. 警报；闹钟"), "bell");
});

test("脾气不好不能配笑脸", () => {
  assert.equal(matchMotif("adj. 脾气不好的；易怒的"), "sad");
  assert.equal(matchMotif("v. 责备；归咎"), "sad");
});
