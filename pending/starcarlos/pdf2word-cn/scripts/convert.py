"""Local PDF to DOCX adapter. No network, installation or shell commands."""
import argparse
import json
from pathlib import Path
import shutil
import sys
import tempfile


def convert(source, output=None, *, verify=True):
    from pdf2word import check, pdf_to_docx
    from pdf2word.office import find_soffice

    source = Path(source).absolute()
    if not source.is_file() or source.suffix.lower() != ".pdf":
        raise ValueError("请选择存在的本地 PDF 文件 / Expected a local PDF file")
    target = Path(output).absolute() if output else source.with_suffix(".docx")
    if target.suffix.lower() != ".docx":
        raise ValueError("输出文件应为 .docx / Expected a .docx output")
    if target.exists() or target.is_symlink():
        raise FileExistsError(f"文件已存在，请用 -o 另选文件名 / Output exists: {target}")

    # Stage first so a parser failure never leaves a bogus DOCX behind.
    with tempfile.TemporaryDirectory() as folder:
        staged = Path(folder) / "result.docx"
        report = pdf_to_docx(str(source), str(staged))
        with staged.open("rb") as src, target.open("xb") as dst:
            shutil.copyfileobj(src, dst)
    report["output"] = str(target)
    report.pop("header", None)  # No need to quote document text in the status.
    if not verify:
        report["review"] = {"status": "skipped"}
    elif not find_soffice():
        report["review"] = {"status": "no_libreoffice"}
    else:
        try:
            # The engine resets its check directory. Only use a fresh child.
            root = Path(tempfile.mkdtemp(prefix="pdf2word-check-", dir=str(target.parent)))
            result = check(str(source), str(target), str(root / "pages"))
            report["review"] = {
                "status": "rendered",
                **{key: result[key] for key in (
                    "original_pages", "docx_pages", "text_similarity", "compare_images"
                )},
            }
        except Exception as exc:
            # A failed optional preview must not hide the successful conversion.
            report["review"] = {"status": "failed", "reason": type(exc).__name__}
    return report


def main():
    parser = argparse.ArgumentParser(description="Convert a local text PDF to editable DOCX")
    parser.add_argument("pdf")
    parser.add_argument("-o", "--output", help="New DOCX path (default: next to input)")
    parser.add_argument("--no-check", action="store_true", help="Skip LibreOffice previews")
    args = parser.parse_args()
    try:
        result = convert(args.pdf, args.output, verify=not args.no_check)
    except ModuleNotFoundError as exc:
        print(f"Missing {exc.name}. Install scripts/requirements.txt in a virtual environment.",
              file=sys.stderr)
        return 2
    except Exception as exc:
        print(f"{type(exc).__name__}: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
