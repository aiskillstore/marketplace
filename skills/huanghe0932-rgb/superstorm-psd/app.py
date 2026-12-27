"""Local template editor and layer inspector for Superstorm PSD."""
import json
from pathlib import Path
import tkinter as tk
from tkinter import filedialog, messagebox
from PIL import Image, ImageTk
from superstorm_psd import build, inspect_psd

PAPER, INK, ACCENT = "#f5f5ef", "#17293c", "#045abb"
FONT = "Microsoft YaHei UI"


class Studio:
    def __init__(self, root):
        self.root = root
        root.title("Superstorm PSD  ·  0.1.0")
        root.configure(bg=PAPER)
        root.minsize(760, 510)
        root.geometry("940x620")
        root.columnconfigure(1, weight=1)
        root.rowconfigure(1, weight=1)
        head = tk.Frame(root, bg=INK, padx=22, pady=14)
        head.grid(row=0, column=0, columnspan=2, sticky="ew")
        tk.Label(head, text="Superstorm   /   PSD", font=(FONT, 16, "bold"),
                 fg="white", bg=INK).pack(side="left")
        self.button(head, "Inspect PSD   检查图层", self.inspect, INK).pack(side="right")
        panel = tk.Frame(root, padx=20, pady=18, bg=PAPER)
        panel.grid(row=1, column=0, sticky="nsew")
        self.button(panel, "Open template   选择模板", self.choose, INK).pack(fill="x")
        self.name = tk.StringVar()
        tk.Label(panel, textvariable=self.name, fg=ACCENT, font=(FONT,10),
                 bg=PAPER, wraplength=250).pack(pady=10, anchor="w")
        self.button(panel, "Export PSD + PNG   导出", self.export, ACCENT).pack(side="bottom", fill="x")
        area = tk.Canvas(panel, width=262, bg=PAPER, highlightthickness=0)
        scroll = tk.Scrollbar(panel, command=area.yview)
        area.configure(yscrollcommand=scroll.set)
        scroll.pack(side="right",fill="y",pady=14)
        area.pack(side="left",fill="both", expand=True, pady=14)
        self.fields = tk.Frame(area, bg=PAPER)
        area.create_window(0,0,window=self.fields,anchor="nw")
        self.fields.bind("<Configure>",lambda event:area.configure(scrollregion=area.bbox("all")))
        self.preview = tk.Label(root, bg="#e1e5e6", font=(FONT,11), fg=INK, wraplength=380)
        self.preview.grid(row=1,column=1,sticky="nsew",padx=(0,20),pady=18)
        self.status = tk.StringVar()
        tk.Label(root,textvariable=self.status,fg=INK,bg=PAPER,font=(FONT,10)).grid(
            row=2,column=0,columnspan=2,padx=20,pady=(0,14),sticky="w")
        self.load(Path(__file__).parent/"demo"/"print.json")

    @staticmethod
    def button(parent, label, action, color):
        return tk.Button(parent, text=label, command=action, font=(FONT,10,"bold"), bg=color,
                         fg="white",activebackground="#0870dd",activeforeground="white",
                         cursor="hand2",relief="flat",bd=0,padx=12,pady=9)

    def choose(self):
        path = filedialog.askopenfilename(filetypes=[("JSON template","*.json")])
        if path:
            self.load(Path(path))

    def load(self, path):
        try:
            doc=json.loads(path.read_text(encoding="utf-8-sig"))
            values=doc.get("variables",{})
            if not isinstance(values,dict) or not doc.get("layers"):
                raise ValueError("Choose a template with layers. 请选择包含图层的模板。")
        except (AttributeError, OSError, ValueError) as e:
            messagebox.showerror("Template",str(e))
            return
        self.path=path
        self.name.set(path.name)
        self.inputs={}
        for w in self.fields.winfo_children():
            w.destroy()
        for key,value in values.items():
            tk.Label(self.fields,text=key,fg=INK,bg=PAPER,font=(FONT,11,"bold")).pack(anchor="w")
            var=tk.StringVar(value=str(value))
            tk.Entry(self.fields,textvariable=var,width=25,font=(FONT,11),fg=INK,relief="solid",
                     bd=1).pack(fill="x",ipady=6,pady=(4,12))
            self.inputs[key]=var
        self.preview.configure(image="",text="Set the template values, then export to a new file.\n\n修改左侧变量，导出后在此预览。")
        self.status.set("Images use paths relative to the template.   图片路径相对于模板目录。")
        if path.resolve()==(Path(__file__).parent/"demo"/"print.json").resolve():
            sample=path.parent/"tide.png"
            if sample.exists():
                self.show(sample)
                self.status.set("Sample preview   示例预览  ·  Export to refresh   导出后更新")

    def show(self, path):
        with Image.open(path) as source:
            source.thumbnail((max(310,self.root.winfo_width()-390),max(225,self.root.winfo_height()-160)))
            self.photo=ImageTk.PhotoImage(source.copy())
        self.preview.configure(image=self.photo,text="")

    def export(self):
        path=filedialog.asksaveasfilename(defaultextension=".psd",filetypes=[("PSD","*.psd")])
        if not path:
            return
        try:
            dest=Path(path)
            report=build(self.path,dest,{k:v.get() for k,v in self.inputs.items()})
            self.show(dest.with_suffix(".png"))
            self.status.set(f"Saved   已保存  ·  {dest.name}   +   {dest.stem}.png")
            if report.get("warnings"):
                messagebox.showwarning("Review   请复核", "\n".join(report["warnings"]))
        except Exception as e:
            messagebox.showerror("Export",str(e))

    def inspect(self):
        path=filedialog.askopenfilename(filetypes=[("PSD","*.psd")])
        if not path:
            return
        try:
            data=inspect_psd(Path(path))
            dialog=tk.Toplevel(self.root)
            dialog.title(Path(path).name)
            box=tk.Text(dialog,font=(FONT,11),width=62,height=20,padx=18,pady=18)
            box.pack(fill="both",expand=True)
            box.insert("end",f"{data['width']} × {data['height']} px   /   {len(data['layers'])} layers\n\n")
            for layer in reversed(data["layers"]):
                box.insert("end",f"{layer['kind']}   ·   {layer['name']}   {layer.get('text') or ''}\n")
            box.configure(state="disabled")
        except Exception as e:
            messagebox.showerror("Inspect",str(e))


if __name__=="__main__":
    window=tk.Tk()
    Studio(window)
    window.mainloop()
