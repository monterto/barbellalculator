// Plate weights are always in the unit stamped on the equipment.
// Only display values get rounded. A target is a physical upper bound.
const Calculator = (() => {
    const kgPerLb = 0.45359237;
    const sets = {
        standard: { unit: 'lbs', bars: { men: 45, women: 33, zero: 0 }, weights: [45, 35, 25, 15, 10, 5, 2.5] },
        olympic: { unit: 'kg', bars: { men: 20, women: 15, zero: 0 }, weights: [25, 20, 15, 10, 5, 2.5, 1.25] }
    };

    function convert(weight, from, to) {
        if (from === to) return weight;
        return to === 'kg' ? weight * kgPerLb : weight / kgPerLb;
    }

    function forDisplay(weight, from, to, precise) {
        if (from === to) return weight;
        const scale = precise ? 10 : to === 'kg' ? 4 : 2;
        return Math.round(convert(weight, from, to) * scale) / scale;
    }

    function totals(plates, unit, bar, display, precise) {
        const side = plates.reduce((a, b) => a + b, 0);
        const added = forDisplay(2 * side, unit, display, precise);
        // Combine like units before rounding. With a mixed bar and plates
        // only one component needs conversion, so keep the native one exact.
        const total = bar.unit === unit
            ? forDisplay(bar.weight + 2 * side, unit, display, precise)
            : forDisplay(bar.weight, bar.unit, display, precise) + added;
        return {
            side: forDisplay(side, unit, display, precise),
            added, total
        };
    }

    function availablePlates(plates, set, inventory) {
        const kept = [];
        for (const w of set.weights) {
            const count = plates.filter(p => p === w).length;
            for (let i = 0; i < Math.min(count, Math.floor(inventory[w] / 2)); i++) kept.push(w);
        }
        return kept;
    }

    // Bounded knapsack. Each step represents one pair of the smallest size.
    // Prefer the highest reachable weight under the cap, then the fewest pairs.
    function load(target, display, bar, set, inventory) {
        const remaining = convert(target, display, set.unit) - convert(bar.weight, bar.unit, set.unit);
        if (!Number.isFinite(remaining) || remaining < -1e-9) return null;
        const step = 2 * set.weights.at(-1);
        const sizes = [...set.weights].reverse().map(w => ({
            w, units: 2 * w / step, pairs: Math.floor(inventory[w] / 2)
        }));
        const stock = sizes.reduce((sum, s) => sum + s.units * s.pairs, 0);
        const cap = Math.min(stock, Math.floor((remaining + 1e-9) / step));
        const best = new Float64Array(cap + 1).fill(Infinity);
        best[0] = 0;

        for (const size of sizes) {
            size.used = new Uint16Array(cap + 1);
            // Binary bundles keep even a full inventory fast. Iterate backwards
            // so a bundle can only be used once.
            let left = Math.min(size.pairs, Math.floor(cap / size.units));
            for (let chunk = 1; left > 0; chunk *= 2) {
                const count = Math.min(chunk, left);
                left -= count;
                const cost = count * size.units;
                for (let n = cap; n >= cost; n--) {
                    const candidate = best[n - cost] + count;
                    // On ties, favor more of the current (heavier) denomination.
                    if (candidate < best[n] || (candidate !== Infinity && candidate === best[n] &&
                        size.used[n - cost] + count > size.used[n])) {
                        best[n] = candidate;
                        size.used[n] = size.used[n - cost] + count;
                    }
                }
            }
        }

        let n = cap;
        while (best[n] === Infinity) n--;
        const plates = [];
        for (const { w, units, used } of sizes.reverse()) {
            const count = used[n];
            for (let i = 0; i < count; i++) plates.push(w);
            n -= units * count;
        }
        return plates;
    }

    return { sets, convert, forDisplay, totals, availablePlates, load };
})();

if (typeof module !== 'undefined') module.exports = Calculator;
