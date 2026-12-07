// "Open shift" drawer: template, cashier, float and attendant per nozzle (pre-filled from the roster).
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { dec } from '../../core/format.js';
import { today } from '../../core/time.js';
import { navigate } from '../../core/router.js';
import { button, fuelChip, badge } from '../../components/ui.js';
import { form } from '../../components/form.js';
import { openDrawer, toast } from '../../components/overlay.js';
import { activeNozzles, nozzleLabel, productOfNozzle, forecourtStaff, cashiers, activeEmployees, productById } from '../../services/station.js';
import { openShift, openShifts, shiftTemplates } from '../../services/shift.js';

const defaultTemplate = () => {
  const hr = new Date().getHours();
  return hr >= 6 && hr < 14 ? 'Morning' : hr >= 14 && hr < 22 ? 'Evening' : 'Night';
};

// Roster posts map attendants to dispensers: "Nozzles D1–D2" → D1, D2.
function rosterPlan(date, template) {
  const rows = db.filter('rosters', (r) => r.date === date && r.template === template);
  const byPost = Object.fromEntries(rows.map((r) => [r.post, r.employeeId]));
  const forNozzle = (n) => {
    const code = db.get('dispensers', n.dispenserId)?.code;
    return ['D1', 'D2'].includes(code) ? byPost['Nozzles D1–D2'] || byPost['Nozzles D3–D4'] : byPost['Nozzles D3–D4'] || byPost['Nozzles D1–D2'];
  };
  return { forNozzle, cashier: byPost['Shop counter'] || '' };
}

export function openShiftDrawer() {
  const busy = new Set(openShifts().flatMap((s) => s.readings.map((r) => r.nozzleId)));
  const nozzles = activeNozzles().filter((n) => !busy.has(n.id));
  const staff = [...forecourtStaff(), ...cashiers()].filter((e, i, a) => a.findIndex((x) => x.id === e.id) === i);
  const f = form({
    fields: [
      { key: 'date', label: 'Business date', type: 'date', required: true },
      { key: 'template', label: 'Shift', type: 'select', required: true, options: shiftTemplates().map((t) => ({ value: t.name, label: `${t.name} (${t.start}–${t.end})` })) },
      { key: 'cashierId', label: 'Shop cashier', type: 'select', options: activeEmployees().map((e) => ({ value: e.id, label: `${e.name}, ${e.designation}` })) },
      { key: 'openingFloat', label: 'Opening cash float', type: 'money', min: 0 },
    ],
    values: { date: today(), template: defaultTemplate(), openingFloat: 200 },
    onChange: () => drawAssignments(),
  });
  const assignHost = h('div');
  const selects = {};

  function drawAssignments() {
    const { date, template } = f.getValues();
    const plan = rosterPlan(date, template);
    const cashierSel = f.el.querySelector('[name="cashierId"]');
    if (!cashierSel.dataset.touched) cashierSel.value = plan.cashier || '';
    cashierSel.onchange = () => { cashierSel.dataset.touched = '1'; };
    assignHost.replaceChildren(nozzles.length ? h('table', { class: 'table' },
      h('thead', h('tr', h('th', 'Nozzle'), h('th', 'Product'), h('th', { class: 'num' }, 'Opening meter'), h('th', 'Attendant'))),
      h('tbody', nozzles.map((n) => {
        const sel = h('select', { class: 'select', 'aria-label': `Attendant for ${nozzleLabel(n)}` },
          h('option', { value: '' }, '— not in use —'),
          staff.map((e) => h('option', { value: e.id, selected: e.id === plan.forNozzle(n) }, e.name)));
        selects[n.id] = sel;
        return h('tr', h('td', { class: 'strong' }, nozzleLabel(n)), h('td', fuelChip(productById(productOfNozzle(n)?.id))), h('td', { class: 'num' }, dec(n.totaliser)), h('td', sel));
      })))
      : h('p', { class: 'muted' }, 'All nozzles are already in an open shift. Close the current shift first.'));
  }

  const submit = () => {
    const vals = f.validate();
    if (!vals) return;
    const assignments = nozzles.map((n) => ({ nozzleId: n.id, attendantId: selects[n.id]?.value })).filter((a) => a.attendantId);
    if (!assignments.length) return toast('Assign at least one nozzle', 'warning');
    try {
      const shift = openShift({ ...vals, openingFloat: vals.openingFloat || 0, assignments });
      toast(`Shift ${shift.number} opened, prices locked`);
      drawer.close();
      navigate(`/shifts/${shift.id}`);
    } catch (err) { toast(err.message, 'danger'); }
  };

  const drawer = openDrawer({
    title: 'Open shift', sub: 'Attendants are pre-filled from today’s roster. Opening meters come from the last closing.', wide: true,
    body: h('div', { class: 'stack' }, f.el,
      h('div', { class: 'row between' }, h('h3', 'Nozzle assignment'), busy.size ? badge(`${busy.size} nozzles busy in another shift`, 'warning') : null),
      assignHost),
    actions: [button({ label: 'Cancel', onClick: () => drawer.close() }), button({ label: 'Open shift', icon: 'play', variant: 'primary', onClick: submit })],
  });
  drawAssignments();
}
