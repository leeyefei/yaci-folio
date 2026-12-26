/**
 * 词书清单。每本词书都是独立的图鉴数据集（index.json + entries），
 * 学习进度按 datasetId 分账，切换词书互不影响。
 */
export interface BookMeta {
  id: string;
  /** 设置页里显示的完整名称。 */
  label: string;
  /** 顶栏/胶囊里的短名。 */
  short: string;
  /** 数据集目录（相对站点根）。 */
  base: string;
  /** 一句话说明。 */
  note: string;
  /** 书脊印章上的一个字。 */
  seal: string;
  /** 词条数，用于卡片角标。 */
  words: number;
  /** 闭环关卡数：有例句五关，没有三关。 */
  stages: number;
}

export const BOOKS: BookMeta[] = [
  {
    id: "ielts",
    label: "雅思核心词汇",
    short: "雅思",
    base: "/atlas",
    note: "一词一画 · 例句 · 真人录音",
    seal: "雅",
    words: 7298,
    stages: 5,
  },
  {
    id: "pep-xiaoxue",
    label: "小学英语（人教 PEP）",
    short: "小学",
    base: "/books/pep-xiaoxue",
    note: "三—六年级课本词表",
    seal: "小",
    words: 697,
    stages: 3,
  },
  {
    id: "pep-chuzhong",
    label: "初中英语（人教 PEP）",
    short: "初中",
    base: "/books/pep-chuzhong",
    note: "七—九年级课本词表",
    seal: "初",
    words: 2419,
    stages: 3,
  },
  {
    id: "pep-gaozhong",
    label: "高中英语（人教 PEP）",
    short: "高中",
    base: "/books/pep-gaozhong",
    note: "必修 + 选择性必修",
    seal: "高",
    words: 2708,
    stages: 3,
  },
  {
    id: "cet4",
    label: "四级词汇（CET-4）",
    short: "四级",
    base: "/books/cet4",
    note: "四级大纲 · 按 A—Z 排",
    seal: "四",
    words: 4075,
    stages: 3,
  },
  {
    id: "cet6",
    label: "六级词汇（CET-6）",
    short: "六级",
    base: "/books/cet6",
    note: "六级大纲 · 含四级基础词",
    seal: "六",
    words: 5339,
    stages: 3,
  },
  {
    id: "kaoyan",
    label: "考研词汇（英语一）",
    short: "考研",
    base: "/books/kaoyan",
    note: "考研英语一大纲",
    seal: "研",
    words: 5669,
    stages: 3,
  },
];

export const DEFAULT_BOOK = BOOKS[0].id;

export function bookById(id?: string | null): BookMeta {
  return BOOKS.find((b) => b.id === id) ?? BOOKS[0];
}
