// Drawers for recording a dip and receiving a fuel delivery, with live calculations.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { litres, money } from '../../core/format.js';
import { button, badge, statList } from '../../components/ui.js';
import { form } from '../../components/form.js';
import { openDrawer, toast } from '../../components/overlay.js';
import { dipToLitres, round2 } from '../../services/calc.js';
import { recordDip, recordReceipt, tankStock } from '../../services/tank.js';
import { activeTanks, productName } from '../../services/station.js';

const tankOptions = () => activeTanks().map((t) => ({ value: t.id, label: `${t.code} · ${productName(t.productId)}` }));

export function openDipDrawer(onDone, tankId = '') {
  const preview = h('div');
  const f = form({
    fields: [
      { key: 'tankId', label: 'Tank', type: 'select', required: true, options: tankOptions(), span: 2 },
      { key: 'dipMm', label: 'Dip reading (mm)', type: 'number', min: 0, required: true },
      { key: 'waterMm', label: 'Water (mm)', type: 'number', min: 0 },
      { key: 'note', label: 'Note', span: 2 },
    ],
    values: { tankId: tankId || activeTanks()[0]?.id, waterMm: 0 },
    onChange: () => drawPreview(),
  });
  function drawPreview() {
    const v = f.getValues();
    const tank = db.get('tanks', v.tankId);
    if (!tank) return preview.replaceChildren();
    const l = v.dipMm ? dipToLitres(tank.calibration, v.dipMm) : null;
    const book = tankStock(tank);
    preview.replaceChildren(statList([
      { label: 'Tank diameter', value: `${tank.diameterMm || tank.calibration.at(-1).mm} mm` },
      { label: 'Book stock now', value: litres(book) },
      { label: 'Volume from dip', value: l === null ? '—' : litres(l), total: true },
      l !== null && { label: 'Difference vs book', value: litres(l - book), tone: Math.abs(l - book) > book * 0.01 ? 'neg' : '' },
    ]));
  }
  const save = () => {
    const v = f.validate();
    if (!v) return;
    try {
      const d = recordDip({ ...v, waterMm: v.waterMm || 0 });
      toast(`Dip recorded: ${litres(d.litres)}`);
      drawer.close();
      onDone?.();
    } catch (err) { toast(err.message, 'danger'); }
  };
  const drawer = openDrawer({
    title: 'Record dip', sub: 'Litres are computed from the tank calibration chart.',
    body: h('div', { class: 'stack' }, f.el, preview),
    actions: [button({ label: 'Cancel', onClick: () => drawer.close() }), button({ label: 'Save dip', variant: 'primary', icon: 'check', onClick: save })],
  });
  drawPreview();
}

export function openReceiptDrawer(onDone, tankId = '') {
  const preview = h('div');
  const supplier = db.all('suppliers')[0];
  const firstTank = db.get('tanks', tankId) || activeTanks()[0];
  const f = form({
    fields: [
      { key: 'tankId', label: 'Tank', type: 'select', required: true, options: tankOptions() },
      { key: 'supplierId', label: 'Supplier', type: 'select', required: true, ref: 'suppliers' },
      { key: 'invoiceNo', label: 'Supplier invoice no.', required: true },
      { key: 'tankerNo', label: 'Tanker no.', required: true },
      { key: 'invoicedLitres', label: 'Invoiced litres', type: 'number', min: 1, required: true },
      { key: 'costPerLitre', label: 'Cost per litre', type: 'money', min: 0, required: true },
      { key: 'dipBeforeMm', label: 'Dip before (mm)', type: 'number', min: 0, required: true },
      { key: 'dipAfterMm', label: 'Dip after (mm)', type: 'number', min: 0, required: true },
      { key: 'salesDuring', label: 'Litres sold during decanting', type: 'number', min: 0 },
      { key: 'density', label: 'Density (kg/L)', type: 'number', min: 0, step: 0.001 },
    ],
    values: { tankId: firstTank?.id, supplierId: supplier?.id, tankerNo: 'TK-4471', salesDuring: 0, costPerLitre: db.get('products', firstTank?.productId)?.cost },
    onChange: () => drawPreview(),
  });
  function drawPreview() {
    const v = f.getValues();
    const tank = db.get('tanks', v.tankId);
    if (!tank || v.dipBeforeMm === null || v.dipAfterMm === null) return preview.replaceChildren(h('p', { class: 'muted small' }, 'Enter dips before and after decanting to see received volume and shortage.'));
    const received = round2(dipToLitres(tank.calibration, v.dipAfterMm) - dipToLitres(tank.calibration, v.dipBeforeMm) + (v.salesDuring || 0));
    const short = round2((v.invoicedLitres || 0) - received);
    const after = dipToLitres(tank.calibration, v.dipAfterMm);
    preview.replaceChildren(statList([
      { label: 'Before', value: litres(dipToLitres(tank.calibration, v.dipBeforeMm)) },
      { label: 'After', value: litres(after) },
      { label: 'Received', value: litres(received), total: true },
      { label: 'Shortage vs invoice', value: h('span', {}, litres(short), ' ', short > (v.invoicedLitres || 0) * 0.0025 ? badge('Claim', 'danger') : badge('Within tolerance', 'success')) },
      after > tank.capacity * (tank.safeFillPct / 100) && { label: 'Warning', value: 'Above safe fill level', tone: 'neg' },
      { label: 'Bill amount', value: money((v.invoicedLitres || 0) * (v.costPerLitre || 0)) },
    ]));
  }
  const save = () => {
    const v = f.validate();
    if (!v) return;
    if (v.dipAfterMm <= v.dipBeforeMm) return toast('Dip after must be higher than dip before', 'warning');
    try {
      const r = recordReceipt({ ...v, salesDuring: v.salesDuring || 0 });
      toast(`${r.number} received: ${litres(r.receivedLitres)}${r.shortage > 0 ? ` · short ${litres(r.shortage)}` : ''}`);
      drawer.close();
      onDone?.();
    } catch (err) { toast(err.message, 'danger'); }
  };
  const drawer = openDrawer({
    title: 'Receive fuel delivery', sub: 'Records the receipt, updates average cost and creates the supplier bill.', wide: true,
    body: h('div', { class: 'stack' }, f.el, preview),
    actions: [button({ label: 'Cancel', onClick: () => drawer.close() }), button({ label: 'Save delivery', variant: 'primary', icon: 'truck', onClick: save })],
  });
  drawPreview();
}
