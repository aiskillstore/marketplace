"""Offline sample by default. A real analysis is always interactive."""
import argparse, contextlib, hashlib, importlib, io, json, locale, os, shutil, struct, subprocess, sys
from pathlib import Path
here=Path(__file__).resolve().parent
os.chdir(here)
def load(file):
    return json.loads(Path(file).read_text(encoding='utf-8'))
cfg=load('examples/start.json')
p=argparse.ArgumentParser(description='Offline example / 离线样例')
p.add_argument('--lang',choices=('zh','en'))
g=p.add_mutually_exclusive_group()
for k in ('sample','check','setup','run'):
    g.add_argument('--'+k,action='store_true')
opt=p.parse_args()
def system_language():
    if os.name=='nt':
        import ctypes
        return locale.windows_locale.get(ctypes.windll.kernel32.GetUserDefaultUILanguage(),'en')
    if sys.platform=='darwin':
        try:
            return subprocess.check_output(['/usr/bin/defaults','read','-g','AppleLocale'],text=True,stderr=subprocess.DEVNULL,timeout=2).strip()
        except (subprocess.SubprocessError,OSError):
            pass
    return os.environ.get('LC_ALL') or os.environ.get('LC_MESSAGES') or os.environ.get('LANG') or locale.getlocale()[0] or 'en'
lang=opt.lang or ('zh' if system_language().lower().startswith(('zh','chinese')) else 'en')
def t(zh,en):
    return zh if lang=='zh' else en
def stop(zh,en):
    print(t(zh,en),file=sys.stderr)
    raise SystemExit(2)
def approve(zh,en):
    if not sys.stdin.isatty() or input(t(zh,en)+' [yes / 是] ').strip().lower() not in ('yes','是'):
        stop('已取消。','Cancelled.')
if sys.version_info<(3,11):
    stop('请安装 Python 3.11 或 3.12 后再试。','Install Python 3.11 or 3.12 and try again.')
if hasattr(sys.stdout,'reconfigure'):
    sys.stdout.reconfigure(errors='replace')
print(cfg[lang]['name'])
print(cfg[lang]['intro'])
def demo():
    # Only the fixed, distributed sample can enter this local path.
    def offline(event,args):
        if event.startswith(('socket.','subprocess.','os.system')):
            raise PermissionError('offline')
    sys.addaudithook(offline)
    sample=Path('examples')/cfg['sample']
    if sample.is_symlink() or sample.resolve().parent!=here/'examples' or hashlib.sha256(sample.read_bytes()).hexdigest()!=cfg['sha']:
        stop('请重新解压原样例。分析自己的文件请用 --run。','Extract the original sample again. For your files use --run.')
    print(cfg[lang]['kind'])
    typ=cfg['type']
    if typ in ('csv','txt'):
        sys.path.insert(0,str(here))
        argv=cfg['cmd'][1:]
        argv.remove('--confirm-paid-cloud')
        argv[argv.index('--input')+1]=str(sample)
        sys.argv=argv
        m=importlib.import_module(argv[0])
        if typ=='txt':
            data=m.summarize(sample)
        else:
            out=io.StringIO()
            params={}
            if hasattr(m,'configure') or hasattr(m,'configure_date_range'):
                params['configure']=getattr(m,'configure',None) or m.configure_date_range
            with contextlib.redirect_stdout(out):
                result=m.main('Local fixture',getattr(m,'summarize',None) or m.compare,**params)
                if result: raise ValueError('sample')
            data=json.loads(out.getvalue())
        if data!=load('examples/result.json'):
            raise ValueError('fixture')
    elif typ=='mp4':
        raw=sample.read_bytes()
        if raw[4:8]!=b'ftyp' or b'mvhd' not in raw: raise ValueError('mp4')
        i=raw.index(b'mvhd')+16
        scale,dur=struct.unpack('>II',raw[i:i+8])
        data={'container':'MP4','duration_s':dur/scale,'bytes':len(raw)}
    elif typ=='jpg':
        raw=sample.read_bytes()
        if not raw.startswith(b'\xff\xd8') or not raw.endswith(b'\xff\xd9'): raise ValueError('jpeg')
        i=raw.index(b'\xff\xc0')+5
        height,width=struct.unpack('>HH',raw[i:i+4])
        data={'format':'JPEG','width':width,'height':height,'bytes':len(raw)}
    else:
        data=load(sample)
        data['pcm_bytes']=data['sample_rate_hz']*data['seconds']*data['channels']*data['bits']//8
    print(json.dumps(data,ensure_ascii=False,indent=2))
    print(t('样例完成 · 未上传、未扣费','Example complete · No upload or charge'))
    print(cfg[lang]['prompt'])
