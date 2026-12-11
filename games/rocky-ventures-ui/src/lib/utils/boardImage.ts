import firstMap from '$lib/images/board.jpg'
import secondMap from '$lib/images/board2.jpg'

// The map a game is played on: games from 2026-12-11 have two links changed.
export function boardImageUrl(state: { secondMap?: boolean }): string {
    return state.secondMap ? secondMap : firstMap
}
