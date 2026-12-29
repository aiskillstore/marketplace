"""Redact diagnostics. Never emit an HTTP body, auth URL, exception chain or secret digest."""
import argparse
import json
import trial_pricing
import os
import re
import sys

LINK = re.compile(r'(?i)\b(?:https?|kling)\s*:(?:/|\\/){2}[^\s<>"\x00-\x1f]+|https?%3a%2f%2f\S+')
TOKEN = re.compile(r'''(?ix)
    (?:bearer|basic)\s+[^\s,;"']+ | (?:sk[-_]|gh[pousr]_|AKIA)[\w.-]{12,} |
    eyJ[\w-]+\.[\w-]+\.[\w.-]+ | -----BEGIN[\w ]*PRIVATE\sKEY-----[\s\S]* |
    ["']?\b(?:[\w-]*?(?:api[_-]?key|authorization|password|cookie|token|api[_-]?secret|credential|secret(?:[_-]?(?:access[_-]?)?key)?|access[_-]?key(?:[_-]?id)?|session[_-]?id|device[_-]?code|code[_-]?verifier|signature|签名|密钥))\b["']?\s*[:=]\s*[^\r\n]+''')
HIDE = re.compile(r'(?i)api_?key|bearer|secret|credential|password|ticket|token|signature|cookie|authorization|session_?id|device_?code|verifier|sha256|url$|^headers$|^message$|^traceback$')


_secrets=set()


def remember(value):
    if value:
        _secrets.add(value)


def text(s):
    secret = os.getenv('KLING_API_KEY','').strip()
    for secret in _secrets | {secret, re.sub(r'(?i)^bearer\s+','',secret)}:
        if secret:
            s = s.replace(secret,'[已隐藏]')
    s = LINK.sub('[链接已隐藏]',s)
    return TOKEN.sub('[凭据已隐藏]',s)


def check_content(value, key=None):
    if value and (text(value)!=value or (key and key in value)):
        raise ValueError('正文疑似含凭据或链接，请移除后再预览。')


def clean(obj):
    if isinstance(obj,dict):
        return {k:clean(v) for k,v in obj.items() if isinstance(k,str) and ((k=='credentials' and v in ('missing','accepted','rejected','unknown')) or not HIDE.search(k)) and k not in ('guard','payload_hash','generation') and text(k)==k}
    if isinstance(obj,(list,tuple)):
        return [clean(v) for v in obj]
    return text(obj) if isinstance(obj,str) else obj


def emit(obj):
    print(json.dumps(clean(obj),ensure_ascii=False,allow_nan=False))


def warn(msg):
    print(text(msg).replace('\n',' ').replace('\r',' '),file=sys.stderr)


def identifier(value):
    if not isinstance(value,(str,int)) or not re.fullmatch(r'[a-zA-Z0-9_.:-]{1,160}',str(value)) or text(str(value))!=str(value):
        raise ValueError('服务返回的标识格式异常，未采用。')
    return str(value)


def number(v):
    if not re.fullmatch(r'[0-9]{1,10}(?:\.[0-9]{1,10})?',str(v)):
        raise ValueError('计量数据格式无效。')
    return v


def billing(rows):
    if isinstance(rows,dict):
        rows = [rows]
    return [{k:v for k,v in row.items() if (k in ('amount','list_price_original','list_price','price','discount') and re.fullmatch(r'[0-9.]{1,20}',str(v))) or (k in ('charge_type','currency','unit') and re.fullmatch(r'[a-zA-Z_]{1,20}',str(v)))} for row in (rows or []) if isinstance(row,dict)]


class Parser(argparse.ArgumentParser):
    def error(self,message):
        self.exit(2,'参数无效，请查看 --help（输入值已隐藏）。\n')


def entry(main):
    try:
        main()
    except trial_pricing.BillingNotice as exc:
        print(json.dumps(exc.info, ensure_ascii=False), file=sys.stderr)
        sys.exit(1)
    except FileExistsError:
        sys.exit('已有记录或目标文件，请保留原单并用 collect 查询。')
    except (KeyboardInterrupt,InterruptedError):
        sys.exit('操作中断。如已发起提交，请只查原记录。')
    except Exception as exc:
        # Local validation messages only. Do not print arbitrary runtime exceptions.
        if type(exc) is ValueError and str(exc).startswith(('请','当前','授权','绑定','已','凭据','系统','账号','同一','缺少','原','安全','仅','任务','确认','本','输入','预览','服务','必须','样片','指定','无法','正文','提交','下载','目标','现有','4.5','接口','生成','音频','正片','未','该','返回','视频','可灵','图','时长','输出','拒绝','浏览器')):
            sys.exit(text(str(exc)).splitlines()[0][:180])
        sys.exit('操作未完成，请核对输入、区域和原记录。敏感诊断已隐藏，勿重复提交。')
