"""For run.sh's disposable, local Odoo 19 Community database only."""
import csv
import sys
from datetime import datetime
from pathlib import Path
from decimal import Decimal
from collections import Counter
sys.path.insert(0, str(Path.cwd()))
from review import read_offer, compare, decide


def require(ok):
    if not ok:
        raise RuntimeError('Unexpected fixture state. Check the local lab.')


def save(db):
    db.flush_all()
    db.cr.commit()
    db.invalidate_all()


def snapshot(order):
    ls = order.order_line.sorted('id')
    require(order.state == 'purchase' and len(ls) == 3)
    require([line.product_qty for line in ls] == [8, 2, 2])
    require(all(line.product_id.default_code == 'BX-24' and
                line.product_uom_id == order.env.ref('uom.product_uom_unit') and
                not line.qty_received and not line.discount for line in ls))
    require(len(set(ls.mapped('price_unit'))) == 1)
    schedule = Counter()
    for line in ls:
        schedule[line.date_planned.date().isoformat()] += int(line.product_qty)
    return dict(po=order.name, item='BX-24', unit='EA', currency=order.currency_id.name,
                price=Decimal(str(ls[0].price_unit)), plan=tuple(sorted(schedule.items())))


def lab(db):
    db.cr.execute("SELECT current_database(),current_user,inet_server_addr(),current_setting('listen_addresses')")
    require(db.cr.fetchone() == ('emble_inbox','emble_lab',None,''))
    require(not db['purchase.order'].search_count([]))
    vendor = db['res.partner'].create({'name': 'Fictional supplier'})
    item = db['product.product'].create(dict(name='Lab part',default_code='BX-24',is_storable=True))
    po = db['purchase.order'].create(dict(partner_id=vendor.id,date_order=datetime(2027,1,4,9),
        order_line=[(0,0,dict(product_id=item.id,product_qty=n,date_planned=datetime(2027,1,8,9),
                              price_unit=10)) for n in (8,2,2)]))
    po.button_confirm()
    save(db)
    require(po.name == 'P00001' and po.currency_id.name == 'USD')
    with open('actions.csv','w',newline='') as out:
        log = csv.writer(out,lineterminator='\n')
        log.writerow('step,message,buyer_rev,decision,delta_usd,build_short,saved_usd,due_by_build,received'.split(','))
        def record(message, approval, outcome, delta='', short=''):
            save(db)
            state = snapshot(po)
            units = sum(n for d,n in state['plan'] if d <= '2027-01-11')
            log.writerow([step,message,approval or '',outcome,delta,short,
                          format(state['price']*12,'.2f'),units,0])

        def read(name):
            return read_offer(Path('messages', name+'.eml').read_bytes())

        step = 0
        record('',0,'requested')
        for step, name in enumerate(('dispatch','case'),1):
            try:
                compare(read(name),snapshot(po))
            except ValueError as error:
                record(name,0,'hold-'+str(error))
            else:
                raise RuntimeError('Expected a hold')
        for step, (name, approval) in enumerate((('offer',0),('correction',1),
                                                  ('correction',2),('correction',2),
                                                  ('correction',2)),3):
            seen = snapshot(po)
            current = read(name)
            shown = read('offer') if step == 4 else current
            delta, short = compare(current,seen)
            if step == 5:
                # A buyer negotiates a new unit cost after the preview.
                po.order_line.write({'price_unit':10.25})
                save(db)
            now = snapshot(po)
            decision = decide(shown,current,approval,seen,now)
            if decision == 'apply' and now['price'] == current['price'] and now['plan'] == current['plan']:
                decision = 'unchanged'
            if decision == 'apply':
                first,last = current['plan']
                require((first[1],last[1]) == (10,2))
                for line, day in zip(po.order_line.sorted('id'),(first[0],first[0],last[0])):
                    line.write(dict(date_planned=day+' 09:00:00',price_unit=float(current['price'])))
                after = snapshot(po)
                require(all(after[k] == current[k] for k in after))
            record(name,approval,decision,format(delta,'.2f'),short)
    require(not db['mail.mail'].search_count([]))


lab(env(context={**env.context, 'tracking_disable':True, 'mail_create_nolog':True,
                 'mail_create_nosubscribe':True,'mail_notify_force_send':False}))
