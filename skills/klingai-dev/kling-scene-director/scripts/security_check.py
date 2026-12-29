#!/usr/bin/env python3
"""Offline release gate for UTF-8 source directories and nested ZIPs. Never executes scanned code."""
import argparse
import io
import json
import os
import re
import stat
import sys
import unicodedata
import zipfile
from pathlib import Path,PurePosixPath

LIMIT=8*1024*1024
TOTAL=64*1024*1024
COUNT=4000
RULES={
 'internal-host':r'(?i)\b(?:[a-z0-9-]+\.)*(?:corp\.kuaishou\.com|kuaishou\.corp|internal\.[a-z0-9.-]+|intranet\.[a-z0-9.-]+|[a-z0-9-]+\.(?:lan|internal|local)\b|docs\.qingque\.cn|[\w.-]+\.kwai\.net|[\w.-]+\.ksyun-internal\.com)\b',
 'private-network':r'(?i)(?<![\d.])(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01])|169\.254|127\.\d{1,3})\.\d{1,3}\.\d{1,3}\b|https?://(?:localhost|\[(?:::1|f[cd][0-9a-f]{2}:|fe80:))',
 'local-home':r'(?i)(?:/(?:Users|home)/[^/\\\s]+/|[a-z]:[\\/]+Users[\\/]+[^\\/\s]+[\\/])',
 'corporate-mail':r'(?i)[\w.+-]+@(?:[\w-]+\.)*(?:kuaishou\.com|kwai\.com|kuaishou\.cn)\b',
 'email':r'(?i)\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b',
 'phone-or-id':r'(?<![0-9a-zA-Z])(?:1[3-9]\d{9}|[1-9]\d{5}(?:19|20)\d{2}(?:0\d|1[012])(?:[012]\d|3[01])\d{3}[0-9Xx])(?![0-9a-zA-Z])',
 'private-key':r'-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----',
 'task-receipt':r'''(?i)"(?:credential_sha256|payload_sha256|fingerprint|external_task_id|task_id|review_id|draft_id|output_id|source_task_id)"\s*:\s*"[a-zA-Z0-9_.:-]{5,}"''',
 'session-credentials':r'''(?i)["']?(?:sessionid|session_id|refresh_token|devicecode|access_token|codeverifier|device_code|auth_code|user_code|usercode|signedurl)["']?\s*[:=]\s*["'][^"'\s]{4,}["']''',
 'token':r'(?i)(?:\b(?:sk[-_]|gh[pousr]_|github_pat_|AKIA|ASIA|xox[baprs]-|kling[-_]sk[-_])[A-Za-z0-9._-]{12,}|\beyJ[\w-]{6,}\.[\w-]+\.[\w-]+|\bbearer\s+[a-z0-9~.+/_=-]{6,})',
 'secret-assignment':r'''(?ix)(?:^|[\s,{"';])(?:[\w-]*?(?:api[_-]?key|access[_-]?key(?:[_-]?id)?|secret(?:[_-]?(?:access[_-]?)?key)?|password|passwd|client[_-]?secret|token|device[_-]?code|code[_-]?verifier|session[_-]?id|cookie|authorization|credential[_-]?id|account[_-]?id))['"]?\s*[:=]\s*(?:["'][^"'\s]{5,}["']|[A-Za-z0-9._/+~-]{8,}={0,2}\s*$)''',
 'auth-or-signed-link':r'''(?i)https?://[^\s"'<>]+(?:[?&#](?:[\w-]*(?:token|sign(?:ature)?|credential|api[_-]?key|code|session|secret|ticket|auth|policy|expires)[\w-]*)=|/authorize/[^\s]{8,}|[\w-]+:[^/@ ]+@)''',
 'raw-log':r'''(?i)(?:console\.(?:log|warn|error)|print|logger\.\w+)\s*\([^\n)]*\b(?:api_?key|password|token|authorization|authorizeHint|deviceCode|codeVerifier|exchangeData|headers|requestBody|responseBody)\b''',
 'confidential-mark':r'(?:内部(?:绝密|机密)|仅限(?:内网|内部)|(?:请勿|严禁)外传|公司(?:机密|绝密))',
}
RULES={k:re.compile(v) for k,v in RULES.items()}
BAD_NAMES=re.compile(r'(?i)(?:^|/)(?:\.git|\.svn|\.env(?:\..*)?|\.credentials|credentials(?:\.json)?|identity\.json|kling\.env|\.npmrc|\.pypirc|\.netrc|\.DS_Store|__MACOSX|__pycache__|id_(?:rsa|ed25519)|.*\.(?:pyc|pem|key|pfx|p12|jks|crt|log|lock|sqlite|db|bak|review\.json))(?:/|$)')


