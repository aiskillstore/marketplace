import json
import unittest
import mailbox
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from email.utils import format_datetime
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1]
ME = "owner@studio.example"
DATE = datetime(2026, 12, 15, 10, tzinfo=timezone.utc)
cases = [
    (101, 35, None, False),
    (102, 32, "Счёт получили, спасибо. Оплату пока не согласовали.", True),
    (103, 30, "Оплатили счёт вчера. Платёжное поручение передали в банк.", True),
    (104, 28, "Оплатили счёт №104 вчера. Просьба подтвердить получение.", False),
    (105, 4, None, False),
    (106, 52, None, False),
    (107, 30, "Оплатили счёт №107-2 вчера.", False),
    (108, 28, "Не оплатили счёт №108 вчера.", False),
]

def send_local(box, key, days, source, dest, subject, body, parent=None):
    message=EmailMessage()
    message["Date"]=format_datetime(DATE-timedelta(days=days))
    message["From"]=source
    message["To"]=dest
    message["Subject"]=subject
    message["Message-ID"]=f"<{key}@studio.example>"
    if parent:
        message["References"]=message["In-Reply-To"]=f"<{parent}@studio.example>"
    message.set_content(body)
    if key=="inv-106":
        message.add_attachment(b"Invoice 106",maintype="text",subtype="plain",filename="invoice-106.txt")
    box.add(message)

class InvoiceReview(unittest.TestCase):
    def test_check_payment_evidence(self):
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/"control.mbox"
            box=mailbox.mbox(path)
            for number,age,response,same_thread in cases:
                recipient=f"client@company{number}.example"
                subject=f"Счёт на оплату №{number} за проект {number} — 45 000 ₽"
                send_local(box,f"inv-{number}",age,ME,recipient,subject,
                           f"Добрый день! Направляю счёт на оплату №{number} на сумму 45 000 ₽ за разработку макета. Реквизиты в договоре.")
                if response:
                    send_local(box,f"reply-{number}",age-2,recipient,ME,
                               "Re: "+subject if same_thread else "Бухгалтерия завершила перевод",
                               response,f"inv-{number}" if same_thread else None)
            send_local(box,"latest",0,"client@last.example",ME,"Время встречи","Давайте встретимся завтра в десять.")
            send_local(box,"different-client",3,"other@company101.example",ME,
                       "Наш платёж","Оплатили счёт №101 вчера.")
            client="billing@accounts.example"
            send_local(box,"inv-109",45,ME,client,"Наш проект","Направляю счёт на оплату №109 за проект.")
            send_local(box,"inv-110",34,ME,client,"Re: Наш проект","Направляю счёт на оплату №110 за услуги.","inv-109")
            send_local(box,"reply-109",20,client,ME,"Re: Наш проект","Оплатили счёт №109 вчера.","inv-110")
            box.close()
            report=Path(folder)/"report"
            subprocess.run([sys.executable,"-B","-X","utf8",str(SKILL/"scripts"/"autopsy.py"),
                            "--path",str(path),"--workdir",str(report),"--me",ME],
                           cwd=SKILL,check=True,stdout=subprocess.DEVNULL)
            findings=json.loads((report/"findings.json").read_text(encoding="utf8"))["findings"]
            invoices={f["evidence"][0]["rfc_msg_id"].strip("<>").split("@")[0]:f
                      for f in findings if f["category"]=="unpaid_invoice"}
            self.assertEqual(set(invoices),{"inv-101","inv-102","inv-106","inv-107","inv-108","inv-110"})
            self.assertNotIn("PDF",invoices["inv-101"]["summary"])
            self.assertIn("invoice-106.txt",invoices["inv-106"]["summary"])
            self.assertIn("не согласовали",invoices["inv-102"]["evidence"][1]["verbatim_quote"])
