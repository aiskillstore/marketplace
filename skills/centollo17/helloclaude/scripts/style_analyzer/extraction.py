"""Folder traversal and text extraction, without leaving the computer.

Nothing in here prints or logs any document content.
"""

from __future__ import annotations

import email
import email.policy
import logging
import os
import shutil
import subprocess
import zipfile
from email.message import EmailMessage
from pathlib import Path
from typing import Callable, Iterator
from xml.etree import ElementTree

from .threads import strip_thread, text_from_html

EXTENSIONS = {".txt", ".md", ".docx", ".eml", ".pdf"}

_W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def walk_folder(folder: Path, max_files: int = 200) -> tuple[list[Path], bool]:
    """Return the supported files (sorted) and whether the limit was reached.

    Skips hidden entries and does not follow links to folders.
    """
    found: list[Path] = []

    def visit(directory: Path) -> bool:
        try:
            with os.scandir(directory) as it:
                entries = sorted(it, key=lambda e: os.path.normcase(e.name))
        except OSError:
            return False
        for entry in entries:
            if entry.name.startswith("."):
                continue
            path = directory / entry.name
            try:
                is_folder = entry.is_dir(follow_symlinks=False)
                is_document = (
                    not is_folder
                    and path.suffix.lower() in EXTENSIONS
                    and path.is_file()
                )
            except OSError:  # an unreadable entry is skipped without stopping the walk
                continue
            if is_folder:
                if visit(path):
                    return True
            elif is_document:
                if len(found) >= max_files:
                    return True
                found.append(path)
        return False

    truncated = visit(Path(folder))
    return found, truncated


def extract_text(path: Path) -> tuple[str | None, str | None]:
    """Return (text, None) or (None, reason why it is skipped)."""
    extension = path.suffix.lower()
    if extension not in EXTENSIONS:
        return None, "unsupported format"
    reader: Callable[[Path], str] | None
    if extension == ".pdf":
        reader = _pdf_reader()
        if reader is None:
            return None, "no PDF reader"
    else:
        reader = {".docx": _read_docx, ".eml": _read_eml}.get(extension, _read_plain)
    try:
        text = reader(path)
    except Exception:  # a broken file must never stop the analysis
        return None, "damaged file"
    if not text.strip():
        return None, "PDF without text" if extension == ".pdf" else "empty"
    return text, None


def _read_plain(path: Path) -> str:
    return strip_thread(_decode(path), is_email=False)


def _decode(path: Path) -> str:
    data = path.read_bytes()
    if data.startswith((b"\xff\xfe", b"\xfe\xff")):
        return data.decode("utf-16")  # the BOM gives the byte order
    for encoding in ("utf-8-sig", "cp1252"):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            pass
    return data.decode("latin-1")


def _read_docx(path: Path) -> str:
    with zipfile.ZipFile(path) as z:
        root = ElementTree.fromstring(z.read("word/document.xml"))
    return "\n\n".join(_paragraph_text(p) for p in root.iter(_W + "p"))


def _paragraph_text(paragraph: ElementTree.Element) -> str:
    # Only children of w:r, so the definitions in w:pPr/w:tabs do not slip in.
    separators = {_W + "br": "\n", _W + "cr": "\n", _W + "tab": "\t"}
    text = "".join(
        (child.text or "") if child.tag == _W + "t" else separators.get(child.tag, "")
        for run in paragraph.iter(_W + "r")
        for child in run
    )
    # Automatic bullets and numbering are not part of the text, so they are marked.
    is_list = paragraph.find(f"{_W}pPr/{_W}numPr") is not None
    return "- " + text if is_list and text.strip() else text


def _read_eml(path: Path) -> str:
    message = email.message_from_bytes(path.read_bytes(), policy=email.policy.default)
    parts = list(_own_parts(message))
    plain = "\n".join(p.get_content() for p in parts if p.get_content_subtype() == "plain")
    if not plain.strip():  # HTML only
        plain = "\n\n".join(text_from_html(p.get_content()) for p in parts)
    return strip_thread(plain, is_email=True)


def _own_parts(part: EmailMessage) -> Iterator[EmailMessage]:
    """Text parts by the author: does not enter attachments or embedded emails."""
    if part.is_attachment() or part.get_content_maintype() == "message":
        return
    if part.is_multipart():
        for child in part.iter_parts():
            yield from _own_parts(child)
    elif part.get_content_type() in ("text/plain", "text/html"):
        yield part


def _pdf_reader() -> Callable[[Path], str] | None:
    """Pick the available PDF reader: pypdf, pdftotext or none."""
    try:
        from pypdf import PdfReader
    except ImportError:
        pass
    else:
        # pypdf warnings may include bytes from the document itself.
        logging.getLogger("pypdf").setLevel(logging.CRITICAL)

        def read_with_pypdf(path: Path) -> str:
            return "\n".join(p.extract_text() or "" for p in PdfReader(str(path)).pages)

        return read_with_pypdf

    executable = shutil.which("pdftotext")
    if executable is None:
        return None

    def read_with_pdftotext(path: Path) -> str:
        result = subprocess.run(
            [executable, "-enc", "UTF-8", os.path.abspath(path), "-"],
            capture_output=True,
            check=True,
            timeout=60,
        )
        return result.stdout.decode("utf-8", errors="replace")

    return read_with_pdftotext
