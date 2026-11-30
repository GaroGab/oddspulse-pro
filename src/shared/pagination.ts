export const ODDSMATCHER_DEFAULT_PAGE_SIZE = 25;
export const ODDSMATCHER_PAGE_SIZE_OPTIONS = [15, 25, 50, 100] as const;

export type PaginationItem = number | 'ellipsis-left' | 'ellipsis-right';

export interface PaginationWindow {
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  rangeStart: number;
  rangeEnd: number;
}

/**
 * Calcola in modo sicuro la finestra di paginazione (clamping su totalPages).
 */
export function computePaginationWindow(
  totalItems: number,
  requestedPage: number,
  pageSize: number
): PaginationWindow {
  const safeTotal = Math.max(0, Math.floor(totalItems));
  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalPages = Math.max(1, Math.ceil(safeTotal / safeSize));
  const currentPage = Math.min(Math.max(1, Math.floor(requestedPage)), totalPages);
  const startIndex = (currentPage - 1) * safeSize;
  const endIndex = Math.min(startIndex + safeSize, safeTotal);

  return {
    currentPage,
    totalPages,
    pageSize: safeSize,
    totalItems: safeTotal,
    startIndex,
    endIndex,
    rangeStart: safeTotal === 0 ? 0 : startIndex + 1,
    rangeEnd: endIndex,
  };
}

/**
 * Restituisce la sequenza compatta di pulsanti pagina (numeri + ellissi).
 * Esempi (con siblingCount = 1):
 * - totalPages <= 7 => [1, 2, 3, 4, 5, 6, 7]
 * - page 1 di 12    => [1, 2, 3, 4, 5, 'ellipsis-right', 12]
 * - page 6 di 12    => [1, 'ellipsis-left', 5, 6, 7, 'ellipsis-right', 12]
 * - page 11 di 12   => [1, 'ellipsis-left', 8, 9, 10, 11, 12]
 */
export function buildPaginationItems(
  currentPage: number,
  totalPages: number,
  siblingCount = 1
): PaginationItem[] {
  const safeTotal = Math.max(1, Math.floor(totalPages));
  const safeCurrent = Math.min(Math.max(1, Math.floor(currentPage)), safeTotal);
  const siblings = Math.max(0, Math.floor(siblingCount));

  // Soglia sotto la quale mostriamo tutti i numeri senza ellissi
  const maxVisibleWithoutEllipsis = siblings * 2 + 5;
  if (safeTotal <= maxVisibleWithoutEllipsis) {
    return Array.from({ length: safeTotal }, (_, i) => i + 1);
  }

  const leftSibling = Math.max(safeCurrent - siblings, 1);
  const rightSibling = Math.min(safeCurrent + siblings, safeTotal);

  const showLeftEllipsis = leftSibling > 3;
  const showRightEllipsis = rightSibling < safeTotal - 2;

  if (!showLeftEllipsis && showRightEllipsis) {
    const leftCount = 3 + 2 * siblings;
    const leftRange = Array.from({ length: leftCount }, (_, i) => i + 1);
    return [...leftRange, 'ellipsis-right', safeTotal];
  }

  if (showLeftEllipsis && !showRightEllipsis) {
    const rightCount = 3 + 2 * siblings;
    const rightStart = safeTotal - rightCount + 1;
    const rightRange = Array.from({ length: rightCount }, (_, i) => rightStart + i);
    return [1, 'ellipsis-left', ...rightRange];
  }

  const middleRange = Array.from(
    { length: rightSibling - leftSibling + 1 },
    (_, i) => leftSibling + i
  );
  return [1, 'ellipsis-left', ...middleRange, 'ellipsis-right', safeTotal];
}
