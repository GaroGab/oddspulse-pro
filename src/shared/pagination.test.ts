import { describe, expect, it } from 'vitest';
import {
  buildPaginationItems,
  computePaginationWindow,
  ODDSMATCHER_DEFAULT_PAGE_SIZE,
} from './pagination';

describe('pagination helpers', () => {
  it('computes default page window and clamps out-of-bounds pages', () => {
    expect(ODDSMATCHER_DEFAULT_PAGE_SIZE).toBe(25);

    const w1 = computePaginationWindow(142, 1, 25);
    expect(w1).toEqual({
      currentPage: 1,
      totalPages: 6,
      pageSize: 25,
      totalItems: 142,
      startIndex: 0,
      endIndex: 25,
      rangeStart: 1,
      rangeEnd: 25,
    });

    const wLast = computePaginationWindow(142, 99, 25);
    expect(wLast.currentPage).toBe(6);
    expect(wLast.startIndex).toBe(125);
    expect(wLast.endIndex).toBe(142);
    expect(wLast.rangeStart).toBe(126);
    expect(wLast.rangeEnd).toBe(142);

    const wEmpty = computePaginationWindow(0, 3, 25);
    expect(wEmpty.currentPage).toBe(1);
    expect(wEmpty.totalPages).toBe(1);
    expect(wEmpty.rangeStart).toBe(0);
    expect(wEmpty.rangeEnd).toBe(0);
  });

  it('builds full page numbers when totalPages <= 7', () => {
    expect(buildPaginationItems(1, 1)).toEqual([1]);
    expect(buildPaginationItems(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(buildPaginationItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('builds compact ellipsis ranges for larger page counts', () => {
    expect(buildPaginationItems(1, 12)).toEqual([1, 2, 3, 4, 5, 'ellipsis-right', 12]);
    expect(buildPaginationItems(3, 12)).toEqual([1, 2, 3, 4, 5, 'ellipsis-right', 12]);
    expect(buildPaginationItems(6, 12)).toEqual([
      1,
      'ellipsis-left',
      5,
      6,
      7,
      'ellipsis-right',
      12,
    ]);
    expect(buildPaginationItems(10, 12)).toEqual([1, 'ellipsis-left', 8, 9, 10, 11, 12]);
    expect(buildPaginationItems(12, 12)).toEqual([1, 'ellipsis-left', 8, 9, 10, 11, 12]);
  });
});
