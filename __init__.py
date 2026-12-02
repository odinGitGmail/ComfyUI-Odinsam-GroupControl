"""GroupControl — 按分组开关整组启用或 Bypass。

硬依赖 OdinSamKit ≥ 0.2.45（整行 toggle）。未安装或版本过低时拒绝加载。
"""

from .kit_bridge import require_odinsam_kit

require_odinsam_kit("0.2.45")

from .nodes import NODE_CLASS_MAPPINGS, NODE_DISPLAY_NAME_MAPPINGS

WEB_DIRECTORY = "./web"

__all__ = [
    "NODE_CLASS_MAPPINGS",
    "NODE_DISPLAY_NAME_MAPPINGS",
    "WEB_DIRECTORY",
]
