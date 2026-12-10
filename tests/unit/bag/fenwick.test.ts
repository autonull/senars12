/**
 * FenwickTree (TODO17 P6 wiring) — priority-weighted sampling index used by
 * the bag store: rebuild from priorities, then findByPrefixSum must land on
 * the item whose cumulative range contains the target.
 */
import { FenwickTree, highestBit } from '@senars/bag/fenwick';
import { describe, expect, it } from 'vitest';

type Entry = { _item: { priority: number } };
const entry = (priority: number): Entry => ({ _item: { priority } });

describe('FenwickTree', () => {
  it('highestBit returns the largest power of two ≤ n', () => {
    expect(highestBit(1)).toBe(1);
    expect(highestBit(3)).toBe(2);
    expect(highestBit(4)).toBe(4);
    expect(highestBit(9)).toBe(8);
  });

  it('findByPrefixSum lands in the owning item range after rebuild', () => {
    const tree = new FenwickTree<Entry>(3);
    tree.rebuild([entry(2), entry(3), entry(5)]);
    // Cumulative ranges: item0 [0,2], item1 (2,5], item2 (5,10]
    // (findByPrefixSum returns the largest index whose prefix sum is < target;
    // boundary targets are measure-zero for uniform float sampling).
    expect(tree.findByPrefixSum(0, 3)).toBe(0);
    expect(tree.findByPrefixSum(1.99, 3)).toBe(0);
    expect(tree.findByPrefixSum(2.01, 3)).toBe(1);
    expect(tree.findByPrefixSum(4.99, 3)).toBe(1);
    expect(tree.findByPrefixSum(5.01, 3)).toBe(2);
    expect(tree.findByPrefixSum(9.99, 3)).toBe(2);
  });

  it('add updates prefix sums in place', () => {
    const tree = new FenwickTree<Entry>(2);
    tree.rebuild([entry(1), entry(1)]);
    tree.add(0, 5);
    // Ranges now: item0 [0,6], item1 (6,7]
    expect(tree.findByPrefixSum(5.99, 2)).toBe(0);
    expect(tree.findByPrefixSum(6.01, 2)).toBe(1);
  });
});
