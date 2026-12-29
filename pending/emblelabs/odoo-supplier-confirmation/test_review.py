import unittest
import tempfile
from pathlib import Path
from check import check, ROOT
from review import read_offer, compare, decide


class Test(unittest.TestCase):
    def setUp(self):
        self.data = (ROOT/'messages/offer.eml').read_bytes()
        self.a = read_offer(self.data)
        self.b = read_offer((ROOT/'messages/correction.eml').read_bytes())

    def test_source(self):
        with self.assertRaisesRegex(ValueError,'source'):
            read_offer(self.data.replace(b'orders@',b'other@'))

    def test_unsafe(self):
        for x in (b'Cancelled',b'Sent in cases',b'Dispatch instead',self.data):
            with self.assertRaisesRegex(ValueError,'format'):
                read_offer(self.data+x)

    def test_dispatch(self):
        with self.assertRaisesRegex(ValueError,'dispatch-only'):
            read_offer((ROOT/'messages/dispatch.eml').read_bytes())

    def test_mismatch(self):
        for key in ('po','currency','unit','item'):
            with self.assertRaisesRegex(ValueError,key):
                compare(dict(self.a,**{key:'OTHER'}),self.a)
        with self.assertRaisesRegex(ValueError,'quantity'):
            compare(dict(self.a,plan=(('2027-01-08',4),)),self.a)

    def test_day(self):
        with self.assertRaises(ValueError):
            read_offer(self.data.replace(b'01-15',b'01-01'))

    def test_plan(self):
        self.assertEqual(compare(self.a,self.b),(0,2))
        self.assertEqual(compare(self.b,self.a),(0,0))

    def test_review(self):
        self.assertEqual(decide(self.b,self.b,0,self.a,self.a),'await-buyer')
        self.assertEqual(decide(self.a,self.b,1,self.a,self.a),'changed-offer')
        self.assertEqual(decide(self.b,self.b,1,self.a,self.a),'changed-offer')
        self.assertEqual(decide(self.b,dict(self.b,price=7),2,self.a,self.a),'changed-offer')
        self.assertEqual(decide(self.b,self.b,2,self.a,self.b),'changed-order')
        self.assertEqual(decide(self.b,self.b,2,self.a,self.a),'apply')

    def test_original(self):
        self.assertIn('0 received',check(ROOT))

    def test_replay(self):
        for file,before,after in [('actions','changed-offer','apply'),('actions','123.00','120.00'),
                                  ('lines','01-15,assigned','01-08,assigned'),
                                  ('lines','10.50','10.00'),('lines',',0,8,',',8,8,')]:
            with tempfile.TemporaryDirectory() as d:
                for n in ('actions','lines'):
                    text = (ROOT/(n+'.csv')).read_text()
                    (Path(d)/(n+'.csv')).write_text(text.replace(before,after) if n == file else text)
                with self.assertRaises(ValueError):
                    check(Path(d))


if __name__=='__main__':
    unittest.main()
