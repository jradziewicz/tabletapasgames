import { GameEngine, PlayerStatus, defaultGameConfig, normalizeGameConfig } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { DeliveryCityId } from '../data/board.js'
import { CompanyId } from '../data/companies.js'
import { Definition } from '../definition/gameDefinition.js'
import type { HydratedRockyVenturesGameState } from '../model/gameState.js'
import { evaluateRoute, routeNeighbors } from './extract.js'
import { advanceWeapon } from './grid.js'
import { buildableBoxes } from './track.js'

const engine = new GameEngine(Definition.runtime)

function startedState(): HydratedRockyVenturesGameState {
    const game = Definition.runtime.initializer.initializeGame(
        {
            id: 'second-map',
            typeId: Definition.info.id,
            ownerId: 'p0',
            seed: 6,
            config: normalizeGameConfig(defaultGameConfig(Definition.info.configurator?.options ?? [])),
            players: [0, 1].map((index) => ({ id: `p${index}`, name: `P${index}`, isHuman: true, status: PlayerStatus.Joined }))
        },
        Definition
    )
    return Definition.runtime.hydrator.hydrateState(engine.startGame(game).initialState) as HydratedRockyVenturesGameState
}

function boxIds(state: HydratedRockyVenturesGameState): string[] {
    return buildableBoxes(state, CompanyId.WingedWyrm).map((box) => box.boxId)
}

describe('the map from 2026-12-11', () => {
    it('links Croick to Minnigaff and East Kilbride to Lochwinnoch in new games', () => {
        const state = startedState()
        expect(routeNeighbors(state, 'croick').sort()).toEqual(['enzie', 'minnigaff'])
        expect(routeNeighbors(state, 'lochwinnoch').sort()).toEqual(['eastKilbride', 'rathven', 'urquhart'])
        expect(routeNeighbors(state, 'rathven').sort()).toEqual(['lintrathen', 'lochwinnoch'])
        // Enzie to Manor: 2 + 2 + 2 over the new link, then the Winged Wyrm's own cube.
        const route = ['enzie', 'croick', 'minnigaff', 'drymen', DeliveryCityId.Manor]
        expect(evaluateRoute(state, route, DeliveryCityId.Manor, 0, false)).toMatchObject({ transport: 7 })
        expect(evaluateRoute(state, ['enzie', 'croick', 'drymen', DeliveryCityId.Manor], DeliveryCityId.Manor, 0, false)).toBe('Each step of the route must follow a rail line')
        expect(boxIds(state)).not.toContain('drymen-croick#0')
        state.board.placeTrack('drymen-minnigaff#0', CompanyId.WingedWyrm)
        expect(boxIds(state)).toContain('croick-minnigaff#0')
    })

    it('leaves older games on their map', () => {
        const state = startedState()
        delete state.secondMap
        expect(routeNeighbors(state, 'croick').sort()).toEqual(['drymen', 'enzie'])
        expect(routeNeighbors(state, 'eastKilbride')).toContain('rathven')
        expect(routeNeighbors(state, 'eastKilbride')).not.toContain('lochwinnoch')
        expect(boxIds(state)).toContain('drymen-croick#0')
        state.board.placeTrack('drymen-minnigaff#0', CompanyId.WingedWyrm)
        expect(boxIds(state)).not.toContain('croick-minnigaff#0')
    })

    it('has the red circle at weapon 4, tool 2 in new games only', () => {
        for (const newMap of [true, false]) {
            const state = startedState()
            if (!newMap) delete state.secondMap
            const player = state.players[0]!
            player.weaponLevel = 3
            player.toolLevel = 2
            player.gems = 0
            advanceWeapon(state, player.playerId)
            expect(player.weaponLevel).toBe(4)
            expect(player.redMinesUnlocked).toBe(newMap)
            expect(player.gems).toBe(newMap ? 1 : 0)
        }
    })
})
