'use strict';

const { sets, convert, forDisplay, totals, availablePlates, load } = Calculator;
const byId = id => document.getElementById(id);
const storageKey = 'barLoaderPro_v3';
const unitLabel = unit => unit === 'lbs' ? 'lb' : 'kg';
const format = n => String(Number(n.toFixed(2)));
const countFor = (list, w) => list.filter(p => p === w).length;
const clampStock = n => Math.max(0, Math.min(999, Math.trunc(n)));
const historyLoads = [];
const target = byId('target-weight-input');
const note = byId('calc-note');
const settings = byId('settings-modal');
const customDialog = byId('custom-bar-modal');

function readState() {
    let saved;
    try {
        saved = JSON.parse(localStorage.getItem(storageKey));
    } catch (err) {
        console.warn('Could not read previous settings', err);
    }
    saved ??= {};
    // Before v3 the display unit also determined the equipment and inventory keys.
    const plateType = saved.plateType === 'olympic' || (!saved.plateType && saved.unit === 'kg')
        ? 'olympic' : 'standard';
    const set = sets[plateType];
    const inventory = {};
    for (const [key, config] of Object.entries(sets)) {
        inventory[key] = {};
        const stock = saved.inventory?.[key] ?? saved.inventory?.[config.unit];
        for (const w of config.weights) {
            inventory[key][w] = Number.isFinite(stock?.[w]) ? clampStock(stock[w]) : 99;
        }
    }
    const customBars = Array.isArray(saved.customBars) ? saved.customBars.filter(b =>
        typeof b?.id === 'string' && b.id.startsWith('custom-') &&
        typeof b.name === 'string' && b.name.trim() &&
        Number.isFinite(b.weight) && b.weight > 0 && b.weight <= 1000 &&
        ['kg', 'lbs'].includes(b.unit)
    ) : [];
    const bar = typeof saved.bar === 'string' &&
        (Object.hasOwn(set.bars, saved.bar) || customBars.some(b => b.id === saved.bar)) ? saved.bar : 'men';
    const plates = Array.isArray(saved.plates) ? saved.plates : [];
    return {
        plateType, inventory, customBars, bar,
        plates: availablePlates(plates, set, inventory[plateType]),
        displayUnit: ['lbs', 'kg'].includes(saved.displayUnit) ? saved.displayUnit : set.unit,
        highPrecision: saved.highPrecision === true,
        theme: ['dark', 'light'].includes(saved.theme) ? saved.theme :
            (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    };
}

const state = readState();
const equipment = () => sets[state.plateType];
const stock = () => state.inventory[state.plateType];
const display = () => unitLabel(state.displayUnit);
const show = (w, unit) => forDisplay(w, unit, state.displayUnit, state.highPrecision);
const currentBar = () => state.customBars.find(b => b.id === state.bar) ??
    { weight: equipment().bars[state.bar], unit: equipment().unit };

function save() {
    try {
        localStorage.setItem(storageKey, JSON.stringify(state));
    } catch (err) {
        console.warn('Could not save settings', err);
    }
}

function markSwitch(id, value) {
    for (const button of byId(id).children) {
        button.setAttribute('aria-pressed', button.dataset.value === value);
    }
}

function onSwitch(id, change) {
    for (const button of byId(id).children) {
        button.onclick = () => {
            const value = button.dataset.value;
            markSwitch(id, value);
            change(value);
        };
    }
}

// Representative iron plate profiles in mm, keyed by the weight stamped on the plate.
const profiles = {
    standard: {
        45:  { color: 'red',    diameter: 450, thickness: 50 },
        35:  { color: 'blue',   diameter: 360, thickness: 35 },
        25:  { color: 'yellow', diameter: 276, thickness: 35 },
        15:  { color: 'black',  diameter: 250, thickness: 30 },
        10:  { color: 'green',  diameter: 229, thickness: 20 },
        5:   { color: 'white',  diameter: 190, thickness: 15 },
        2.5: { color: 'gray',   diameter: 160, thickness: 12 }
    },
    olympic: {
        25:   { color: 'red',    diameter: 450, thickness: 27 },
        20:   { color: 'blue',   diameter: 450, thickness: 22 },
        15:   { color: 'yellow', diameter: 400, thickness: 18 },
        10:   { color: 'green',  diameter: 325, thickness: 15 },
        5:    { color: 'white',  diameter: 228, thickness: 21 },
        2.5:  { color: 'black',  diameter: 190, thickness: 15 },
        1.25: { color: 'gray',   diameter: 160, thickness: 12 }
    }
};

// A slight view from the sleeve end shows the machined edge and face of each disc.
function drawDisc({ color, diameter, thickness }, x) {
    const r = diameter / 2;
    const depth = r * 0.18;
    const outline = `M0 ${-r}h${thickness}a${depth} ${r} 0 0 1 0 ${diameter}h${-thickness}a${depth} ${r} 0 0 1 0 ${-diameter}Z`;
    return `<g class="${color}" transform="translate(${x} 0)" fill="var(--plate)">
        <path d="${outline}" stroke="var(--edge)" stroke-width="4"/>
        <path d="${outline}" fill="url(#rubber)"/>
        <g transform="translate(${thickness} 0) scale(.18 1)">
            <circle r="${r}" stroke="var(--edge)" stroke-width="2" vector-effect="non-scaling-stroke"/>
            <circle r="${r - 12}" fill="#000" fill-opacity=".12" stroke="#fff" stroke-opacity=".35" stroke-width="5"/>
            <circle r="39" fill="url(#steel)" stroke="#0005" stroke-width="4"/>
        </g>
    </g>`;
}

function renderSleeve() {
    const { weights, unit } = equipment();
    const groups = weights.map(w => ({
        w, count: countFor(state.plates, w), ...profiles[state.plateType][w]
    })).filter(group => group.count);

    const recipe = byId('recipe');
    recipe.replaceChildren();
    if (!groups.length) recipe.textContent = 'No plates';
    for (const { w, count, color } of groups) {
        const item = document.createElement('span');
        item.className = color;
        item.textContent = count > 1 ? `${count} × ${w}` : String(w);
        recipe.append(item);
    }
    if (groups.length) recipe.append(unitLabel(unit));

    const women = state.bar === 'women';
    const length = women ? 320 : 415;
    byId('shaft').setAttribute('transform', `scale(1 ${women ? 25 / 28 : 1})`);
    byId('end-cap').setAttribute('transform', `translate(${length} 0)`);

    // Keep normal stacks at true scale. For loads longer than the sleeve,
    // show one disc per size and leave exact counts in the per-side key.
    const compact = groups.reduce((sum, g) => sum + g.count * g.thickness, 0) > length;
    let x = 0;
    const svg = [];
    for (const group of groups) {
        for (let i = 0; i < (compact ? 1 : group.count); i++) {
            svg.push(drawDisc(group, x));
            x += group.thickness;
        }
    }
    byId('sleeve').setAttribute('x', x);
    byId('sleeve').setAttribute('width', length - x);
    byId('plate-group').innerHTML = svg.join('');
}

function changeLoad(plates) {
    if (plates.join() !== state.plates.join()) {
        historyLoads.push(state.plates);
        if (historyLoads.length > 20) historyLoads.shift();
        state.plates = plates;
    }
    return render();
}

function plateButtons() {
    const { weights, unit } = equipment();
    const grid = byId('controls-grid');
    const clear = byId('clear-btn');
    grid.replaceChildren(clear);
    byId('plates-label').textContent = `Plate pairs · ${unitLabel(unit)}`;
    weights.forEach(w => {
        const pair = document.createElement('div');
        pair.className = 'pair ' + profiles[state.plateType][w].color;
        const add = document.createElement('button');
        const remove = document.createElement('button');
        add.className = 'plate-btn';
        add.dataset.weight = w;
        add.textContent = w;
        const description = `pair of ${w} ${unitLabel(unit)} plates`;
        add.setAttribute('aria-label', 'Add ' + description);
        remove.setAttribute('aria-label', 'Remove ' + description);
        remove.className = 'remove-btn';
        remove.textContent = '−';
        if (unit !== state.displayUnit) {
            const converted = document.createElement('small');
            converted.textContent = `≈${show(w, unit)} ${display()}`;
            add.append(converted);
        }
        add.onclick = () => {
            if (countFor(state.plates, w) < Math.floor(stock()[w] / 2)) {
                changeLoad([...state.plates, w].sort((a, b) => b - a));
            }
        };
        remove.onclick = () => {
            const next = state.plates.slice();
            const index = next.indexOf(w);
            if (index >= 0) {
                next.splice(index, 1);
                changeLoad(next);
            }
        };
        pair.append(add, remove);
        grid.insertBefore(pair, clear);
    });
}

function render(rebuild = false) {
    note.textContent = '';
    const { unit } = equipment();
    const bar = currentBar();
    const result = totals(state.plates, unit, bar, state.displayUnit, state.highPrecision);
    const label = display();
    const converted = (bar.unit !== state.displayUnit && bar.weight > 0) ||
        (unit !== state.displayUnit && state.plates.length > 0);
    byId('total-weight').textContent = format(result.total);
    byId('total-heading').textContent = converted ? 'Approx. total' : 'Total weight';
    byId('unit-label').textContent = label;
    byId('target-unit').textContent = '(' + label + ')';
    byId('side-weight').textContent = format(result.side) + ' ' + label;
    byId('bar-type-label').textContent = bar.weight ?
        `${bar.name || 'Bar'} · ${format(show(bar.weight, bar.unit))} ${label}` : 'No bar';
    byId('added').textContent = `+ ${format(result.added)} ${label} in plates`;
    byId('undo-btn').disabled = !historyLoads.length;
    byId('clear-btn').disabled = !state.plates.length;
    markSwitch('display', state.displayUnit);
    if (rebuild) plateButtons();
    for (const button of document.querySelectorAll('.plate-btn')) {
        const w = Number(button.dataset.weight);
        const count = countFor(state.plates, w);
        button.disabled = count >= Math.floor(stock()[w] / 2);
        button.nextElementSibling.disabled = count === 0;
    }
    renderSleeve();
    save();
    return result;
}

onSwitch('display', value => {
    if (state.displayUnit === value) return;
    state.displayUnit = value;
    target.value = '';
    render(true);
});

byId('clear-btn').onclick = () => changeLoad([]);
byId('undo-btn').onclick = () => {
    if (historyLoads.length) state.plates = historyLoads.pop();
    render();
};
target.oninput = () => { note.textContent = ''; };
target.onfocus = () => target.select();

byId('target-form').onsubmit = event => {
    event.preventDefault();
    const weight = target.valueAsNumber;
    if (!Number.isFinite(weight) || weight < 0) {
        note.textContent = 'Enter a weight of zero or more.';
        target.focus();
        return;
    }
    const bar = currentBar();
    const plates = load(weight, state.displayUnit, bar, equipment(), stock());
    if (!plates) {
        const minimum = convert(bar.weight, bar.unit, state.displayUnit);
        note.textContent = `Below bar weight. Enter at least ${format(Math.ceil(minimum * 100 - 1e-9) / 100)} ${display()} or choose a lighter bar.`;
        return;
    }
    target.blur();
    const { total } = changeLoad(plates);
    const actual = convert(bar.weight, bar.unit, state.displayUnit) +
        convert(2 * plates.reduce((a, b) => a + b, 0), equipment().unit, state.displayUnit);
    if (total > weight + 1e-9) {
        note.textContent = `Loaded ${format(actual)} ${display()} before display rounding.`;
    } else if (weight - total >= 0.005) {
        const approx = Math.abs(total - actual) > 1e-9 ? 'about ' : '';
        note.textContent = `Closest load under target · ${approx}${format(weight - total)} ${display()} short.`;
    }
};

function renderBars() {
    const list = byId('bars');
    list.replaceChildren();
    const { unit, bars } = equipment();
    const names = { men: "Men’s bar", women: "Women’s bar", zero: 'No bar' };
    const builtIn = Object.entries(bars).map(([id, weight]) => ({ id, name: names[id], weight, unit }));
    for (const bar of [...builtIn, ...state.customBars]) {
        const row = document.createElement('div');
        row.className = 'row';
        const select = document.createElement('button');
        select.textContent = `${bar.name} · ${format(bar.weight)} ${unitLabel(bar.unit)}`;
        select.setAttribute('aria-pressed', state.bar === bar.id);
        select.onclick = () => {
            state.bar = bar.id;
            for (const option of list.querySelectorAll('[aria-pressed]')) {
                option.setAttribute('aria-pressed', option === select);
            }
            render();
        };
        row.append(select);
        if (bar.id.startsWith('custom-')) {
            const remove = document.createElement('button');
            remove.textContent = 'Delete';
            remove.setAttribute('aria-label', 'Delete ' + bar.name);
            remove.onclick = () => {
                if (!confirm('Delete ' + bar.name + '?')) return;
                state.customBars = state.customBars.filter(b => b.id !== bar.id);
                if (state.bar === bar.id) state.bar = 'men';
                renderBars();
                render();
            };
            row.append(remove);
        }
        list.append(row);
    }
}

function renderInventory() {
    const list = byId('inventory-list');
    list.replaceChildren();
    for (const w of equipment().weights) {
        const label = document.createElement('label');
        label.textContent = w + ' ' + unitLabel(equipment().unit);
        const input = document.createElement('input');
        input.type = 'number';
        input.inputMode = 'numeric';
        input.min = 0;
        input.max = 999;
        input.value = stock()[w];
        input.onfocus = () => input.select();
        input.onchange = () => {
            if (Number.isFinite(input.valueAsNumber)) stock()[w] = clampStock(input.valueAsNumber);
            input.value = stock()[w];
            historyLoads.length = 0;
            const before = state.plates.length;
            state.plates = availablePlates(state.plates, equipment(), stock());
            render();
            if (state.plates.length < before) note.textContent = 'Removed pairs that exceeded your inventory.';
        };
        label.append(input);
        list.append(label);
    }
}

onSwitch('equipment', value => {
    if (value === state.plateType) return;
    historyLoads.length = 0;
    state.plateType = value;
    state.displayUnit = equipment().unit;
    state.plates = [];
    target.value = '';
    renderInventory();
    renderBars();
    render(true);
});

function setTheme(value) {
    state.theme = value;
    document.documentElement.dataset.theme = value;
    document.querySelector('meta[name="theme-color"]').content = value === 'dark' ? '#111514' : '#f3f5f4';
}
onSwitch('theme', value => { setTheme(value); save(); });
byId('precision').onchange = event => {
    state.highPrecision = event.target.checked;
    render(true);
};

// Each dialog adds one history entry so Back dismisses just the top layer.
function openDialog(dialog) {
    dialog.showModal();
    dialog.scrollTop = 0;
    history.pushState({ dialog: dialog.id }, '');
}
for (const dialog of [settings, customDialog]) {
    dialog.querySelectorAll('.close').forEach(button => button.onclick = () => dialog.close());
    dialog.onclose = () => {
        if (history.state?.dialog === dialog.id) history.back();
    };
}
window.onpopstate = event => {
    if (event.state?.dialog !== customDialog.id) customDialog.close();
    if (!event.state?.dialog) settings.close();
};

byId('settings-btn').onclick = () => {
    markSwitch('equipment', state.plateType);
    markSwitch('theme', state.theme);
    byId('precision').checked = state.highPrecision;
    renderBars();
    renderInventory();
    openDialog(settings);
};

let customUnit;
const customName = byId('custom-name');
customName.oninput = () => customName.setCustomValidity('');
onSwitch('custom-unit', value => { customUnit = value; });
byId('add-custom-bar-btn').onclick = () => {
    byId('custom-form').reset();
    customName.setCustomValidity('');
    customUnit = state.displayUnit;
    markSwitch('custom-unit', customUnit);
    openDialog(customDialog);
};

byId('custom-form').onsubmit = event => {
    event.preventDefault();
    const name = customName.value.trim();
    if (!name || state.customBars.some(b => b.name.toLowerCase() === name.toLowerCase())) {
        customName.setCustomValidity('Enter a unique bar name.');
        customName.reportValidity();
        return;
    }
    state.bar = 'custom-' + Date.now();
    state.customBars.push({ id: state.bar, name, weight: byId('custom-weight').valueAsNumber, unit: customUnit });
    renderBars();
    render();
    customDialog.close();
};

setTheme(state.theme);
render(true);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const wasControlled = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (wasControlled && !refreshing) {
            refreshing = true;
            location.reload();
        }
    });
    navigator.serviceWorker.register('./sw.js').then(registration => {
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                registration.update().catch(() => { /* Offline. Keep using the installed version. */ });
            }
        });
    }).catch(err => console.warn('Offline mode unavailable', err));
}
