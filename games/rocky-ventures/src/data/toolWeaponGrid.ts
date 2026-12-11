// The 5 x 8 weapon/tool grid, transcribed from the v0.50 board (it matches the draft rulebook).
// weapon = row (1 bottom .. 5 top), tool = column (1 left .. 8 right).

export const MaxWeaponLevel = 5
export const MaxToolLevel = 8

export interface OreCapacity {
    gold: number
    silver: number
}

// Read off the printed tool labels under the grid: each column raises gold (yellow) or silver
// (blue) by one in turn. Columns 6 and 7 were 4/4 and 5/4 until 2026-10-26.
export const OreCapacityByToolLevel: Record<number, OreCapacity> = {
    1: { gold: 1, silver: 1 },
    2: { gold: 2, silver: 1 },
    3: { gold: 2, silver: 2 },
    4: { gold: 3, silver: 2 },
    5: { gold: 3, silver: 3 },
    6: { gold: 4, silver: 3 },
    7: { gold: 4, silver: 4 },
    8: { gold: 5, silver: 5 }
}

export interface GridCell {
    weapon: number
    tool: number
}

const cellKey = (cell: GridCell) => `${cell.weapon},${cell.tool}`

export const AddedBlockedUpFrom: GridCell[] = [{ weapon: 3, tool: 1 }]

// Out of the game until 2026-12-11; a red circle again on the map used from then.
export const RestoredRedGemCells: GridCell[] = [{ weapon: 4, tool: 2 }]

export const PrintedBlockedUpFrom: GridCell[] = [
    { weapon: 3, tool: 4 },
    { weapon: 3, tool: 5 },
    { weapon: 2, tool: 7 },
    { weapon: 1, tool: 3 }
]

export const PrintedBlockedRightFrom: GridCell[] = [
    { weapon: 5, tool: 2 },
    { weapon: 4, tool: 7 },
    { weapon: 2, tool: 5 }
]

// Printed walls taken out of the game (2026-10-20): the wall to the right of weapon 4 / tool 7,
// and the wall above weapon 2 / tool 7. The v8 board art no longer prints them.
export const RemovedBlockedUpFrom: GridCell[] = [{ weapon: 2, tool: 7 }]
export const RemovedBlockedRightFrom: GridCell[] = [{ weapon: 4, tool: 7 }]

const isRemoved = (removed: GridCell[]) => (cell: GridCell) =>
    !removed.some((candidate) => cellKey(candidate) === cellKey(cell))

const BlockedUpFrom: GridCell[] = [...PrintedBlockedUpFrom.filter(isRemoved(RemovedBlockedUpFrom)), ...AddedBlockedUpFrom]

const BlockedRightFrom: GridCell[] = PrintedBlockedRightFrom.filter(isRemoved(RemovedBlockedRightFrom))

export const RedGemCells: GridCell[] = [
    { weapon: 3, tool: 3 },
    { weapon: 2, tool: 4 },
    { weapon: 1, tool: 5 }
]

export const BlueGemCells: GridCell[] = [
    { weapon: 5, tool: 4 },
    { weapon: 4, tool: 5 },
    { weapon: 3, tool: 6 },
    { weapon: 2, tool: 7 },
    { weapon: 1, tool: 8 }
]

const blockedUpKeys = new Set(BlockedUpFrom.map(cellKey))
const blockedRightKeys = new Set(BlockedRightFrom.map(cellKey))
const SecondMapRedGemCells: GridCell[] = [...RestoredRedGemCells, ...RedGemCells]
const redGemCellsFor = (secondMap: boolean) => (secondMap ? SecondMapRedGemCells : RedGemCells)
const blueGemKeys = new Set(BlueGemCells.map(cellKey))

export function canMoveUp(cell: GridCell): boolean {
    return cell.weapon < MaxWeaponLevel && !blockedUpKeys.has(cellKey(cell))
}

export function canMoveRight(cell: GridCell): boolean {
    return cell.tool < MaxToolLevel && !blockedRightKeys.has(cellKey(cell))
}

export function isRedGemCell(cell: GridCell, secondMap = false): boolean {
    return redGemCellsFor(secondMap).some((gem) => cellKey(gem) === cellKey(cell))
}

export function isBlueGemCell(cell: GridCell): boolean {
    return blueGemKeys.has(cellKey(cell))
}

// A disc on a red / blue circle, or anywhere directly above one in the same tool column, has that
// unlock (2026-10-20: with walls removed a player could otherwise pass a circle by entirely).
export function hasRedUnlockAt(cell: GridCell, secondMap = false): boolean {
    return redGemCellsFor(secondMap).some((gem) => gem.tool === cell.tool && cell.weapon >= gem.weapon)
}

export function hasBlueUnlockAt(cell: GridCell): boolean {
    return BlueGemCells.some((gem) => gem.tool === cell.tool && cell.weapon >= gem.weapon)
}
