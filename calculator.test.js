const test = require('node:test');
const assert = require('node:assert/strict');
const { load, sets, totals, convert, availablePlates } = require('./calculator.js');

const { standard, olympic } = sets;
const lbBar = { weight: 45, unit: 'lbs' };
const kgBar = { weight: 20, unit: 'kg' };
const stock = (set, n) => Object.fromEntries(set.weights.map(w => [w, n]));
const sum = plates => plates.reduce((a, b) => a + b, 0);

test('standard targets and closest lower load', () => {
    const calculate = target => load(target, 'lbs', lbBar, standard, stock(standard, 99));
    assert.deepEqual(calculate(45), []);
    assert.deepEqual(calculate(225), [45, 45]);
    assert.deepEqual(calculate(229.99), [45, 45]);
    assert.equal(calculate(44.99), null);
    assert.equal(calculate(NaN), null);
});

test('a smaller pair can unlock an exact result when a large plate would leave a gap', () => {
    const inv = { ...stock(standard, 0), 45: 2, 25: 4 };
    assert.deepEqual(load(145, 'lbs', lbBar, standard, inv), [25, 25]);
    assert.deepEqual(load(144, 'lbs', lbBar, standard, inv), [45]);
    assert.equal(inv[25], 4);
});

test('only full pairs count, including after inventory changes', () => {
    const inv = { ...stock(olympic, 1), 1.25: 3 };
    assert.deepEqual(load(100, 'kg', kgBar, olympic, inv), [1.25]);
    assert.deepEqual(availablePlates([1.25, 1.25, 20, 999, null], olympic, inv), [1.25]);
    assert.deepEqual(totals([1.25], 'kg', kgBar, 'kg', false), { total: 22.5, added: 2.5, side: 1.25 });
});

test('total is converted once, independently of rounded components', () => {
    assert.equal(totals([45], 'lbs', lbBar, 'kg', false).total, 61.25);
    assert.equal(totals([45], 'lbs', lbBar, 'kg', true).total, 61.2);
    assert.equal(totals([25, 15], 'kg', kgBar, 'lbs', true).total, 220.5);
    assert.equal(totals([], 'kg', lbBar, 'lbs', false).total, 45);
    assert.equal(totals([25], 'kg', lbBar, 'kg', false).total, 70.5);
    assert.equal(totals([25], 'kg', lbBar, 'kg', true).total, 70.4);
});

test('mixed units and custom bars never round a target up to another pair', () => {
    const inv = stock(standard, 99);
    assert.deepEqual(load(61.2, 'kg', lbBar, standard, inv), [35, 5, 2.5]);
    assert.deepEqual(load(61.25, 'kg', lbBar, standard, inv), [45]);
    assert.deepEqual(load(110, 'kg', kgBar, standard, inv), [45, 45, 5, 2.5]);
    assert.equal(load(44, 'lbs', kgBar, standard, inv), null);
    assert.deepEqual(load(0, 'kg', { weight: 0, unit: 'lbs' }, olympic, stock(olympic, 0)), []);
});

test('allocation is bounded by inventory for very large targets', () => {
    const result = load(1e12, 'lbs', lbBar, standard, stock(standard, 999));
    assert.equal(result.length, 7 * 499);
    assert.equal(sum(result), sum(standard.weights) * 499);
});

// Independent oracle: enumerate every combination once per inventory.
function enumerate(set, inv, i = 0, weight = 0, count = 0, results = new Map()) {
    if (i === set.weights.length) {
        results.set(weight, Math.min(results.get(weight) ?? Infinity, count));
    } else {
        const w = set.weights[i];
        for (let n = 0; 2 * n <= inv[w]; n++) {
            enumerate(set, inv, i + 1, weight + 2 * n * w, count + n, results);
        }
    }
    return results;
}

test('matches brute force across 4,800 targets, inventories, bars and unit combinations', () => {
    for (const set of [standard, olympic]) {
        for (let seed = 0; seed < 12; seed++) {
            const inv = Object.fromEntries(set.weights.map((w, i) => [w, (seed * (2 * i + 1) + i * i) % 9]));
            const options = [...enumerate(set, inv)].sort(([a], [b]) => b - a);
            for (const display of ['kg', 'lbs']) {
                const bar = seed % 2 ? lbBar : kgBar;
                for (let i = 0; i < 100; i++) {
                    const target = i * 3.25;
                    const actual = load(target, display, bar, set, inv);
                    const expected = options.find(([n]) =>
                        convert(n, set.unit, display) + convert(bar.weight, bar.unit, display) <= target + 1e-9);
                    if (!expected) {
                        assert.equal(actual, null);
                        continue;
                    }
                    assert.deepEqual([2 * sum(actual), actual.length], expected);
                    assert.deepEqual(availablePlates(actual, set, inv), actual);
                }
            }
        }
    }
});
