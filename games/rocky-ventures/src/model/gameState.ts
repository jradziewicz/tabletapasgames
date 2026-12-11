import {
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    PrngState
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { RockyVenturesPlayerState, HydratedRockyVenturesPlayerState } from './playerState.js'
import { CompanyState, HydratedCompanyState } from './company.js'
import { BoardState, HydratedBoardState } from './board.js'
import { MineToken } from '../data/mineTokens.js'
import { CompanyId } from '../data/companies.js'
import { AgreementLetter } from '../data/agreements.js'
import { WeaponTokenKind } from '../data/weaponBag.js'
import { MachineState } from '../definition/states.js'
import { type Card, type CardAction, CardBonusKind, CardKind, cardActionsFor, cardPrices, getCard, type CardRevision } from '../data/cards.js'
import {
    DornochGoldPriceSlotIndex,
    EmptySlotDornochGoldPrice,
    EmptySlotManorGoldPrice,
    EmptySlotSilverPrice,
    ManorGoldPriceSlotIndex,
    SilverPriceSlotIndex
} from '../data/setup.js'
import { DeliveryCityId } from '../data/board.js'
import { StatEvent } from './stats.js'
import { DummyState } from './dummy.js'

export type MarketState = Type.Static<typeof MarketState>
export const MarketState = Type.Object({
    drawPile: Type.Array(Type.String()),
    slots: Type.Array(Type.String())
})

export type MineSupplies = Type.Static<typeof MineSupplies>
export const MineSupplies = Type.Object({
    goldA: Type.Array(MineToken),
    goldB: Type.Array(MineToken),
    silverA: Type.Array(MineToken),
    silverB: Type.Array(MineToken)
})

export type DragonState = Type.Static<typeof DragonState>
export const DragonState = Type.Object({
    trackerTokens: Type.Array(Type.Enum(WeaponTokenKind)),
    summoned: Type.Boolean(),
    hits: Type.Number(),
    killed: Type.Boolean()
})

export type PendingShare = Type.Static<typeof PendingShare>
export const PendingShare = Type.Object({
    companyIds: Type.Array(Type.Enum(CompanyId)),
    amount: Type.Number(),
    cardId: Type.Optional(Type.String())
})

export type PendingAgreementBuy = Type.Static<typeof PendingAgreementBuy>
export const PendingAgreementBuy = Type.Object({
    cityId: Type.Enum(DeliveryCityId),
    income: Type.Number(),
    // Set for two-sided agreements; agreement D's offer leaves these out.
    letter: Type.Optional(Type.Enum(AgreementLetter)),
    cost: Type.Optional(Type.Number()),
    victoryPoints: Type.Optional(Type.Number())
})

export type FreeTrackState = Type.Static<typeof FreeTrackState>
export const FreeTrackState = Type.Object({
    companyId: Type.Enum(CompanyId),
    remaining: Type.Number(),
    agreement: Type.String(),
    resumeState: Type.Enum(MachineState)
})

export type PendingHunt = Type.Static<typeof PendingHunt>
export const PendingHunt = Type.Object({
    region: Type.String(),
    drawn: Type.Array(Type.Enum(WeaponTokenKind)),
    apply: Type.Number()
})

export type PointBuyState = Type.Static<typeof PointBuyState>
export const PointBuyState = Type.Object({
    cardId: Type.String(),
    queue: Type.Array(Type.String())
})

export type RockyVenturesGameState = Type.Static<typeof RockyVenturesGameState>
export const RockyVenturesGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(RockyVenturesPlayerState),
            machineState: Type.Enum(MachineState),
            board: BoardState,
            companies: Type.Array(CompanyState),
            market: MarketState,
            mineSupplies: MineSupplies,
            scourgeDeck: Type.Array(Type.String()),
            removedScourges: Type.Array(Type.String()),
            weaponBag: Type.Record(Type.String(), Type.Number()),
            dragon: DragonState,
            agreementStacks: Type.Record(Type.String(), Type.Array(Type.Enum(AgreementLetter))),
            secondMap: Type.Optional(Type.Boolean()),
            eraThreeEndsGame: Type.Optional(Type.Boolean()),
            cardStacking: Type.Optional(Type.Boolean()),
            actionsInOrder: Type.Optional(Type.Boolean()),
            revisedCards: Type.Optional(Type.Boolean()),
            trackAndHuntCards: Type.Optional(Type.Boolean()),
            huntStarterCard: Type.Optional(Type.Boolean()),
            huntStarterCardPlaced: Type.Optional(Type.Boolean()),
            bonusInvestSlotCost: Type.Optional(Type.Boolean()),
            bonusInvestBaseCost: Type.Optional(Type.Boolean()),
            gainMineBonus: Type.Optional(Type.Boolean()),
            weaponFiveAppliesThree: Type.Optional(Type.Boolean()),
            finalFeastBaseCost: Type.Optional(Type.Number()),
            earlyFeastBaseCosts: Type.Optional(Type.Boolean()),
            feastSlotMultiples: Type.Optional(Type.Boolean()),
            agreementsScoreOnDelivery: Type.Optional(Type.Boolean()),
            noAgreementDiscard: Type.Optional(Type.Boolean()),
            gemOnlyOnCircle: Type.Optional(Type.Boolean()),
            huntHitsScoreAtFeasts: Type.Optional(Type.Boolean()),
            feastBuyerBonus: Type.Optional(Type.Boolean()),
            delayedMarketRefill: Type.Optional(Type.Boolean()),
            negativeDeliveries: Type.Optional(Type.Boolean()),
            noGemPawnMove: Type.Optional(Type.Boolean()),
            gemsLost: Type.Optional(Type.Number()),
            bonusTokenCash: Type.Optional(Type.Boolean()),
            feastCategories: Type.Optional(Type.Record(Type.String(), Type.String())),
            feastNotTucked: Type.Optional(Type.Boolean()),
            feastPointBuyCosts: Type.Optional(Type.Record(Type.String(), Type.Number())),
            pendingMarketDraws: Type.Optional(Type.Number()),
            eraThreeTriggered: Type.Optional(Type.Boolean()),
            gemsSpent: Type.Number(),
            era: Type.Number(),
            turnActionsTaken: Type.Array(Type.String()),
            turnTrackCompanies: Type.Array(Type.String()),
            turnOver: Type.Boolean(),
            pendingShare: Type.Optional(PendingShare),
            pointBuy: Type.Optional(PointBuyState),
            pendingHunt: Type.Optional(PendingHunt),
            pendingAgreementBuy: Type.Optional(PendingAgreementBuy),
            freeTrack: Type.Optional(FreeTrackState),
            bonusInvest: Type.Optional(Type.Boolean()),
            borrowedCardId: Type.Optional(Type.String()),
            immediateCardId: Type.Optional(Type.String()),
            immediateStart: Type.Optional(Type.Number()),
            turnCopied: Type.Optional(Type.Boolean()),
            statEvents: Type.Array(StatEvent),
            dummy: Type.Optional(DummyState)
        })
    ])
)