venv=here/'.venv'
vp=venv/('Scripts/python.exe' if os.name=='nt' else 'bin/python')
if opt.setup and cfg['deps']:
    approve('在当前目录创建独立环境并联网安装 Python 依赖？模型需另行准备。','Create a private environment and download Python packages? Models are separate.')
    try:
        if not vp.exists():
            subprocess.run([sys.executable,'-I','-m','venv',str(venv)],check=True)
        subprocess.run([str(vp),'-I','-m','pip','install','--disable-pip-version-check','-r','examples/deps.txt'],check=True)
    except (subprocess.CalledProcessError,OSError):
        stop('依赖安装失败。请检查网络、目录写权限和 Python 版本后重试。','Setup failed. Check your connection, folder permissions and Python version.')
    print(t('Python 依赖已安装。下面检查模型和账号。','Python dependencies installed. Checking models and account next.'),flush=True)
if (opt.setup or opt.check or opt.run) and vp.exists() and Path(sys.executable).absolute()!=vp.absolute():
    sys.exit(subprocess.call([str(vp),'-IB','start.py','--run' if opt.run else '--check','--lang',lang]))
def check():
    from importlib.metadata import version, PackageNotFoundError
    missing=[]
    for req in cfg['deps']:
        try:
            from pip._vendor.packaging.requirements import Requirement
            rule=Requirement(req)
            if not rule.specifier.contains(version(rule.name)): missing.append(req)
        except (PackageNotFoundError,ImportError):
            missing.append(req)
    if missing:
        print(t('需安装或更新，运行 python3 start.py --setup','Install or update with python3 start.py --setup'),', '.join(missing))
    if cfg['ollama']:
        print(t('另需本机 Ollama 模型，按 SKILL.md 核对','Check your local Ollama model in SKILL.md'),cfg['ollama'])
        if not shutil.which('ollama'): missing.append('Ollama')
    for name in cfg['models']:
        if not Path(name).is_file():
            print(t('缺少模型，按 SKILL.md 准备','Model required, see SKILL.md'),name)
            missing.append(name)
    keys=['SMYX_OPENAPI_ACCESS_KEY','SMYX_OPENAPI_SECRET_KEY']
    if not all(os.environ.get(k) for k in keys):
        missing+=keys
        print(t('正式调用前在本机环境中配置，勿粘贴到对话中。','Set these locally before live use. Never paste secrets in chat.'),' / '.join(keys))
    print(cfg[lang]['terms'])
    if not missing: print(t('环境初检完成，账号和模型可用性需另验。','Initial checks passed. Account and model availability are unverified.'))
    return not missing
def real():
    if not sys.stdin.isatty(): stop('请在交互终端逐次确认。','Open an interactive terminal to confirm each step.')
    cmd=list(cfg['cmd'])
    for slot in cfg['inputs']:
        path=input(t('请选择本机文件，输入完整路径','Enter the full path for')+' '+cmd[slot]+' > ').strip().strip('"')
        if not path: stop('已取消。','Cancelled.')
        cmd[slot]=str(Path(path).expanduser().absolute())
    print(t('请按实际情况核对日期、区域、阈值等参数。要修改请取消并使用 SKILL.md 中的命令。','Review dates, regions and thresholds. To edit them cancel and use the command in SKILL.md.'))
    print(json.dumps([a for a in cmd if a not in ('--consent','--confirm-paid-cloud')],ensure_ascii=False))
    approve('已获授权，允许本次读取上列本机文件？','Do you have permission and approve reading the listed files this time?')
    for slot in cfg['inputs']:
        file=Path(cmd[slot])
        if not file.is_file() or file.stat().st_size==0: stop('请检查路径和文件大小。','Check the path and file size.')
        if cfg['upload'] and (file.suffix.lower()!='.mp4' or file.stat().st_size>20971520):
            stop('请选择不超过 20 MiB 的 3–60 秒 MP4。','Choose a 3–60 second MP4 up to 20 MiB.')
    print(cfg[lang]['terms'])
    approve('同意本次发送上述数据并使用账号分析额度？','Approve this transfer and use account quota for this run?')
    rc=subprocess.call([sys.executable,'-B']+cmd)
    if rc:stop('调用失败。核对文件格式、模型、账号权限和额度，确认用量后再试。','Check input format, model, account and quota. Verify usage before retrying.')
if opt.run or opt.check or opt.setup:
    if not check():sys.exit(2)
    if opt.run: real()
else:
    try: demo()
    except (ValueError,ImportError,OSError,KeyError):
        stop('请重新解压完整文件夹，使用 Python 3.11 或 3.12 再试。','Extract the complete folder and retry with Python 3.11 or 3.12.')
    print(t('正式使用前的检查','Checks before live use'))
    check()
