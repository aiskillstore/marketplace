"""Desktop preview for Superstorm Subtitle."""
from pathlib import Path
import tkinter as tk
from tkinter import filedialog, messagebox
from tkinter.scrolledtext import ScrolledText
from superstorm_subtitle import convert, render, save

BG = "#f5f5f0"
INK = "#172a2b"
ACCENT = "#106459"
MUTED = "#53696b"
FONT = "Microsoft YaHei UI"


class Studio:
    def __init__(self, root):
        self.root = root
        root.title("Superstorm Subtitle  ·  0.1.0")
        root.configure(bg=BG)
        root.minsize(700, 500)
        page = tk.Frame(root, bg=BG, padx=24, pady=18)
        page.pack(fill="both", expand=True)

        def row():
            block = tk.Frame(page, bg=BG)
            block.pack(fill="x", pady=4)
            return block

        def label(parent, text, size=10, color=INK, bold=False, **kwargs):
            widget = tk.Label(parent, text=text, bg=BG, fg=color,
                              font=(FONT, size, "bold" if bold else "normal"), **kwargs)
            widget.pack(side="left")
            return widget

        def button(parent, text, command, main=False):
            widget = tk.Button(parent, text=text, command=command, bd=0,
                               font=(FONT, 10, "bold"), cursor="hand2",
                               bg=ACCENT if main else "#dce7e1", fg="white" if main else ACCENT,
                               activebackground="#b9d4cb", padx=14, pady=6)
            widget.pack(side="right", padx=(8, 0))
            return widget

        title = row()
        label(title, "Superstorm Subtitle", 18, INK, True)
        button(title, "载入示例", self.demo)
        label(row(), "选择一份字幕，或添加第二份。起点相同的字幕会合并，重叠部分会截短。", color=MUTED)
        self.sources = []
        for index, caption in enumerate(("主字幕", "第二语言")):
            bar = row()
            label(bar, caption, width=8, anchor="w")
            button(bar, "选择文件", lambda i=index: self.choose(i))
            button(bar, "清除", lambda i=index: self.update_file(i, None))
            name = tk.StringVar(value="请选择 SRT / LRC" if not index else "可选")
            label(bar, "", color=MUTED, textvariable=name)
            self.sources.append((None, name))

        timing = row()
        self.shift = tk.StringVar(value="0")
        self.limit = tk.StringVar()
        for title, var in [("偏移 (ms)  ", self.shift), ("     片长 (ms)  ", self.limit)]:
            label(timing, title)
            tk.Entry(timing, width=10, textvariable=var, font=("Consolas", 11),
                     relief="flat", fg=INK, bg="white").pack(side="left", ipady=5)
            var.trace_add("write", self.invalidate)
        button(timing, "更新预览", self.preview)
        label(row(), "正值延后，负值提前。片长留空时保留完整时间轴。", 9, MUTED)
        self.body = ScrolledText(page, font=(FONT, 11), bg=INK, fg="#f7faf5", padx=16,
                                 pady=12, spacing1=2, height=11, width=76,
                                 bd=0, wrap="word", state="disabled")
        self.body.pack(fill="both", expand=True, pady=10)
        footer = row()
        self.status = tk.StringVar()
        label(footer, "", textvariable=self.status, color=ACCENT)
        self.export = button(footer, "另存为 SRT", self.download, True)
        self.invalidate()

    def show(self, content):
        self.body.configure(state="normal")
        self.body.delete("1.0", "end")
        self.body.insert("1.0", content)
        self.body.configure(state="disabled")

    def invalidate(self, *_):
        self.result = None
        self.export.configure(state="disabled")
        self.show("预览会显示完整的 SRT 时间轴。")
        self.status.set("本地处理  ·  原文件保持不变")

    def update_file(self, index, path):
        name = self.sources[index][1]
        self.sources[index] = path, name
        name.set(path.name if path else ("可选" if index else "请选择 SRT / LRC"))
        self.invalidate()

    def choose(self, index):
        source = filedialog.askopenfilename(filetypes=[("SRT / LRC", "*.srt *.lrc")])
        if source:
            self.update_file(index, Path(source))

    def demo(self):
        samples = Path(__file__).resolve().parent / "examples"
        self.update_file(0, samples / "harbor.zh.lrc")
        self.update_file(1, samples / "harbor.en.srt")
        self.shift.set("0")
        self.limit.set("")
        self.preview()

    def preview(self):
        self.invalidate()
        files = [p for p, _ in self.sources if p]
        if not files:
            self.show("请先选择文件或载入示例。")
            return
        try:
            duration = self.limit.get().strip()
            res = convert(files, shift_ms=int(self.shift.get().strip() or 0),
                          duration_ms=int(duration) if duration else None)
        except (ValueError, OSError) as exc:
            self.show(f"请检查文件及毫秒数。\n\n{exc}")
            return
        self.result = res
        self.status.set(f"{len(res.cues)} 段    去重 {res.duplicates} 行    "
                        f"截短重叠 {res.overlaps} 处    提醒 {len(res.warnings)} 条")
        prefix = "\n".join(res.warnings) + "\n\n" if res.warnings else ""
        self.show(prefix + render(res.cues))
        self.export.configure(state="normal")

    def download(self):
        if self.result is None:
            return
        if self.result.warnings and not messagebox.askyesno(
                "请检查时间轴", "检测到异常输入，部分内容可能被跳过。继续保存吗？"):
            return
        path = filedialog.asksaveasfilename(defaultextension=".srt", initialfile="captions.srt",
                                            filetypes=[("SubRip", "*.srt")], confirmoverwrite=False)
        if path:
            try:
                save(self.result, path)
            except FileExistsError:
                messagebox.showerror("已存在", "请选择一个新文件名，原文件未被修改。")
            except (OSError, ValueError) as exc:
                messagebox.showerror("保存失败", str(exc))
            else:
                self.status.set(f"已保存  ·  {Path(path).name}")


if __name__ == "__main__":
    window = tk.Tk()
    Studio(window)
    window.mainloop()
