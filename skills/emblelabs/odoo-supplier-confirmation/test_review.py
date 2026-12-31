import unittest
import tempfile
from pathlib import Path
import os
import csv
from check import check, ROOT, SAFE_OPEN, MAX_BYTES, read_file, open_folder
from review import read_offer, compare, decide


class Test(unittest.TestCase):
    def setUp(self):
        self.data = self.message('offer.eml')
        self.a = read_offer(self.data)
        self.b = read_offer(self.message('correction.eml'))

    def message(self, name):
        folder = ROOT / 'messages'
        with open_folder(folder) as fd:
            return read_file(folder, fd, name)

    def test_source(self):
        with self.assertRaisesRegex(ValueError,'source'):
            read_offer(self.data.replace(b'orders@',b'other@'))

    def test_unsafe(self):
        for x in (b'Cancelled',b'Sent in cases',b'Dispatch instead',self.data):
            with self.assertRaisesRegex(ValueError,'format'):
                read_offer(self.data+x)

    def test_dispatch(self):
        with self.assertRaisesRegex(ValueError,'dispatch-only'):
            read_offer(self.message('dispatch.eml'))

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

@unittest.skipUnless(SAFE_OPEN, 'Optional replay requires directory descriptors')
class ExportChecks(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.folder = self.root / 'run'
        self.folder.mkdir()
        with open_folder(ROOT) as fd:
            for name in ('actions.csv', 'lines.csv'):
                (self.folder / name).write_bytes(read_file(ROOT, fd, name))

    def test_second_export(self):
        self.assertEqual(check(self.folder), check(ROOT))

    def test_non_regular(self):
        alias = self.root / 'alias'
        alias.symlink_to(self.folder, target_is_directory=True)
        with self.assertRaises(ValueError):
            check(alias)
        for name in ('actions.csv', 'lines.csv'):
            path = self.folder / name
            original = self.root / name
            path.rename(original)
            path.symlink_to(original)
            with self.assertRaises(ValueError):
                check(self.folder)
            path.unlink()
            path.mkdir()
            with self.assertRaises(ValueError):
                check(self.folder)
            path.rmdir()
            os.mkfifo(path)
            with self.assertRaises(ValueError):
                check(self.folder)
            path.unlink()
            original.rename(path)

    def test_tables(self):
        for name in ('actions.csv', 'lines.csv'):
            path = self.folder / name
            with open_folder(ROOT) as fd:
                data = read_file(ROOT, fd, name)
            rows = data.splitlines(keepends=True)
            for bad in (b'', b'X' * (MAX_BYTES + 1), b'\xff', b'wrong,header\n',
                        b''.join(rows[:-1]), data + rows[-1], data + b'\n', data + b',',
                        rows[0] + b'"unterminated', data.replace(b',0,', b',,0,', 1)):
                with self.subTest(name=name, size=len(bad)):
                    path.write_bytes(bad)
                    with self.assertRaises((ValueError, csv.Error)):
                        check(self.folder)
            path.write_bytes(data)

    def test_distinct_line_ids(self):
        with open_folder(ROOT) as fd:
            data = read_file(ROOT, fd, 'lines.csv')
        for bad in (b'0', b'01', b'2', b'+1', '²'.encode()):
            (self.folder / 'lines.csv').write_bytes(data.replace(b'P00001,1,', b'P00001,'+bad+b','))
            with self.assertRaises(ValueError):
                check(self.folder)

    def test_replay(self):
        for file,before,after in [('actions','changed-offer','apply'),('actions','123.00','120.00'),
                                  ('lines','01-15,assigned','01-08,assigned'),
                                  ('lines','10.50','10.00'),('lines',',0,8,',',8,8,')]:
            name = file + '.csv'
            with open_folder(ROOT) as fd:
                text = read_file(ROOT, fd, name).decode()
            path = self.folder / name
            path.write_text(text.replace(before, after))
            with self.assertRaises(ValueError):
                check(self.folder)
            path.write_text(text)


if __name__=='__main__':
    unittest.main()
