# HANDOFF · GroupControl · 2026-12-02 · 皮肤公开 API

## KIT 已公开（≥ 0.2.62）

```js
window.OdinSamKit.isSkinEnabled()           // boolean，默认 false
window.OdinSamKit.skin.settingId            // "OdinSamKit.UI.EnableSkin"
window.OdinSamKit.skin.defaultEnabled       // false
window.OdinSamKit.skin.isEnabled()          // 同上
window.OdinSamKit.skin.onChange((on) => {}) // 订阅；关皮肤前会回调，随后整页刷新
```

也可：`document.documentElement.classList.contains("osk-skin-on")`。

模块路径（若不用全局）：`ComfyUI-OdinSam-Kit/web/core/skin_setting.js` → `isSkinEnabled` / `onSkinEnabledChange`。

## 业务要改

`web/group_control.js` 的 `loadKitOnce()` 当前无条件 `ensureStylesheet(odinsam_kit.css)` 并建 `osk-widget-row`。

请改为：

1. 先 `const skinOn = window.OdinSamKit?.isSkinEnabled?.() ?? false`。
2. **skinOn === false**：不要挂 `odinsam_kit.css`；用原生控件或仅 `ogc-row-style` 自绘。
3. **skinOn === true**：再加载 kit CSS + `createOskToggleEl` / `createOskWidgetRow`。
4. `skin.onChange`：若从关→开可重建行；开→关会刷新页面，一般无需处理。

## 验收

- 设置关闭「启用皮肤 UI」并硬刷新 → 分组控制不再强挂 KIT 皮肤 CSS。
- 打开皮肤 → 仍为左侧 toggle + 右侧组名。
