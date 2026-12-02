"""分组控制：界面节点，按分组开关整组启用或 Bypass。"""

from __future__ import annotations


class GroupControl:
    """无输入、无输出。分组列表与开关都在前端维护。"""

    CATEGORY = "OdinSam/GroupControl"
    RETURN_TYPES = ()
    OUTPUT_NODE = False
    FUNCTION = "run"
    DESCRIPTION = (
        "监听当前图上的分组。每行右侧为 OdinSamKit 整行 toggle："
        "开 = 组内节点正常（mode 0），关 = 组内节点 Bypass（mode 4，等同 Ctrl+B）。"
        "点一下按开关结果改写组内全部节点，不读取它们原来的模式。"
    )

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {}}

    def run(self):
        return ()


NODE_CLASS_MAPPINGS = {
    "OdinSamGroupControl": GroupControl,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "OdinSamGroupControl": "分组控制 (OdinSam)",
}