class Gate:
    def __init__(self):
        self.count=0
        self.total=0
        self.issues=[]
        self.findings=0

    def flag(self,rule,line=0):
        self.findings+=1
        if self.findings<=100:
            self.issues.append(dict(item=self.count,rule=rule,line=line))

    def check(self,s,n):
        if len(s)>16384:
            self.flag('long-field-unchecked',n)
            return
        for name,regex in RULES.items():
            if name in ('email','corporate-mail') and '@' not in s:
                continue
            if name=='internal-host' and '.' not in s:
                continue
            if regex.search(s):
                self.flag(name,n)

    def enter(self,name,size):
        self.count+=1
        self.total+=size
        if self.count>COUNT or self.total>TOTAL:
            raise ValueError()
        if BAD_NAMES.search(name):
            self.flag('private-or-generated-file')
        self.check(name,0)
        if size>LIMIT:
            self.flag('oversize-unchecked')
            return False
        return True

    def read(self,name,data,depth=0):
        if depth>4:
            self.flag('nested-limit')
            return
        if name.lower().endswith('.zip') or data[:2]==b'PK':
            seen=set()
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                if z.comment:
                    self.flag('archive-comment')
                if not z.infolist() or len(z.infolist())>COUNT:
                    raise ValueError()
                for member in z.infolist():
                    path=member.orig_filename.replace('\\','/')
                    canonical=unicodedata.normalize('NFC',str(PurePosixPath(path))).casefold()
                    if not self.enter(path,member.file_size):
                        continue
                    if ('..' in path.split('/') or ':' in path or path.startswith('/') or '\x00' in path or
                        canonical in seen or member.comment or member.flag_bits&1 or stat.S_ISLNK(member.external_attr>>16)):
                        self.flag('untrusted-entry')
                        continue
                    seen.add(canonical)
                    if not member.is_dir():
                        self.read(path,z.read(member),depth+1)
            return
        try:
            content=data.decode('utf-8-sig')
            if '\0' in content:
                raise ValueError()
        except ValueError:
            self.flag('binary-or-invalid-encoding')
            return
        for n,line in enumerate(content.splitlines(),1):
            if len(line)>16384:
                self.flag('long-line-unchecked',n)
                continue
            self.check(line,n)

    def scan(self,root):
        if root.is_symlink() or not root.exists():
            raise ValueError()
        def fail(err):
            raise err
        def visit(p,name):
            meta=p.lstat()
            if not stat.S_ISREG(meta.st_mode):
                self.flag('nonregular-entry')
            elif self.enter(name,meta.st_size):
                with p.open('rb') as f:
                    data=f.read(LIMIT+1)
                if len(data)!=meta.st_size:
                    raise ValueError()
                self.read(name,data)
        if root.is_dir():
            for folder,dirs,names in os.walk(root,onerror=fail,followlinks=False):
                dirs.sort()
                for d in dirs:
                    if (Path(folder)/d).is_symlink() or BAD_NAMES.search(d):
                        self.flag('private-or-linked-directory')
                for n in sorted(names):
                    p=Path(folder)/n
                    visit(p,p.relative_to(root).as_posix())
        else:
            visit(root,root.name)


def main():
    if len(sys.argv)!=2:
        sys.exit('用法：python3 -B security_check.py <ZIP 或发布目录>')
    gate=Gate()
    try:
        gate.scan(Path(sys.argv[1]))
        if not gate.count:
            raise ValueError()
    except Exception:
        gate.flag('unreadable-or-budget-limit')
    print(json.dumps(dict(status='BLOCK' if gate.findings else 'PASS',items=gate.count,
                          findings=gate.findings,issues=gate.issues),ensure_ascii=False))
    sys.exit(1 if gate.findings else 0)


if __name__=='__main__':
    main()