export const RockyVenturesGameStateValidator = Compile(RockyVenturesGameState)

export class HydratedRockyVenturesGameState
    extends HydratableGameState<typeof RockyVenturesGameState, HydratedRockyVenturesPlayerState>
    implements RockyVenturesGameState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedRockyVenturesPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare board: HydratedBoardState
    declare companies: HydratedCompanyState[]
    declare market: MarketState
    declare mineSupplies: MineSupplies
    declare scourgeDeck: string[]
    declare removedScourges: string[]
    declare weaponBag: Record<string, number>
    declare dragon: DragonState
    declare agreementStacks: Record<string, AgreementLetter[]>
    // Games set up from 2026-12-11 use the map with the changed Croick and East Kilbride links.
    declare secondMap?: boolean
    // Games set up from 2026-11-04 end when End of Era III is taken, not on two of the old triggers.
    declare eraThreeEndsGame?: boolean
    // Games set up from 2026-11-05 can stack a bought card on a tableau card for 3 gems.
    declare cardStacking?: boolean
    // A card's actions run top to bottom: taking one gives up any still unused above it.
    declare actionsInOrder?: boolean
    // Plays the revised card actions, and cards 25 to 30 perform their actions when bought.
    declare revisedCards?: boolean
    // Cards 15 and 19 end with a hunt (Justin's card list, 2026-11-24; new games and Rocky Balboa 2).
    declare trackAndHuntCards?: boolean
    // Players start with the basic Hunt card V. Also marks that a running game has been given it, so
    // a player who discards it doesn't get it back.
    declare huntStarterCard?: boolean
    // A running game given card V at the end of its tableaus has had it moved after card IV.
    declare huntStarterCardPlaced?: boolean
    // Justin's 2026-11-24 changes (new games and Rocky Balboa 2): a Bonus Invest pays only the market
    // slot's price, the mine bonus gains any mine the player could claim normally, and the final
    // Feast has a base cost on top of its slot price.
    declare bonusInvestSlotCost?: boolean
    // A Bonus Invest pays only the card's base cost (not the slot price) and can't buy a Feast.
    declare bonusInvestBaseCost?: boolean
    declare gainMineBonus?: boolean
    // A weapon level 5 hunt applies up to 3 tokens instead of 2.
    declare weaponFiveAppliesThree?: boolean
    declare finalFeastBaseCost?: number
    // The first two Feasts have base costs too ($2 and $6).
    declare earlyFeastBaseCosts?: boolean
    // Feasts cost 2x, 3x and 4x their market slot's price, in place of any base cost.
    declare feastSlotMultiples?: boolean
    // An agreement's front scores VP on a gold sale into its city instead of offering a point buy.
    declare agreementsScoreOnDelivery?: boolean
    // Agreements can't be discarded for free track (2026-11-09).
    declare noAgreementDiscard?: boolean
    // Passing above a red or blue circle unlocks its mines, but the gem needs a landing on the circle.
    declare gemOnlyOnCircle?: boolean
    // A hit moves the hunter's battle axe up instead of scoring; each Feast scores the axe's total.
    declare huntHitsScoreAtFeasts?: boolean
    // Buying a Feast card scores a bonus for the buyer's rank in that Feast's category.
    declare feastBuyerBonus?: boolean
    // A card taken from the market (bought or taxed) is only replaced once the turn is over.
    declare delayedMarketRefill?: boolean
    // A delivery can pay out less than $0: the costs above the sale come out of the player's cash.
    declare negativeDeliveries?: boolean
    // The 1-gem "move your pawn to any tableau card" action is out of the game (Justin, 2026-11-17).
    declare noGemPawnMove?: boolean
    // Gems a player would have gained while holding 3: they leave the game instead of staying in
    // the supply (new games from 2026-11-17; undefined in older games, which keep them in the supply).
    declare gemsLost?: number
    // Any bonus token can be taken as $3 instead, and the gold bonus becomes a free claim on a
    // level 2 gold mine (Justin, 2026-11-18; new games).
    declare bonusTokenCash?: boolean
    // Which of its three Feasts each Feast card is in this game, by card id (new games from
    // 2026-11-20; drawn at setup). Older games keep the original three.
    declare feastCategories?: Record<string, string>
    // The player who buys a Feast no longer tucks it (Justin, 2026-11-23; every open game).
    declare feastNotTucked?: boolean
    // Feast point buy prices that differ from the printed card, by card id (Justin, 2026-11-23:
    // Era I $15 and Era II $20 for 5 VP; new games and Rocky Balboa 2).
    declare feastPointBuyCosts?: Record<string, number>
    declare pendingMarketDraws?: number
    declare eraThreeTriggered?: boolean
    declare gemsSpent: number
    declare era: number
    declare turnActionsTaken: string[]
    declare turnTrackCompanies: string[]
    declare turnOver: boolean
    declare pendingShare?: PendingShare
    declare pointBuy?: PointBuyState
    declare pendingHunt?: PendingHunt
    declare pendingAgreementBuy?: PendingAgreementBuy
    declare freeTrack?: FreeTrackState
    declare bonusInvest?: boolean
    declare borrowedCardId?: string
    declare immediateCardId?: string
    declare immediateStart?: number
    declare turnCopied?: boolean
    declare statEvents: StatEvent[]
    declare dummy?: DummyState

    constructor(data: RockyVenturesGameState) {
        super(data, RockyVenturesGameStateValidator)
        this.players = data.players.map((player) => new HydratedRockyVenturesPlayerState(player))
        this.companies = data.companies.map((company) => new HydratedCompanyState(company))
        this.board = new HydratedBoardState(data.board)
    }

    actionCardId(playerId: string): string | undefined {
        return this.immediateCardId ?? this.borrowedCardId ?? this.getPlayerState(playerId).pawnCardId
    }

    actionCardActions(playerId: string): CardAction[] {
        const cardId = this.actionCardId(playerId)
        if (cardId === undefined) {
            return []
        }
        const card = getCard(cardId)
        if (this.immediateCardId !== undefined) {
            if (card.kind !== CardKind.Development || card.bonus.kind !== CardBonusKind.ImmediateAction) {
                return []
            }
            return this.revisedCards ? cardActionsFor(card, this.cardRevision) : [card.bonus.action]
        }
        if (card.kind !== CardKind.Player && card.kind !== CardKind.Development) {
            return []
        }
        // A stack gives the top action of the card underneath plus all of the top card's actions.
        const underId = this.getPlayerState(playerId).stackedCards?.[cardId]
        const under = underId === undefined ? undefined : getCard(underId)
        const underAction =
            under?.kind === CardKind.Player || under?.kind === CardKind.Development
                ? cardActionsFor(under, this.cardRevision)[0]
                : undefined
        const actions = cardActionsFor(card, this.cardRevision)
        return underAction ? [underAction, ...actions] : actions
    }

    get cardRevision(): CardRevision {
        return this.trackAndHuntCards ? 2 : this.revisedCards ? 1 : 0
    }

    get turnActionsSinceImmediate(): string[] {
        return this.immediateStart === undefined
            ? this.turnActionsTaken
            : this.turnActionsTaken.slice(this.immediateStart)
    }

    getCompany(companyId: CompanyId): HydratedCompanyState {
        const company = this.companies.find((candidate) => candidate.id === companyId)
        if (!company) {
            throw Error(`No company found with id ${companyId}`)
        }
        return company
    }

    marketCard(slotIndex: number): Card | undefined {
        const cardId = this.market.slots[slotIndex]
        return cardId === undefined ? undefined : getCard(cardId)
    }

    goldPriceFor(cityId: DeliveryCityId): number {
        const slotIndex =
            cityId === DeliveryCityId.Dornoch ? DornochGoldPriceSlotIndex : ManorGoldPriceSlotIndex
        const fallback =
            cityId === DeliveryCityId.Dornoch ? EmptySlotDornochGoldPrice : EmptySlotManorGoldPrice
        return this.priceFromSlot(slotIndex, 'goldPrice') ?? fallback
    }

    get silverPrice(): number {
        return this.priceFromSlot(SilverPriceSlotIndex, 'silverPrice') ?? EmptySlotSilverPrice
    }

    // The decade printed on the back of the top draw-pile card; undefined when the face-up Game
    // Over card is all that remains.
    get nextDrawPileDecade(): number | undefined {
        const cardId = this.market.drawPile[0]
        if (cardId === undefined) {
            return undefined
        }
        const card = getCard(cardId)
        switch (card.kind) {
            case CardKind.Development:
                return card.decade
            case CardKind.EndOfEra:
                return card.era + 1
            default:
                return undefined
        }
    }

    weaponTokensRemaining(kind: WeaponTokenKind): number {
        return this.weaponBag[kind] ?? 0
    }

    private priceFromSlot(slotIndex: number, key: 'goldPrice' | 'silverPrice'): number | undefined {
        const card = this.marketCard(slotIndex)
        return card ? cardPrices(card)?.[key] : undefined
    }
}
