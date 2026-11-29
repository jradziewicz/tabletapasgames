import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedRockyVenturesGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { CardActionKind, CardBonusKind, CardKind, getCard } from '../data/cards.js'
import { MarketSize } from '../data/setup.js'
import { remainingActionKinds } from '../operations/turn.js'
import { investCost, investInMarketCard, reasonChooseAgreementInvalid, reasonStackInvalid } from '../operations/invest.js'
import { AgreementLetter } from '../data/agreements.js'

export type Invest = Type.Static<typeof Invest>
export const Invest = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Invest),
            playerId: Type.String(),
            slotIndex: Type.Number(),
            // Agreement-bonus cards only: take this agreement instead of the top of the pile
            // (costs a gem unless it is the top one).
            agreementLetter: Type.Optional(Type.Enum(AgreementLetter)),
            // Pay gems to stack the bought card on this tableau card.
            stackOnCardId: Type.Optional(Type.String())
        })
    ])
)

export const InvestValidator = Compile(Invest)

export function isInvest(action?: GameAction): action is Invest {
    return action?.type === ActionType.Invest
}

export class HydratedInvest extends HydratableAction<typeof Invest> implements Invest {
    declare type: ActionType.Invest
    declare playerId: string
    declare slotIndex: number
    declare agreementLetter?: AgreementLetter
    declare stackOnCardId?: string

    constructor(data: Invest) {
        super(data, InvestValidator)
    }

    apply(state: HydratedRockyVenturesGameState, _context?: MachineContext) {
        const invalidReason =
            HydratedInvest.reasonInvestInvalid(state, this.playerId, this.slotIndex) ??
            HydratedInvest.reasonAgreementChoiceInvalid(state, this.playerId, this.slotIndex, this.agreementLetter) ??
            (this.stackOnCardId === undefined
                ? undefined
                : reasonStackInvalid(state, this.playerId, this.slotIndex, this.stackOnCardId))
        if (invalidReason) {
            throw Error(invalidReason)
        }
        investInMarketCard(state, this.playerId, this.slotIndex, this.agreementLetter, this.stackOnCardId)
    }

    static reasonAgreementChoiceInvalid(
        state: HydratedRockyVenturesGameState,
        playerId: string,
        slotIndex: number,
        agreementLetter: AgreementLetter | undefined
    ): string | undefined {
        if (agreementLetter === undefined) {
            return undefined
        }
        const cardId = state.market.slots[slotIndex]
        const card = cardId === undefined ? undefined : getCard(cardId)
        if (!card || card.kind !== CardKind.Development || card.bonus.kind !== CardBonusKind.Agreement) {
            return 'That card does not give an agreement'
        }
        return reasonChooseAgreementInvalid(state, playerId, card.bonus.cityId, agreementLetter)
    }

    static canInvest(state: HydratedRockyVenturesGameState, playerId: string): boolean {
        for (let slotIndex = 0; slotIndex < MarketSize; slotIndex += 1) {
            if (HydratedInvest.reasonInvestInvalid(state, playerId, slotIndex) === undefined) {
                return true
            }
        }
        return false
    }

    static reasonInvestInvalid(
        state: HydratedRockyVenturesGameState,
        playerId: string,
        slotIndex: number
    ): string | undefined {
        if (!state.activePlayerIds.includes(playerId)) {
            return 'It is not your turn'
        }
        if (!state.bonusInvest && !remainingActionKinds(state).includes(CardActionKind.Invest)) {
            return 'Invest is not available on this card'
        }
        const cardId = state.market.slots[slotIndex]
        if (state.bonusInvest && state.bonusInvestBaseCost && cardId !== undefined && getCard(cardId).kind === CardKind.EndOfEra) {
            return 'A Bonus Invest cannot buy a Feast'
        }
        const cost = investCost(state, slotIndex)
        if (cost === undefined) {
            return 'There is no card to buy in that market slot'
        }
        if (cost > state.getPlayerState(playerId).money) {
            return 'Not enough money to buy that card'
        }
        return undefined
    }
}
