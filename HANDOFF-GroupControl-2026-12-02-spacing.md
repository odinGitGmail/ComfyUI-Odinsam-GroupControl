# HANDOFF · GroupControl · 2026-12-02

## 现象（对照画布截图）

同一「分组控制」节点：

- **矮**：五行 toggle 挤在一起（接近正常内容高）
- **高**：用户拉高后，行与行之间被撑出大块空白（开关间距被网格拉开）

## 归属：业务仓要改（GroupControl）

根因在业务前端，不是 Text2Image / FormatPaths。

### 1. 拉高后行距被撑开

- `web/group_control.js` 的 `fitHeight()` 只在 sync 时按行数 `setSize` 到内容高。
- 用户之后仍可纵向拉高；Comfy Vue 网格会把每个 `.lg-node-widget` stretch，行距变大。
- 你们已 `pinDomWidgetHeight(..., ROW_H)`，但**没有**禁止用户把节点拉得比内容更高，也没有在 `onResize` 后重新收高/顶对齐。

**建议（二选一或组合）：**

1. **锁高**：`onResize` 后若 `size[1] > 内容高`，立刻 `fitHeight()` 收回；或禁用纵向 resize。
2. **顶对齐**：拉高时允许空白只出现在**底部**，行本身不 stretch（行宿主 `align-self:start` + 固定行高，且不要被全局 KIT CSS 的 stretch 规则误伤）。

### 2. 绕过 KIT「启用皮肤」开关

- 当前 `loadKitOnce()` 会 `ensureStylesheet(.../css/odinsam_kit.css)`，**不读** `OdinSamKit.UI.EnableSkin`。
- KIT 默认皮肤已改为**禁用**；但 GroupControl 仍会强行挂上皮肤 CSS，并自建 `osk-widget-row` / toggle。
- 结果：全局关皮肤时，分组控制仍像「半套皮肤」，且和 KIT 主开关行为不一致。

**建议：**

- 动态 import KIT 的 `isSkinEnabled`（`web/core/skin_setting.js`）；关闭时：
  - 不要挂 `odinsam_kit.css`；
  - 降级为原生 checkbox / 自有样式，或仅保留 `ogc-row-style`。
- 打开皮肤时再加载 kit CSS + `createOskToggleEl` / `createOskWidgetRow`。

### 3. 与 KIT 的协作边界

- 继续复用 KIT 的 toggle / row API 可以。
- **不要**假设 KIT 会给「非 `skinKitNodeWidgets` 路径」自动做 free-height 顶对齐；你们自建 DOM 行要自己钉高、自己处理 resize。

## 验收

1. 新建分组控制 + 多个分组 → 高度贴内容，行距均匀且无大空档。
2. 用力向下拉高节点 → 行距**不变**（空白只在底或不允许拉高）。
3. 设置里关闭「启用皮肤 UI」并刷新 → 分组控制不再强行套 KIT 皮肤 CSS（或明确产品规定：本节点永远自绘，与全局皮肤无关——若选此路请在 README 写清）。

## 参考路径

- `D:\Dev\repository\Comfyui_CustomNodes\GroupControl\web\group_control.js`（`fitHeight` / `loadKitOnce` / `createRow`）
- KIT 皮肤开关：`OdinSamKit/web/core/skin_setting.js`（`isSkinEnabled`，默认 `false`）
