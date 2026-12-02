/**
 * 分组控制（不执行）：
 * - 当前图每多/少一个分组，就加/删一行
 * - 左侧开关（开绿启用 / 关红 Bypass），右侧分组标题
 * - 行宿主顶对齐并钉死高度，拉高节点不会把行距撑开
 * - 点开关后按开关自己的结果改写组内全部节点：开 = mode 0，关 = mode 4（Ctrl+B）
 * - 新行默认开，在用户点击之前不改节点
 */
import { app } from "../../scripts/app.js";

const NODE_TYPE = "OdinSamGroupControl";
const PROP_KEY = "ogc_toggles";
const MODE_ON = 0;
const MODE_OFF = 4;
const POLL_MS = 120;
const KIT_DIRS = ["ComfyUI-OdinSam-Kit", "OdinSamKit"];

let runtimeSeq = 1;
/** @type {null | {
 *   createOskWidgetRow: Function,
 *   setOskWidgetRowLabel: Function,
 *   removeNodeWidget: Function,
 *   pinDomWidgetHeight: Function,
 *   ROW_H: number,
 * }} */
let kit = null;
let kitPromise = null;

const NODE_CHROME = 64;

const OGC_CSS = `
.lg-node-widgets.ogc-slots {
    align-content: start !important;
    align-items: start !important;
    justify-content: start !important;
    row-gap: 0 !important;
    column-gap: 0 !important;
    flex: 0 0 auto !important;
    height: auto !important;
    grid-auto-rows: min-content !important;
}
.lg-node-widget.ogc-slot,
.dom-widget.ogc-slot {
    align-self: start !important;
    height: 40px !important;
    min-height: 40px !important;
    max-height: 40px !important;
    flex: 0 0 auto !important;
    margin-top: 0 !important;
    margin-bottom: 0 !important;
}
.ogc-row,
.ogc-row.osk-widget-row,
.ogc-row.osk-widget-row:hover,
.ogc-row.osk-widget-row:focus,
.ogc-row.osk-widget-row:focus-within,
.ogc-row.osk-widget-row:focus-within:not(:hover) {
    display: flex !important;
    flex-direction: row !important;
    flex-wrap: nowrap !important;
    align-items: center !important;
    justify-content: flex-start !important;
    gap: 10px !important;
    box-sizing: border-box !important;
    width: 100% !important;
    height: 40px !important;
    min-height: 40px !important;
    max-height: 40px !important;
    margin: 0 !important;
    padding: 0 12px !important;
    background: transparent !important;
    border: none !important;
    box-shadow: none !important;
    outline: none !important;
}
.ogc-row.osk-widget-row > .osk-widget-row__control {
    order: 0;
    flex: 0 0 auto !important;
    width: auto !important;
    min-width: 0 !important;
    max-width: none !important;
    justify-content: flex-start !important;
}
.ogc-row.osk-widget-row > .osk-widget-row__label {
    order: 1;
    flex: 1 1 auto !important;
    max-width: none !important;
    text-align: right !important;
    pointer-events: auto !important;
    cursor: pointer !important;
}
.ogc-row.osk-widget-row > .osk-widget-row__control > button.ogc-switch,
.ogc-row.osk-widget-row:hover .ogc-switch,
.ogc-row.osk-widget-row:focus-within .ogc-switch {
    appearance: none !important;
    position: relative !important;
    display: block !important;
    flex: 0 0 auto !important;
    width: 52px !important;
    min-width: 52px !important;
    max-width: 52px !important;
    height: 20px !important;
    min-height: 20px !important;
    max-height: 20px !important;
    margin: 0 !important;
    padding: 2px !important;
    border: none !important;
    border-radius: 999px !important;
    background: #d64545 !important;
    box-shadow: none !important;
    outline: none !important;
    cursor: pointer !important;
}
.ogc-row.osk-widget-row > .osk-widget-row__control > button.ogc-switch.is-on,
.ogc-row.osk-widget-row:hover > .osk-widget-row__control > button.ogc-switch.is-on,
.ogc-row.osk-widget-row:focus-within > .osk-widget-row__control > button.ogc-switch.is-on {
    background: #2ea85a !important;
    border: none !important;
}
.ogc-row .ogc-switch__knob {
    display: block !important;
    width: 16px !important;
    height: 16px !important;
    border-radius: 50% !important;
    background: #f0f0f0 !important;
    transform: translateX(0) !important;
    pointer-events: none !important;
}
.ogc-row .ogc-switch.is-on .ogc-switch__knob {
    transform: translateX(32px) !important;
}
`;

