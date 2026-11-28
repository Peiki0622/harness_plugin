"""用腾讯 wave-mcp 读取 probe.clk，把电平变化画成阶梯线。"""
import sys
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

from wave_mcp.convert import convert_fsdb
from wave_mcp.sources.fst_source import FstSource
from wave_mcp.timeutil import format_fst_time


def clock_svg(path):
    with TemporaryDirectory() as tmp:
        fst = str(Path(tmp) / "wave.fst")
        convert_fsdb(path, fst)
        with closing(FstSource(fst)) as wave:
            edges = wave.all_values("probe.clk", max_values=sys.maxsize)
            start, end, scale = wave.start_time, wave.end_time, wave.timescale_exp
    if not edges:
        raise ValueError("文件里没有 probe.clk 的波形")

    def x(t):
        return 35 + 408 * (t - start) / max(1, end - start)

    line = []
    for edge in edges:
        pos = x(edge["time_units"])
        level = {"0": 76, "1": 34}.get(edge["value"], 55)
        line.append(f"H{pos:g} V{level}" if line else f"M{pos:g},{level}")
    line.append(f"H{x(end):g}")
    axis = "".join(f'<text x="{x(t):g}" y="102" text-anchor="middle">{format_fst_time(t, scale)}</text>'
                   for t in sorted({start, (start + end) // 2, end}))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 114" role="img" aria-label="probe.clk">
<rect width="480" height="114" rx="6" fill="white"/>
<g fill="#25364a" font-family="monospace" font-size="13">
<text x="12" y="18" font-weight="bold">probe.clk</text>
<text x="13" y="38">1</text><text x="13" y="80">0</text>{axis}</g>
<path d="M35 34H443 M35 76H443" stroke="#ced8df" fill="none"/>
<path d="{' '.join(line)}" stroke="#007366" stroke-width="3" fill="none"/>
<circle cx="{x(end):g}" cy="{level}" r="3" fill="#007366"/></svg>'''


if __name__ == "__main__":
    print(clock_svg(sys.argv[1]))
