import { describe, expect, it } from 'vitest'
import {
    CorporationId,
    CorporationState,
    CorporationStatus,
    CorporatePowerId,
    HydratedCorporationState
} from './corporation.js'

function createTestCorporation(overrides: Partial<CorporationState> = {}): HydratedCorporationState {
    return new HydratedCorporationState({
        id: CorporationId.FrostFederated,
        active: true,
        treasury: 0,
        shares: [],
        cargo: 0,
        orderedShipLevels: [],
        deliveredShipLevels: [],
        wormholeActive: false,
        powers: [],
        loanCount: 0,
        turnOrderPosition: 0,
        unbuiltOutposts: 0,
        ...overrides
    })
}

function issuedShares(count: number): CorporationState['shares'] {
    return Array.from({ length: count }, (_, index) => ({
        owner: { type: 'player' as const, playerId: 'p1' },
        issuedSequence: index
    }))
}

describe('HydratedCorporationState.status (Stalled IPO)', () => {
    it('becomes Major on its 4th Share issued without Stalled IPO', () => {
        const corporation = createTestCorporation({ shares: issuedShares(4) })
        expect(corporation.status).toBe(CorporationStatus.Major)
    })

    it("stays Minor on its 4th Share issued with Stalled IPO active - Major requires a 5th", () => {
        const corporation = createTestCorporation({
            shares: issuedShares(4),
            powers: [{ id: CorporatePowerId.StalledIPO }]
        })
        expect(corporation.status).toBe(CorporationStatus.Minor)
    })

    it('becomes Major on its 5th Share issued with Stalled IPO active', () => {
        const corporation = createTestCorporation({
            shares: issuedShares(5),
            powers: [{ id: CorporatePowerId.StalledIPO }]
        })
        expect(corporation.status).toBe(CorporationStatus.Major)
    })

    it('is still Minor at 2-3 Shares and Private below that, regardless of Stalled IPO', () => {
        const withPower = createTestCorporation({
            shares: issuedShares(2),
            powers: [{ id: CorporatePowerId.StalledIPO }]
        })
        expect(withPower.status).toBe(CorporationStatus.Minor)

        const noShares = createTestCorporation({
            powers: [{ id: CorporatePowerId.StalledIPO }]
        })
        expect(noShares.status).toBe(CorporationStatus.Private)
    })
})

describe('HydratedCorporationState.getPresidentPlayerId', () => {
    function sharesInOrder(...owners: (string | 'alien')[]): CorporationState['shares'] {
        return owners.map((owner, index) => ({
            owner:
                owner === 'alien'
                    ? { type: 'alien' as const }
                    : { type: 'player' as const, playerId: owner },
            issuedSequence: index * 10
        }))
    }

    it('keeps the President on a tie: a challenger must overtake them', () => {
        // The live Frost Federated case: ChuChu 1, Arnie overtakes 2-1, ChuChu ties 2-2.
        const corporation = createTestCorporation({
            shares: sharesInOrder('chuchu', 'arnie', 'alien', 'arnie', 'chuchu')
        })
        expect(corporation.getPresidentPlayerId()).toBe('arnie')
    })

    it('does not hand the Presidency over on a 1-1 tie', () => {
        const corporation = createTestCorporation({ shares: sharesInOrder('a', 'b') })
        expect(corporation.getPresidentPlayerId()).toBe('a')
    })

    it('moves the Presidency to whoever overtakes the President', () => {
        const corporation = createTestCorporation({ shares: sharesInOrder('a', 'b', 'b') })
        expect(corporation.getPresidentPlayerId()).toBe('b')
    })

    it('follows issue order, not array order', () => {
        const corporation = createTestCorporation({
            shares: [
                { owner: { type: 'player', playerId: 'b' }, issuedSequence: 5 },
                { owner: { type: 'player', playerId: 'a' }, issuedSequence: 1 }
            ]
        })
        expect(corporation.getPresidentPlayerId()).toBe('a')
    })

    it('has no President without player Shares', () => {
        expect(createTestCorporation({ shares: sharesInOrder('alien') }).getPresidentPlayerId()).toBe(
            undefined
        )
    })
})