function ensureOgcStyle() {
    let style = document.getElementById("ogc-row-style");
    if (!style) {
        style = document.createElement("style");
        style.id = "ogc-row-style";
        style.textContent = OGC_CSS;
    }
    document.head.append(style);
}

async function loadKit() {
    if (kit) return kit;
    if (!kitPromise) kitPromise = loadKitOnce();
    return kitPromise;
}

async function loadKitOnce() {
    let lastError = null;
    for (const dir of KIT_DIRS) {
        const base = new URL(`../${dir}/`, import.meta.url);
        try {
            const [rowMod, utilsMod, hostMod, metricsMod] = await Promise.all([
                import(new URL("ui/widget_row.js", base).href),
                import(new URL("core/widget_utils.js", base).href),
                import(new URL("ui/dom_host.js", base).href),
                import(new URL("layout/metrics.js", base).href),
            ]);
            ensureOgcStyle();
            kit = {
                createOskWidgetRow: rowMod.createOskWidgetRow,
                setOskWidgetRowLabel: rowMod.setOskWidgetRowLabel,
                removeNodeWidget: utilsMod.removeNodeWidget,
                pinDomWidgetHeight: hostMod.pinDomWidgetHeight,
                ROW_H: metricsMod.ROW_H || 40,
            };
            return kit;
        } catch (err) {
            lastError = err;
        }
    }
    console.error("[GroupControl] 无法加载 OdinSamKit 行控件", lastError);
    return null;
}

function currentGraph(node) {
    return node.graph || app.graph || null;
}

function bag(node) {
    if (!node.properties || typeof node.properties !== "object") {
        node.properties = {};
    }
    const cur = node.properties[PROP_KEY];
    if (!cur || typeof cur !== "object" || Array.isArray(cur)) {
        node.properties[PROP_KEY] = {};
    }
    return node.properties[PROP_KEY];
}

function groupKey(group) {
    if (group.id != null && String(group.id) !== "") return `id:${group.id}`;
    if (!group.__ogcKey) group.__ogcKey = `tmp:${runtimeSeq++}`;
    return group.__ogcKey;
}

function displayTitle(group) {
    const text = String(group?.title ?? "").trim();
    return text || "未命名";
}

