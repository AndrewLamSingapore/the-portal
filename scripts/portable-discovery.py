"""Portable local conceptual artifact, matching lib/local-artifact.js.

Python 3.10+ standard library only. Explicit language choice; no retrieval,
model, persistence, or execution. The output is an untested conceptual draft.
"""
import argparse
import json
import re
import sys

# ECMAScript whitespace and UTF-16 length/slicing are part of the browser contract.
SPACE = r"[\u0009-\u000d\u0020\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]"
WORD = re.compile(r"[a-z0-9][a-z0-9_-]{2,}", re.ASCII)


def utf16_length(text):
    return len(text.encode("utf-16-le", errors="surrogatepass")) // 2


def utf16_slice(text, count):
    return text.encode("utf-16-le", errors="surrogatepass")[:count * 2].decode("utf-16-le", errors="surrogatepass")


def normalize(text):
    if not isinstance(text, str):
        raise ValueError("Entry must be text.")
    text = re.sub(SPACE + "+", " ", text).strip(" ")
    if not 2 <= utf16_length(text) <= 400:
        raise ValueError("Enter a question, observation or idea of 2–400 UTF-16 units.")
    return text


def unique(items):
    return list(dict.fromkeys(items))


def english(query):
    tokens = unique(t for t in WORD.findall(query.lower()) if len(t) > 3)[:3]
    slug = utf16_slice(query, 72).rstrip(" ") + "…" if utf16_length(query) > 72 else query
    subject = '"' + slug + '"'
    a = tokens[0] if tokens else "an unexamined mechanism"
    b = tokens[1] if len(tokens) > 1 else "a competing explanation"
    c = tokens[2] if len(tokens) > 2 else "its apparent opposite"
    rows = [
        (f"{subject} may be shaped by {a} more than its most obvious cause.",
         f"If {a} matters, supporting evidence should strengthen once alternative causes are held constant.",
         f"Changing {a} while holding everything else steady does not change the outcome.",
         f"Design a small intervention or observation that separates {a} is relevant to {subject} from its strongest alternative."),
        (f"{subject} and {b} may share a common cause that neither fully explains.",
         "The shared cause should also predict a third, as-yet-unexamined outcome.",
         f"{b} changes without any change in {subject}, and vice versa.",
         "Design a small intervention or observation that separates a shared upstream cause exists from its strongest alternative."),
        (f"{c} might still produce {subject} under conditions the obvious story excludes.",
         "A counterfactual where the obvious cause is absent should still show the signature.",
         f"Removing the obvious cause removes the outcome for {subject}.",
         "Design a small intervention or observation that separates the excluded condition can be varied in principle from its strongest alternative."),
    ]
    return tokens, rows


def chinese(query):
    tokens = unique(x[:24] for x in re.split(r"(?:" + SPACE + r"|[，。！？、；：,.!?;:])+", query)
                    if utf16_length(x) >= 2)[:3]
    subject = "「" + query[:72] + ("…" if len(query) > 72 else "") + "」"
    rows = [
        (subject + "：是否存在尚未检查的影响因素？",
         "控制其他因素后，改变该因素会使预先定义的指标发生可重复变化。",
         "在足够精确的重复比较中，改变该因素并未产生预先定义的变化。",
         "先定义指标与对照条件，再比较单一因素变化前后的结果。"),
        (subject + "：是否有共同原因能解释相关现象？",
         "共同原因还应预测一个未用于构建假设的观察结果。",
         "独立观察与共同原因所预测的方向或关系不一致。",
         "列出竞争解释，设计独立观察以区分共同原因与偶然相关。"),
        (subject + "：在排除显而易见的解释后，其他条件是否仍能产生该现象？",
         "排除原解释后，替代条件仍能产生预先定义的现象。",
         "排除原解释后，现象不再出现。",
         "明确反事实比较及其限制，先记录预期结果，再收集独立数据。"),
    ]
    return tokens, rows


def artifact(text, language="en"):
    query = normalize(text)
    if language not in ("en", "zh-CN"):
        raise ValueError("Unsupported language.")
    concepts, rows = chinese(query) if language == "zh-CN" else english(query)
    return {
        "format": "portal.local-conceptual-artifact.v1",
        "evidence_level": "CONCEPTUAL-INFERENCE",
        "generation_mode": "DETERMINISTIC_LOCAL",
        "title": query,
        "provenance": "Visitor entry and deterministic discovery scaffolds; no historical provenance asserted.",
        "concepts": concepts,
        "sources": [],
        "archive_matches": 0,
        "model_calls": 0,
        "lifecycle": [{"phase": "PROPOSED", "description": "An untested concept prepared locally by the visitor."}],
        "hypotheses": [
            {"statement": statement, "prediction": prediction, "falsifier": falsifier,
             "experiment": experiment, "performed": False}
            for statement, prediction, falsifier, experiment in rows
        ],
        "persistence": "visitor-export-only",
        "limitation": "Not a historical object, scientific finding or shared archive record. No evidence retrieved.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--language", choices=("en", "zh-CN"), default="en")
    parser.add_argument("--entry", help="Entry text; omit to read one bounded UTF-8 input from stdin.")
    args = parser.parse_args()
    try:
        if args.entry is None:
            raw = sys.stdin.buffer.read(16385)
            if len(raw) > 16384:
                raise ValueError("Input exceeds the byte limit.")
            entry = raw.decode("utf-8")
        else:
            entry = args.entry
        print(json.dumps(artifact(entry, args.language), ensure_ascii=True, indent=2))
    except (ValueError, UnicodeError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
