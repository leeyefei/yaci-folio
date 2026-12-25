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
}

export const BOOKS: BookMeta[] = [
  {
    id: "ielts",
    label: "雅思核心 7,298",
    short: "雅思",
    base: "/atlas",
    note: "一词一画 · 例句 · 真人录音 · 五关",
  },
  {
    id: "pep-xiaoxue",
    label: "小学英语（人教 PEP）",
    short: "小学",
    base: "/books/pep-xiaoxue",
    note: "三—六年级课本词表 · 697 词",
  },
  {
    id: "pep-chuzhong",
    label: "初中英语（人教 PEP）",
    short: "初中",
    base: "/books/pep-chuzhong",
    note: "七—九年级课本词表 · 2,419 词",
  },
  {
    id: "pep-gaozhong",
    label: "高中英语（人教 PEP）",
    short: "高中",
    base: "/books/pep-gaozhong",
    note: "必修 + 选择性必修 · 2,708 词",
  },
];

export const DEFAULT_BOOK = BOOKS[0].id;

export function bookById(id?: string | null): BookMeta {
  return BOOKS.find((b) => b.id === id) ?? BOOKS[0];
}
