"""Exercise the actual documented command-line tools on temporary project fixtures."""
from pathlib import Path
import os
import subprocess
import sys
import tempfile
import unittest

SCRIPTS=Path(__file__).resolve().parents[1]/"scripts"
REFERENCE_NAMES=("ustation","Bentley.DgnPlatformNET","Bentley.DgnDisplayNet","Bentley.GeometryNET","Bentley.GeometryNET.Common")
CHECKERS=("check_microstation_references.py","check_winforms_rules.py","check_wpf_rules.py")

def call(script, root):
    return subprocess.run([sys.executable,str(SCRIPTS/script),str(root)],capture_output=True,text=True,timeout=10)

def reference_project(path, *, good=True):
    refs="".join(f'<Reference Include="{name}"><HintPath>$(MS){name}.dll</HintPath><Private>{("False" if good or i else "True")}</Private></Reference>' for i,name in enumerate(REFERENCE_NAMES))
    path.write_text('<Project><PropertyGroup><MS>C:\\MicroStation\\</MS><ReferencePath>$(MS)</ReferencePath></PropertyGroup><ItemGroup>'+refs+'</ItemGroup></Project>',encoding="utf-8")

class ValidatorCommandTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.root=Path(self.tmp.name)/"project"
        self.root.mkdir()
    def tearDown(self):
        self.tmp.cleanup()
    def check(self, script, root, status, contains=None):
        p=call(script,root)
        self.assertEqual(p.returncode,status,p.stdout+p.stderr)
        if contains is not None:self.assertIn(contains,p.stdout+p.stderr)
        return p
    def test_reference_good_bad_and_direct_file(self):
        p=self.root/"Project.csproj"
        reference_project(p)
        self.check(CHECKERS[0],self.root,0,"passed")
        self.check(CHECKERS[0],p,0,"passed")
        reference_project(p,good=False)
        self.check(CHECKERS[0],p,1,"Private>False")
    def test_winforms_good_bad(self):
        p=self.root/"Dialog.cs"
        p.write_text("public partial class Dialog : Form { public Dialog() { InitializeComponent(); } }")
        designer=self.root/"Dialog.Designer.cs"
        designer.write_text('partial class Dialog { void InitializeComponent() { this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Dpi; this.Font = new System.Drawing.Font("Microsoft YaHei", 10); } }')
        (self.root/"Dialog.resx").write_text("<root/>")
        self.check(CHECKERS[1],self.root,0)
        designer.write_text(designer.read_text().replace("AutoScaleMode.Dpi","AutoScaleMode.Font"))
        self.check(CHECKERS[1],self.root,1,"forbidden AutoScaleMode.Font")
    def test_wpf_good_bad(self):
        p=self.root/"Window.xaml"
        p.write_text('<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml" x:Class="Project.Window"><Button VerticalContentAlignment="Center"/></Window>')
        (self.root/"Window.xaml.cs").write_text("namespace Project { partial class Window { public Window() { InitializeComponent(); } } }")
        self.check(CHECKERS[2],self.root,0)
        p.write_text(p.read_text().replace(' VerticalContentAlignment="Center"',''))
        self.check(CHECKERS[2],self.root,1,"VerticalContentAlignment")
    def test_missing_and_inappropriate_scope(self):
        for checker in CHECKERS:
            self.check(checker,self.root/"missing",2,"scan incomplete")
            self.check(checker,Path.home(),2,"project directory")
    def test_reject_external_link_without_reading_target(self):
        for checker,name in zip(CHECKERS,("Linked.csproj","Linked.cs","Linked.xaml")):
            with self.subTest(checker=checker):
                external=Path(self.tmp.name)/name
                external.write_text("DO_NOT_DISCLOSE_EXTERNAL_CONTENT")
                linked=self.root/name
                try:linked.symlink_to(external)
                except (OSError,NotImplementedError):self.skipTest("symlinks not permitted on this host")
                result=self.check(checker,self.root,2,"linked/reparse")
                self.assertNotIn("DO_NOT_DISCLOSE_EXTERNAL_CONTENT",result.stdout+result.stderr)
                linked.unlink()
    def test_reject_linked_companions(self):
        main=self.root/"Dialog.cs"
        main.write_text("public partial class Dialog : Form {}")
        external=Path(self.tmp.name)/"RemoteDesigner.cs"
        external.write_text("DO_NOT_DISCLOSE_EXTERNAL_CONTENT")
        linked=self.root/"Dialog.Designer.cs"
        try:linked.symlink_to(external)
        except (OSError,NotImplementedError):self.skipTest("symlinks not permitted on this host")
        self.check(CHECKERS[1],self.root,2,"linked/reparse")
        linked.unlink()
        p=self.root/"Window.xaml"
        p.write_text('<Window xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml" x:Class="Project.Window"/>')
        linked=self.root/"Window.xaml.cs"
        linked.symlink_to(external)
        self.check(CHECKERS[2],self.root,2,"linked/reparse")
    def test_oversized_source_is_not_a_pass(self):
        for checker,name in zip(CHECKERS,("Big.csproj","Big.cs","Big.xaml")):
            p=self.root/name
            with p.open("wb") as f:f.seek(16*1024*1024);f.write(b"1")
            self.check(checker,self.root,2,"16 MiB")
            p.unlink()

if __name__=="__main__":unittest.main()