function widgetName(key) {
    return `ogc_${String(key).replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}

function groupRect(group) {
    const b = group?._bounding || group?.bounding;
    if (!b) return null;
    if (Array.isArray(b) && b.length >= 4) {
        return [Number(b[0]) || 0, Number(b[1]) || 0, Number(b[2]) || 0, Number(b[3]) || 0];
    }
    if (typeof b === "object") {
        return [
            Number(b[0] ?? b.x) || 0,
            Number(b[1] ?? b.y) || 0,
            Number(b[2] ?? b.width) || 0,
            Number(b[3] ?? b.height) || 0,
        ];
    }
    return null;
}

function nodeRect(target) {
    if (typeof target.getBounding === "function") {
        const out = [0, 0, 0, 0];
        try {
            target.getBounding(out);
            if (out[2] || out[3]) return out;
        } catch {
            /* 退回 pos/size */
        }
    }
    return [
        Number(target.pos?.[0]) || 0,
        Number(target.pos?.[1]) || 0,
        Number(target.size?.[0]) || 0,
        Number(target.size?.[1]) || 0,
    ];
}

function overlaps(a, b) {
    if (!a || !b) return false;
    return !(a[0] > b[0] + b[2] || a[0] + a[2] < b[0] || a[1] > b[1] + b[3] || a[1] + a[3] < b[1]);
}

function asNodeList(value) {
    if (!value) return null;
    if (Array.isArray(value)) return value;
    if (value instanceof Set) return [...value];
    return null;
}

function firstNonEmpty(group) {
    for (const value of [group._children, group.nodes, group._nodes]) {
        const list = asNodeList(value);
        if (list && list.length) return list;
    }
    return null;
}

function collectGroupNodes(group, graph) {
    if (typeof group.recomputeInsideNodes === "function") {
        try {
            group.recomputeInsideNodes();
        } catch {
            /* 忽略单次重算失败 */
        }
    }
    let list = firstNonEmpty(group);
    if (!list) {
        const rect = groupRect(group);
        const nodes = graph?._nodes || [];
        list = rect ? nodes.filter((n) => overlaps(rect, nodeRect(n))) : [];
    }
    return list.filter((n) => n && typeof n === "object" && "mode" in n);
}

function applyGroup(node, group, on) {
    const graph = group?.graph || currentGraph(node);
    const members = collectGroupNodes(group, graph).filter((member) => member !== node);
    const mode = on ? MODE_ON : MODE_OFF;
    for (const member of members) {
        member.mode = mode;
    }
    graph?.setDirtyCanvas?.(true, true);
    app.canvas?.setDirty?.(true, true);
}

function checkedFor(node, key) {
    const stored = bag(node)[key];
    return stored !== false;
}

function remember(node, key, on) {
    bag(node)[key] = Boolean(on);
}

function contentHeight(count) {
    const row = kit?.ROW_H || 40;
    return NODE_CHROME + Math.max(0, count) * row;
}

function pinRowSlots(node) {
    const rowH = kit?.ROW_H || 40;
    let grid = null;
    let rows = 0;
    for (const widget of node.widgets || []) {
        if (!String(widget?.name || "").startsWith("ogc_")) continue;
        const el = widget.element;
        if (!(el instanceof HTMLElement)) continue;
        rows += 1;
        el.style.setProperty("--comfy-widget-height", `${rowH}px`);
        el.style.setProperty("--comfy-widget-min-height", `${rowH}px`);
        el.style.setProperty("--comfy-widget-max-height", `${rowH}px`);
        const dom = el.closest(".dom-widget");
        if (dom instanceof HTMLElement) {
            dom.style.setProperty("height", `${rowH}px`, "important");
            dom.style.setProperty("min-height", `${rowH}px`, "important");
            dom.style.setProperty("max-height", `${rowH}px`, "important");
        }
        const slot = el.closest(".lg-node-widget");
        if (slot instanceof HTMLElement) {
            slot.classList.add("ogc-slot");
            slot.style.setProperty("align-self", "start", "important");
            slot.style.setProperty("height", `${rowH}px`, "important");
            slot.style.setProperty("min-height", `${rowH}px`, "important");
            slot.style.setProperty("max-height", `${rowH}px`, "important");
            slot.style.setProperty("flex", "0 0 auto", "important");
        }
        grid = el.closest(".lg-node-widgets") || grid;
    }
    if (!(grid instanceof HTMLElement) || rows < 1) return;
    grid.classList.add("ogc-slots");
    grid.style.setProperty("align-content", "start", "important");
    grid.style.setProperty("align-items", "start", "important");
    grid.style.setProperty("row-gap", "0", "important");
    grid.style.setProperty("flex", "0 0 auto", "important");
    grid.style.setProperty("height", "auto", "important");
    grid.style.setProperty("grid-template-rows", `repeat(${rows}, min-content)`, "important");
}

function fitHeight(node) {
    if (node.__ogcFitting) return;
    const count = node.__ogcByKey?.size || 0;
    const width = Math.max(260, Number(node.size?.[0]) || 260);
    const height = contentHeight(count);
    const curH = Number(node.size?.[1]) || 0;
    const curW = Number(node.size?.[0]) || 0;
    pinRowSlots(node);
    if (Math.abs(curH - height) <= 2 && Math.abs(curW - width) <= 1) return;
    node.__ogcFitting = true;
    try {
        node.setSize?.([width, height]);
    } finally {
        node.__ogcFitting = false;
    }
}

function focusGroup(group) {
    const rect = groupRect(group);
    const canvas = app.canvas;
    if (!rect || !canvas) return;
    const cx = rect[0] + rect[2] / 2;
    const cy = rect[1] + rect[3] / 2;
    const ds = canvas.ds;
    if (ds?.offset) {
        const scale = Number(ds.scale) || 1;
        const view = canvas.canvas;
        const width = view?.clientWidth || view?.width || 800;
        const height = view?.clientHeight || view?.height || 600;
        ds.offset[0] = width / 2 / scale - cx;
        ds.offset[1] = height / 2 / scale - cy;
    }
    if (typeof canvas.setDirty === "function") canvas.setDirty(true, true);
    else canvas.setDirtyCanvas?.(true, true);
    app.graph?.setDirtyCanvas?.(true, true);
}

function bindFocus(node, row, key) {
    const label = row?.__oskLabelEl;
    if (!label || label.__ogcFocusBound) return;
    label.__ogcFocusBound = true;
    label.addEventListener(
        "pointerdown",
        (ev) => {
            ev.stopPropagation();
        },
        true
    );
    label.addEventListener("dblclick", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const group = node.__ogcByKey?.get(key)?.group;
        if (group) focusGroup(group);
    });
}
function placeSwitchFirst(row) {
    row.classList.add("ogc-row", "tl-no-translate");
    const control = row.__oskControlWrap;
    const label = row.__oskLabelEl;
    if (label) label.classList.add("tl-no-translate");
    if (control && label) row.insertBefore(control, label);
    row.style.setProperty("display", "flex", "important");
    row.style.setProperty("flex-direction", "row", "important");
    row.style.setProperty("flex-wrap", "nowrap", "important");
    row.style.setProperty("align-items", "center", "important");
    row.style.setProperty("justify-content", "flex-start", "important");
    row.style.setProperty("gap", "10px", "important");
    row.style.setProperty("width", "100%", "important");
    row.style.setProperty("height", "40px", "important");
    row.style.setProperty("min-height", "40px", "important");
    row.style.setProperty("max-height", "40px", "important");
    row.style.setProperty("box-sizing", "border-box", "important");
    row.style.setProperty("margin", "0", "important");
    row.style.setProperty("padding", "0 12px", "important");
    if (control?.style) {
        control.style.setProperty("display", "flex", "important");
        control.style.setProperty("flex", "0 0 auto", "important");
        control.style.setProperty("justify-content", "flex-start", "important");
        control.style.setProperty("width", "auto", "important");
        control.style.setProperty("min-width", "0", "important");
        control.style.setProperty("height", "40px", "important");
        control.style.setProperty("align-items", "center", "important");
    }
    if (label?.style) {
        label.style.setProperty("flex", "1 1 auto", "important");
        label.style.setProperty("min-width", "0", "important");
        label.style.setProperty("max-width", "none", "important");
        label.style.setProperty("text-align", "right", "important");
        label.style.setProperty("pointer-events", "auto", "important");
        label.style.setProperty("cursor", "pointer", "important");
    }
}

function createSwitchEl(checked, onChange) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ogc-switch";
    btn.setAttribute("role", "switch");
    btn.title = "开 = 启用，关 = Bypass";
    const knob = document.createElement("span");
    knob.className = "ogc-switch__knob";
    btn.appendChild(knob);

    const paint = (on) => {
        const checkedOn = Boolean(on);
        btn.classList.toggle("is-on", checkedOn);
        btn.setAttribute("aria-checked", checkedOn ? "true" : "false");
    };
    paint(checked);
    btn.addEventListener("pointerdown", (ev) => {
        if (ev.button != null && ev.button !== 0) return;
        btn.__ogcPressed = true;
        ev.preventDefault();
        ev.stopPropagation();
    });
    const finish = (ev) => {
        if (!btn.__ogcPressed) return;
        btn.__ogcPressed = false;
        ev.preventDefault();
        ev.stopPropagation();
        const next = btn.getAttribute("aria-checked") !== "true";
        paint(next);
        onChange?.(next);
    };
    btn.addEventListener("pointerup", finish);
    btn.addEventListener("pointercancel", () => {
        btn.__ogcPressed = false;
    });
    btn.__oskSetChecked = paint;
    return btn;
}

function createRow(node, key) {
    const toggle = createSwitchEl(checkedFor(node, key), (next) => {
        remember(node, key, next);
        const group = node.__ogcByKey?.get(key)?.group;
        if (group) applyGroup(node, group, next);
    });

    const row = kit.createOskWidgetRow({
        label: "未命名",
        control: toggle,
    });
    placeSwitchFirst(row);
    bindFocus(node, row, key);
    const widget =
        typeof node.addDOMWidget === "function"
            ? node.addDOMWidget(widgetName(key), "ogc_row", row, { serialize: false })
            : null;
    if (!widget) {
        console.warn("[GroupControl] 当前前端没有 addDOMWidget，无法绘制分组行");
        return null;
    }
    widget.name = widgetName(key);
    widget.serialize = false;
    widget.element = widget.element || row;
    kit.pinDomWidgetHeight(node, widget, kit.ROW_H);
    pinRowSlots(node);
    setTimeout(() => pinRowSlots(node), 0);
    return { widget, row, toggle, group: null, title: "" };
}

function sync(node) {
    if (!node.__ogcByKey) node.__ogcByKey = new Map();
    const graph = currentGraph(node);
    const groups = Array.isArray(graph?._groups) ? graph._groups.filter(Boolean) : [];
    const desired = groups.map((group) => ({
        key: groupKey(group),
        title: displayTitle(group),
        group,
    }));
    const live = new Set(desired.map((item) => item.key));
    let structureChanged = false;

    for (const [key, hit] of [...node.__ogcByKey.entries()]) {
        if (live.has(key)) continue;
        kit.removeNodeWidget(node, hit.widget);
        node.__ogcByKey.delete(key);
        structureChanged = true;
    }

    for (const item of desired) {
        let hit = node.__ogcByKey.get(item.key);
        if (!hit) {
            hit = createRow(node, item.key);
            if (!hit) continue;
            node.__ogcByKey.set(item.key, hit);
            structureChanged = true;
        }
        hit.group = item.group;
        const wantOn = checkedFor(node, item.key);
        const shownOn = hit.toggle?.getAttribute("aria-checked") === "true";
        if (wantOn !== shownOn) hit.toggle?.__oskSetChecked?.(wantOn);
        if (hit.title !== item.title) {
            hit.title = item.title;
            kit.setOskWidgetRowLabel(hit.row, item.title);
            if (hit.row?.__oskLabelEl) hit.row.__oskLabelEl.title = item.title;
        }
    }

    const widgets = node.widgets;
    if (Array.isArray(widgets)) {
        const ordered = [];
        const seen = new Set();
        for (const item of desired) {
            const hit = node.__ogcByKey.get(item.key);
            if (!hit || seen.has(hit.widget)) continue;
            ordered.push(hit.widget);
            seen.add(hit.widget);
        }
        const rest = widgets.filter((widget) => !seen.has(widget));
        const next = rest.concat(ordered);
        const same =
            next.length === widgets.length && next.every((widget, index) => widget === widgets[index]);
        if (!same) {
            node.widgets = next;
            structureChanged = true;
        }
    }

    const pressed = node.widgets?.some((widget) => widget?.element?.querySelector?.(".ogc-switch")?.__ogcPressed);
    if (!pressed) pinRowSlots(node);
    if (structureChanged) fitHeight(node);
}

function setup(node) {
    if (!kit) return;
    node.isVirtualNode = true;
    node.serialize_widgets = false;
    bag(node);
    if (node.__ogcTimer) return;
    sync(node);
    node.__ogcTimer = setInterval(() => {
        try {
            sync(node);
        } catch (err) {
            console.warn("[GroupControl] 同步分组失败", err);
        }
    }, POLL_MS);
}

function teardown(node) {
    if (node.__ogcTimer) {
        clearInterval(node.__ogcTimer);
        node.__ogcTimer = 0;
    }
}

app.registerExtension({
    name: "OdinSam.GroupControl",

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData?.name !== NODE_TYPE) return;
        if (!(await loadKit())) return;

        const onCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const result = onCreated?.apply(this, arguments);
            setup(this);
            return result;
        };

        const onConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function (info) {
            const result = onConfigure?.apply(this, arguments);
            setup(this);
            sync(this);
            return result;
        };

        const onRemoved = nodeType.prototype.onRemoved;
        nodeType.prototype.onRemoved = function () {
            teardown(this);
            return onRemoved?.apply(this, arguments);
        };
    },
});
