// Point of Sale: fuel and shop tabs on the current open shift.
import { h } from '../../core/dom.js';
import { can, currentUser } from '../../core/auth.js';
import { time } from '../../core/format.js';
import { navigate } from '../../core/router.js';
import { db } from '../../core/db.js';
import { pageHeader, card, tabs, emptyState, button } from '../../components/ui.js';
import { nozzleLabel } from '../../services/station.js';
import { currentShift, staffOf, shiftSales } from '../../services/shift.js';
import { openShiftDrawer } from '../shifts/open-shift.js';
import { fuelTiles, fuelPanel } from './pos-fuel.js';
import { shopGrid, shopPanel } from './pos-shop.js';

// Shop sales go to the logged-in employee if on shift, else the shift cashier.
function shopSeller(shift) {
  const me = currentUser()?.employeeId;
  if (me && staffOf(shift).includes(me)) return me;
  return shift.cashierId || shift.readings[0]?.attendantId;
}

export function render(el) {
  const shift = currentShift();
  if (!shift) {
    el.append(pageHeader({ title: 'Point of sale' }), card({ body: emptyState({
      icon: 'clock', title: 'No open shift', text: 'Sales are recorded against a shift. Open one to start selling.',
      action: can('shifts.manage') ? button({ label: 'Open shift', variant: 'primary', icon: 'play', onClick: () => openShiftDrawer() }) : button({ label: 'View shifts', onClick: () => navigate('/shifts') }),
    }) }));
    return;
  }
  const state = { tab: 'fuel', nozzleId: null, mode: 'amount', value: '', method: 'cash', customerId: '', vehicleId: '', odometer: '', cart: [], search: '', category: 'All', discount: 0, split: false, splits: {} };
  const tabsHost = h('div');
  const left = h('div', { class: 'stack' });
  const right = h('section', { class: 'card pos-side', 'aria-label': 'Ticket' });
  const counter = h('span', { class: 'small muted' });
  const bar = h('div', { class: 'pos-bar' });

  // Phones: the ticket sits below the pumps, so a fixed bar says what is selected and jumps to it.
  function drawBar() {
    const n = state.nozzleId && db.get('nozzles', state.nozzleId);
    const what = state.tab === 'fuel' ? (n ? `${nozzleLabel(n)} selected` : 'Choose a nozzle') : `${state.cart.reduce((a, l) => a + l.qty, 0)} items in cart`;
    bar.replaceChildren(h('span', { class: 'grow strong' }, what),
      button({ label: 'Go to ticket', variant: 'secondary', size: 'sm', onClick: () => right.scrollIntoView({ behavior: 'smooth', block: 'start' }) }));
  }

  function redraw() {
    tabsHost.replaceChildren(tabs({ items: [{ key: 'fuel', label: 'Fuel' }, { key: 'shop', label: 'Shop & lubricants' }], active: state.tab, onChange: (k) => { state.tab = k; redraw(); } }));
    left.replaceChildren(state.tab === 'fuel' ? fuelTiles(shift, state, redraw) : shopGrid(state, redraw));
    right.replaceChildren(h('div', { class: 'card-body' }, state.tab === 'fuel' ? fuelPanel(shift, state, redraw) : shopPanel(shift, state, shopSeller(shift), redraw)));
    counter.replaceChildren(`${shiftSales(shift.id).length} receipts this shift`);
    drawBar();
  }
  el.append(
    pageHeader({
      title: 'Point of sale', desc: `${shift.template} shift ${shift.number}, opened ${time(shift.openedAt)}, prices locked for this shift`,
      actions: [counter, button({ label: 'Sales history', icon: 'receipt', onClick: () => navigate('/sales') })],
    }),
    tabsHost,
    h('div', { class: 'pos-layout' }, left, right),
    bar,
  );
  redraw();
}
