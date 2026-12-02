"""OdinSamKit 硬依赖：必须安装且版本 ≥ 最低要求。

开发仓目录名是 OdinSamKit；ComfyUI 安装目录常见名是 ComfyUI-OdinSam-Kit。
两种都认，只要同级目录里有 kit/version.py。
"""

from __future__ import annotations

import os
import re

_MIN_KIT = (0, 2, 45)
_MIN_KIT_STR = "0.2.45"
_PREFERRED_DIRS = ("OdinSamKit", "ComfyUI-OdinSam-Kit")
_VERSION_RE = re.compile(r"""__version__\s*=\s*['"]([^'"]+)['"]""")


def _parse_version(text: str) -> tuple[int, ...]:
    parts: list[int] = []
    for chunk in str(text).strip().split("."):
        digits = ""
        for ch in chunk:
            if ch.isdigit():
                digits += ch
            else:
                break
        parts.append(int(digits) if digits else 0)
    while len(parts) < 3:
        parts.append(0)
    return tuple(parts[:3])


def _read_version_py(path: str) -> str | None:
    try:
        with open(path, encoding="utf-8") as handle:
            text = handle.read()
    except OSError:
        return None
    matched = _VERSION_RE.search(text)
    return matched.group(1) if matched else None


def _version_from_import() -> str | None:
    try:
        from OdinSamKit.kit.version import __version__ as kit_version
    except Exception:
        return None
    return str(kit_version)


def _version_from_siblings() -> str | None:
    parent = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    try:
        names = os.listdir(parent)
    except OSError:
        return None
    ordered = [name for name in _PREFERRED_DIRS if name in names]
    ordered.extend(name for name in names if name not in _PREFERRED_DIRS)
    for name in ordered:
        version = _read_version_py(os.path.join(parent, name, "kit", "version.py"))
        if version:
            return version
    return None


def require_odinsam_kit(min_version: str = _MIN_KIT_STR) -> str:
    """校验同级 OdinSamKit；失败则抛错（阻止节点加载）。"""
    min_tuple = _parse_version(min_version)
    kit_version = _version_from_import() or _version_from_siblings()
    if not kit_version:
        raise ImportError(
            f"[GroupControl] 必须安装 OdinSamKit（≥{min_version}）。"
            "请将 OdinSamKit 放到 ComfyUI/custom_nodes 后重启。"
        )
    if _parse_version(kit_version) < min_tuple:
        raise ImportError(
            f"[GroupControl] OdinSamKit 版本过低：当前 {kit_version}，"
            f"需要 ≥{min_version}。请升级 OdinSamKit 后重启。"
        )
    return kit_version
