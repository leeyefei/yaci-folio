# 雅词 Folio 词库 / Vocabulary Dataset

- `word-atlas.json`：完整结构化数据（7,298 词条，含释义、英美双音例句与词族关联）
- `word-atlas.csv`：表格版（可直接导入电子表格、Anki 或数据分析工具）

字段说明：[../docs/dataset.md](../docs/dataset.md)。授权：CC BY 4.0，署名 “Word Atlas contributors”。

---

### 怎么用它 / How to use

- **网页版（装在本机，打开即用）**：按 [README](../README.md) 的一键脚本或三条命令装到电脑上，浏览器打开 http://127.0.0.1:5188 即可开始学习。
- **只要数据**：直接取本目录的 JSON / CSV，配合自己的脚本、课件或电子表格使用：

```python
import json
from pathlib import Path

words = json.loads(Path("data/word-atlas.json").read_text(encoding="utf-8"))
print(len(words), words[0]["word"])
```

授权与署名要求见 [CONTENT_LICENSE.md](../CONTENT_LICENSE.md)，项目主页见 [README](../README.md)。
