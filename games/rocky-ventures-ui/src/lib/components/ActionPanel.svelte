<script lang="ts">
    import MatGems from '$lib/components/MatGems.svelte'
    import StackedUnder from '$lib/components/StackedUnder.svelte'
    import { StartingPlayerCardId } from '@tabletop/rocky-ventures'
    import { DummyName } from '$lib/utils/dummyDisplay.js'
    import {
        DummyPlayerId,
        finalScores,
        emptyMinesBreakTies,
        ActionType,
        BoardNodesById,
        freeBonusClaimMineIds,
        feastPointBuyCost,
        isBonusToken,
        CardActionKind,
        CardKind,
        CompanyAbbreviations,
        CompanyNames,
        DeliveryCityId,
        DragonHuntRegion,
        OreCapacityByToolLevel,
        huntDrawRule,
        hasRedUnlockAt,
        hasBlueUnlockAt,
        unlockEarnsGem,
        MaxGems,
        RegionIds,
        RegionNames,
        WeaponTokenKind,
        huntableRegions,
        huntTargets,
        OreKind,
        oreExtracted,
        planExtraction,
        reasonExtractInvalid,
        ImplementedActionKinds,
        MachineState,
        buildableBoxes,
        layTrackLimits,
        PawnSkipCost,
        taxIncomeFor,
        getCard,
        isDiscardable,
        investCost,
        pawnMoveCost,
        reasonPawnMoveInvalid,
        remainingActionKinds,
        skippedIndexes
    } from '@tabletop/rocky-ventures'
    import { CalledGameEnding, PlayerName } from '@tabletop/frontend-components'
    import { CityRouteColors } from '$lib/utils/routePath.js'
    import { deliveryVictoryPoints } from '$lib/utils/deliveryPoints.js'
    import AgreementDiscard from '$lib/components/AgreementDiscard.svelte'
    import GemActions from '$lib/components/GemActions.svelte'
    import gemIcon from '$lib/images/icons/gem.png'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { cardImageUrl } from '$lib/utils/cardImages.js'
    import { shareImageUrl } from '$lib/utils/shareImages.js'
    import { CompanyColors, CompanyTextColors } from '$lib/utils/companyDisplay.svelte.js'
    import { playerCardImageUrl } from '$lib/utils/playerCardImages.js'
    import Pawn from '$lib/components/Pawn.svelte'
    import LiveSelectionLine from '$lib/components/LiveSelectionLine.svelte'
    import RecentExtract from '$lib/components/RecentExtract.svelte'
    import RecentHunt from '$lib/components/RecentHunt.svelte'
    import { feastName } from '$lib/utils/feastNames.js'
    import { gemGainBlockedReason, huntBonusWarnings } from '$lib/utils/gemWarnings.js'
    import { scourgeImageUrl } from '$lib/utils/scourgeImages.js'
    import { DragonTileImageUrl, weaponTokenImageUrl } from '$lib/utils/dragonImages.js'

    const gameSession = getGameSession()

    const gameState = $derived(gameSession.gameState)
    const activeId = $derived(gameState.activePlayerIds[0])
    const player = $derived(activeId ? gameState.getPlayerState(activeId) : undefined)
    const canAct = $derived(gameSession.seesActiveView && !gameSession.isViewingHistory)
    const validTypes = $derived(gameSession.offeredActionTypes)
    const playerColor = $derived(activeId ? gameSession.colors.getPlayerBgColorValue(activeId) : '#888888')
    // Live play: while waiting, your own row stays up top so you can plan your next move.
    const shownRowPlayer = $derived(gameSession.livePlay ? (gameSession.myPlayer ? gameState.findPlayerState(gameSession.myPlayer.id) : undefined) : player)
    const shownRowColor = $derived(
        gameSession.livePlay && gameSession.myPlayer ? gameSession.colors.getPlayerBgColorValue(gameSession.myPlayer.id) : playerColor
    )

    function regionLabel(region: string): string {
        if (region === DragonHuntRegion) {
            return 'Dragon'
        }
        const id = RegionIds.find((candidate) => candidate === region)
        return id ? RegionNames[id] : region
    }

    const actionLabels: Record<CardActionKind, string> = {
        [CardActionKind.Invest]: 'Invest',
        [CardActionKind.Tax]: 'Tax',
        [CardActionKind.ClaimMine]: 'Claim Mine',
        [CardActionKind.LayTrack]: 'Lay Track',
        [CardActionKind.ExtractAndSell]: 'Extract & Sell',
        [CardActionKind.Acquire]: 'Acquire',
        [CardActionKind.Hunt]: 'Hunt'
    }

    const MoveVerbs: Partial<Record<ActionType, string>> = {
        [ActionType.MovePawn]: 'moved their pawn',
        [ActionType.Tax]: 'taxed',
        [ActionType.Invest]: 'bought a card',
        [ActionType.ChooseShare]: 'took a share',
        [ActionType.PointBuy]: 'made a point buy',
        [ActionType.ClaimMine]: 'claimed a mine',
        [ActionType.LayTrack]: 'laid track',
        [ActionType.LayFreeTrack]: 'laid free track',
        [ActionType.ExtractAndSell]: 'extracted and sold',
        [ActionType.Hunt]: 'is hunting',
        [ActionType.ResolveHunt]: 'finished a hunt',
        [ActionType.Acquire]: 'acquired',
        [ActionType.GemAction]: 'spent gems',
        [ActionType.DiscardAgreement]: 'discarded an agreement'
    }

    // The active player's latest move, shown to everyone watching their turn.
    const latestMove = $derived.by(() => {
        const action = gameSession.actions.at(-1)
        return action?.playerId === activeId ? MoveVerbs[action?.type as ActionType] : undefined
    })

    function stackedUnderUrl(cardId: string): string | undefined {
        const underId = player?.stackedCards?.[cardId]
        return underId === undefined ? undefined : thumbUrl(underId)
    }

    // The waiting row's cards, in the colours of whoever's row it is.
    function rowThumbUrl(cardId: string): string | undefined {
        const card = getCard(cardId)
        const ownerId = gameSession.livePlay ? gameSession.myPlayer?.id : activeId
        return card.kind === CardKind.Player ? playerCardImageUrl(cardId, ownerId ? gameSession.colors.getPlayerColor(ownerId) : undefined) : cardImageUrl(cardId)
    }

    function rowStackedUrl(cardId: string): string | undefined {
        const underId = shownRowPlayer?.stackedCards?.[cardId]
        return underId === undefined ? undefined : rowThumbUrl(underId)
    }

    function mirrorPulse(cardId: string): string {
        return gameSession.mirroring && gameSession.watchedSelection?.lookingAtCardId === cardId ? 'mirror-pulse' : ''
    }

    function thumbUrl(cardId: string): string | undefined {
        const card = getCard(cardId)
        return card.kind === CardKind.Player
            ? playerCardImageUrl(cardId, activeId ? gameSession.colors.getPlayerColor(activeId) : player?.color)
            : cardImageUrl(cardId)
    }

    function cardLabel(cardId: string): string {
        const card = getCard(cardId)
        switch (card.kind) {
            case CardKind.Player:
                return card.numeral
            case CardKind.Development:
                return `#${card.number}`
            case CardKind.EndOfEra:
                return feastName(card.era)
            case CardKind.GameOver:
                return 'Game Over'
        }
    }

    const moveTarget = $derived(gameSession.moveTargetIndex)
    const skipped = $derived(
        player && moveTarget !== undefined ? skippedIndexes(player, moveTarget) : undefined
    )
    const moveCost = $derived(
        player && skipped ? pawnMoveCost(player, skipped.length, gameSession.moveDiscardIndexes.length) : 0
    )
    const moveInvalidReason = $derived(
        player && moveTarget !== undefined
            ? reasonPawnMoveInvalid(player, moveTarget, gameSession.moveDiscardIndexes)
            : undefined
    )

    const remaining = $derived(canAct && player ? remainingActionKinds(gameState) : [])
    const comingLater = $derived(
        remaining.filter((kind) => !ImplementedActionKinds.includes(kind)).map((kind) => actionLabels[kind])
    )
    const taxIncome = $derived(player ? taxIncomeFor(player.tuckedCardIds.length + 1) : 0)

    const pointBuyCard = $derived.by(() => {
        const cardId = gameState.pointBuy?.cardId
        if (!cardId) return undefined
        const card = getCard(cardId)
        return card.kind === CardKind.EndOfEra ? card : undefined
    })

    const convertCash = $derived.by(() => {
        const selection = gameSession.pointBuyConvertShare
        if (!selection) return 0
        const company = gameState.getCompany(selection.companyId)
        return company.multiplierForShare(selection.shareIndex) * company.value
    })
    const maxBundles = $derived(
        player && pointBuyCard ? Math.floor((player.money + convertCash) / feastPointBuyCost(gameState, pointBuyCard)) : 0
    )
    const bundles = $derived(Math.min(gameSession.pointBuyBundles, maxBundles))
</script>

<div class="px-4 py-2 text-[#f1e6cf] text-sm">
    {#if gameSession.lastActionError}
        <div class="mb-2 rounded border border-red-500 bg-red-900/40 px-2 py-1 text-red-100">
            {gameSession.lastActionError}
        </div>
    {/if}

    {#if gameSession.gameState.result}
        {#if gameSession.gameCall}
            <!-- A called or conceded game ends on the players' agreement; the scores below are where it stood. -->
            <CalledGameEnding class="mb-2" />
        {/if}
        {@const scores = [...finalScores(gameState)].sort((left, right) => right.total - left.total)}
        <table class="text-sm">
            <thead>
                <tr class="text-left text-[11px] uppercase tracking-wide text-[#c9a961]">
                    <th class="pr-4">Player</th>
                    <th class="pr-4">VP</th>
                    <th class="pr-4">Cash</th>
                    <th class="pr-4">Shares cashed</th>
                    <th class="pr-4">Total cash</th>
                    <th class="pr-4">Cash ÷ 5 = VP</th>
                    <th>Total</th>
                    {#if emptyMinesBreakTies(gameState)}<th class="pl-4" title="Ties are broken by most empty mines (Mana tokens kept), then cash">Empty mines</th>{/if}
                </tr>
            </thead>
            <tbody>
                {#each scores as score (score.playerId)}
                    <tr class={gameState.winningPlayerIds.includes(score.playerId) ? 'font-bold text-[#ffd166]' : ''}>
                        <td class="pr-4">{#if score.playerId === DummyPlayerId}{DummyName}{:else}<PlayerName playerId={score.playerId} />{/if}</td>
                        <td class="pr-4">{score.victoryPoints}</td>
                        <td class="pr-4">{`$${score.money}`}</td>
                        <td class="pr-4">+{`$${score.shareValue}`}</td>
                        <td class="pr-4">{`$${score.money + score.shareValue}`}</td>
                        <td class="pr-4">+{score.conversionVictoryPoints}</td>
                        <td>{score.total}</td>
                        {#if emptyMinesBreakTies(gameState)}<td class="pl-4">{score.emptyMines}</td>{/if}
                    </tr>
                {/each}
            </tbody>
        </table>
    {:else if (!canAct || !player) && !gameSession.livePlay}
        <div class="text-[#c9a961]">
            {#if activeId}Waiting for <strong class="capitalize text-[#f1e6cf]">{gameSession.getPlayerName(activeId)}</strong>.{:else}Waiting for the active player.{/if}
        </div>
    {:else if !canAct || !player}
        {#if player && activeId}
            <div class="text-[#c9a961]">
                Watching <strong class="capitalize text-[#f1e6cf]">{gameSession.getPlayerName(activeId)}</strong>{#if latestMove}: {latestMove}{/if}
            </div>
        {:else}
            <div class="text-[#c9a961]">Waiting for the active player.</div>
        {/if}
        {#if gameState.machineState === MachineState.Hunt && gameState.pendingHunt}
            {@const pending = gameState.pendingHunt}
            <div class="mt-2 text-xs text-[#c9a961]">
                Hunting {regionLabel(pending.region)}, applying up to {Math.min(pending.apply, pending.drawn.length)} of the {pending.drawn.length} drawn:
                <button type="button" class="hunt-help" onclick={() => gameSession.openAid('hunting')} title="How hunting works" aria-label="How hunting works">?</button>
            </div>
            <div class="mt-1 flex flex-wrap items-center gap-2">
                {#each pending.drawn as kind, index (index)}
                    {@const url = weaponTokenImageUrl(kind, gameSession.gameState.bonusTokenCash)}
                    {#if url}
                        <img
                            src={url}
                            alt={kind}
                            class="block h-12 w-12 rounded-full {gameSession.watchedSelection?.huntSelected.includes(index) ? 'ring-4 ring-[#ffd166]' : ''}"
                            draggable="false"
                        />
                    {/if}
                {/each}
            </div>
        {/if}
        {#if shownRowPlayer}
            <!-- While it isn't your turn: the active player's row, or in Live play your own row to plan from -->
            <div class="mt-2 flex items-end gap-2 overflow-x-auto pb-1">
                {#each shownRowPlayer.tableau as cardId, index (cardId)}
                    <div class="relative shrink-0">
                        {#if shownRowPlayer.pawnIndex === index}
                            <div class="pointer-events-none absolute bottom-2 left-1/2 z-20 -translate-x-1/2">
                                <Pawn fill={shownRowColor} height={52} />
                            </div>
                        {/if}
                        <button
                            type="button"
                            class="tableau-card relative block overflow-hidden rounded border-2 {shownRowPlayer.pawnIndex === index ? 'border-[#ffd166]' : 'border-[#4a3620]'}"
                            onclick={() => gameSession.zoomCard(cardId, rowThumbUrl(cardId))}
                        >
                            <StackedUnder underUrl={rowStackedUrl(cardId)} class="h-[53px]" imageClass="h-[112px] w-auto" />
                            <img src={rowThumbUrl(cardId)} alt={cardLabel(cardId)} class="block h-[112px] w-auto max-w-none" draggable="false" />
                            {#if cardId === StartingPlayerCardId}<MatGems gems={shownRowPlayer.gems} />{/if}
                        </button>
                    </div>
                {/each}
            </div>
        {/if}
    {:else if gameState.machineState === MachineState.AgreementPointBuy && gameState.pendingAgreementBuy}
        <div class="flex flex-wrap items-center gap-3">
            <span class="font-semibold">Sale earned {`$${gameState.pendingAgreementBuy.income}`}.</span>
            <button
                type="button"
                onclick={() => gameSession.buyAgreementPoints(true)}
                class="rv-btn text-sm"
            >
                Buy {gameState.pendingAgreementBuy.victoryPoints ?? 3} VP · {`$${gameState.pendingAgreementBuy.cost ?? 6}`}
            </button>
            <button
                type="button"
                onclick={() => gameSession.buyAgreementPoints(false)}
                class="rv-quiet"
            >
                No thanks
            </button>
        </div>
    {:else if gameState.machineState === MachineState.FreeTrack && gameState.freeTrack}
        {@const freeTrack = gameState.freeTrack}
        <div class="flex flex-wrap items-center gap-3">
            <span
                class="rounded px-2 py-1 text-xs font-semibold"
                style="background-color: {CompanyColors[freeTrack.companyId]}; color: {CompanyTextColors[freeTrack.companyId]};"
                >{CompanyNames[freeTrack.companyId]}</span
            >
            <span>Free track: <strong>{freeTrack.remaining}</strong> left</span>
            <button
                type="button"
                onclick={() => gameSession.stopFreeTrack()}
                class="rv-quiet"
            >
                Done
            </button>
        </div>
    {:else if gameSession.discardPick}
        <AgreementDiscard />
    {:else if gameSession.gemMode}
        <GemActions />
    {:else if gameState.machineState === MachineState.MovePawn}
        {#if player.gems > 0 && moveTarget === undefined}
            <GemActions />
        {/if}
        {#if moveTarget === undefined}
            <div class="flex flex-wrap items-start gap-x-4">
                <AgreementDiscard />
            </div>
        {/if}
        <div class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span class="font-semibold">Move your action pawn.</span>
            <span class="text-xs text-[#c9a961]">
                {#if player.pawnIndex === undefined}
                    First move: place the pawn on any card, free.
                {:else}
                    Left goes all the way back to your mat. Moving right, pay {`$${PawnSkipCost}`} per skipped card or discard it.
                {/if}
            </span>
        </div>
        <div class="flex flex-wrap items-end gap-3 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:pb-1 max-sm:*:shrink-0">
            {#if player.pawnIndex === undefined}
                <div class="flex flex-col items-center" style="margin-bottom: 26px;">
                    <Pawn fill={playerColor} height={72} />
                </div>
            {/if}
            {#each player.tableau as cardId, index (cardId)}
                {@const legal = skippedIndexes(player, index) !== undefined}
                {@const isTarget = moveTarget === index}
                {@const isSkipped = player.pawnIndex !== undefined && (skipped?.includes(index) ?? false)}
                {@const discarded = gameSession.moveDiscardIndexes.includes(index)}
                <div
                    class="flex shrink-0 flex-col items-center gap-1 overflow-hidden"
                    style="transition: max-width 1s ease-in-out 0.25s, opacity 0.6s ease-in, transform 0.9s ease-in, margin 1s ease-in-out 0.25s; max-width: {gameSession.discardAnimating && discarded ? 0 : 320}px; opacity: {gameSession.discardAnimating && discarded ? 0 : 1}; transform: {gameSession.discardAnimating && discarded ? 'scale(0.6) translateY(24px)' : 'none'}; margin-right: {gameSession.discardAnimating && discarded ? '-12px' : '0'}; pointer-events: {gameSession.discardAnimating ? 'none' : 'auto'};"
                >
                    <div class="relative">
                        {#if player.pawnIndex === index}
                            <div class="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2">
                                <Pawn fill={playerColor} height={72} />
                            </div>
                        {/if}
                    <button
                        type="button"
                        disabled={!legal}
                        onclick={() => gameSession.selectMoveTarget(index)}
                        onpointerenter={(event) => gameSession.pointAtCard(event, cardId)}
                        onpointerleave={(event) => gameSession.pointAtCard(event, undefined)}
                        class="tableau-card relative z-10 block overflow-hidden rounded border-2 transition {cardId === StartingPlayerCardId ? '' : 'bg-white'} {mirrorPulse(cardId)}"
                        style="border-color: {isTarget ? '#ffd166' : isSkipped ? (discarded ? '#c9302c' : '#b8700a') : '#4a3620'}; filter: {legal ? 'none' : 'brightness(0.55)'};"
                        title={legal ? `Move to ${cardLabel(cardId)}` : 'Not a legal move'}
                    >
                        {#if thumbUrl(cardId)}
                            <StackedUnder underUrl={stackedUnderUrl(cardId)} class="h-[76px] max-sm:h-[53px]" imageClass="h-[160px] w-auto max-sm:h-[112px]" />
                            <img src={thumbUrl(cardId)} alt={cardLabel(cardId)} class="block h-[160px] w-auto max-sm:h-[112px]" draggable="false" />
                            {#if cardId === StartingPlayerCardId && player}<MatGems gems={player.gems} />{/if}
                        {:else}
                            <div class="flex h-[160px] w-[106px] max-sm:h-[112px] max-sm:w-[74px] items-center justify-center bg-[#3d2c1a] font-bold">{cardLabel(cardId)}</div>
                        {/if}
                        {#if isSkipped && discarded}
                            <div class="absolute inset-0 flex items-center justify-center bg-red-900/60 text-xs font-bold">DISCARD</div>
                        {/if}
                        {#if player && gameSession.pickedMoveCardId(player.playerId) === cardId}
                            <!-- Live play: the watched player's pick, drawn inside the card so nothing clips it -->
                            <div class="pointer-events-none absolute inset-0 z-20 rounded ring-[6px] ring-inset ring-[#ffd166]"></div>
                            <div class="pointer-events-none absolute left-1/2 top-2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#1b140c]/90 px-2 py-0.5 text-xs font-bold text-[#ffd166]">Moving here</div>
                        {/if}
                    </button>
                    </div>
                    {#if isSkipped}
                        {@const paid = gameSession.movePaidIndexes.includes(index)}
                        {@const canPay = paid || player.money - gameSession.movePaidIndexes.length >= PawnSkipCost}
                        {@const chosen = paid ? 'pay' : discarded ? 'discard' : undefined}
                        <div class="flex w-full flex-col items-stretch gap-0.5 text-[11px] font-semibold">
                            <button
                                type="button"
                                disabled={!canPay}
                                class="rv-lift border-2 px-2 py-1 disabled:opacity-40"
                                style="background-color: {chosen === 'pay' ? '#2f8f57' : '#173d28'}; border-color: {chosen === 'pay' ? '#ffd166' : '#2f8f57'}; color: #fff; opacity: {chosen === 'discard' ? 0.45 : 1};"
                                onclick={() => gameSession.decideSkippedCard(index, false)}
                            >
                                {chosen === 'pay' ? '✓ ' : ''}{`Pay $${PawnSkipCost}`}
                            </button>
                            {#if isDiscardable(player, index)}
                                <span class="text-center text-[10px] uppercase tracking-wide text-[#c9a961]">or</span>
                                <button
                                    type="button"
                                    class="rv-lift border-2 px-2 py-1"
                                    style="background-color: {chosen === 'discard' ? '#c9302c' : '#4a1614'}; border-color: {chosen === 'discard' ? '#ffd166' : '#c9302c'}; color: #fff; opacity: {chosen === 'pay' ? 0.45 : 1};"
                                    onclick={() => gameSession.decideSkippedCard(index, true)}
                                >
                                    {chosen === 'discard' ? '✓ ' : ''}Discard
                                </button>
                            {/if}
                        </div>
                    {:else}
                        <span class="h-[22px]"></span>
                    {/if}
                </div>
            {/each}
        </div>
        {#if gameSession.moveEndsTurnWarning}
            <div class="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-[#c9302c] bg-[#4a1614]/60 px-3 py-2 text-sm">
                <span>Nothing on that card can be used: {gameSession.moveEndsTurnWarning}. Moving there ends your turn.</span>
                <button type="button" class="rv-btn rv-danger text-xs" onclick={() => gameSession.confirmMove(true)}>Move anyway</button>
                <button type="button" class="rv-quiet text-xs" onclick={() => gameSession.clearLocalSelection()}>Pick another card</button>
            </div>
        {/if}
    {:else if gameState.machineState === MachineState.TakeActions}
        {#if player.gems > 0 && !gameSession.investPickerOpen}
            <GemActions />
        {/if}
        <div class="flex flex-wrap items-start gap-x-4">
            {#if !gameSession.investPickerOpen}
                <AgreementDiscard />
            {/if}
        </div>
        {#if !gameSession.investPickerOpen}
        <div class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span class="text-xs text-[#c9a961]">
                Take any available action{validTypes.includes(ActionType.EndTurn) ? ', or pass' : ''}.
                {#if comingLater.length > 0}
                    Not playable yet: {comingLater.join(', ')}.
                {/if}
                {#if remaining.includes(CardActionKind.ExtractAndSell) && !validTypes.includes(ActionType.ExtractAndSell)}
                    You have no claimed mine to extract from.
                {/if}
                {#if remaining.includes(CardActionKind.LayTrack) && !validTypes.includes(ActionType.LayTrack)}
                    No track can be laid right now.
                {/if}
                {#if remaining.includes(CardActionKind.ClaimMine)}
                    {#if !validTypes.includes(ActionType.ClaimMine)}
                        No mine can be claimed right now.
                    {/if}
                    The card's bonus hunt is not playable yet.
                {/if}
            </span>
        </div>
        {/if}
        {#if gameSession.claimHuntNodeId}
            {@const claimNodeId = gameSession.claimHuntNodeId}
            {@const claimRegion = BoardNodesById[claimNodeId]?.region}
            <div class="flex flex-wrap items-center gap-3">
                {#if claimRegion}
                    <button
                        type="button"
                        onclick={() => gameSession.claimMine(claimNodeId, false)}
                        class="rv-btn text-sm"
                    >
                        Hunt {regionLabel(claimRegion)}
                    </button>
                {/if}
                <button
                    type="button"
                    onclick={() => gameSession.claimMine(claimNodeId, true)}
                    class="rv-btn rv-danger text-sm"
                >
                    Hunt {regionLabel(DragonHuntRegion)}
                </button>
                <button
                    type="button"
                    onclick={() => gameSession.clearLocalSelection()}
                    class="rv-quiet"
                >
                    Back
                </button>
            </div>
        {:else if gameSession.extractActive}
            {@const extractNodeId = gameSession.extractNodeId}
            {@const extractSite = extractNodeId ? gameState.board.mines[extractNodeId] : undefined}
            {@const extractToken = extractSite?.token}
            {@const extractPlan = gameSession.extractPlan}
            {@const extractProblem =
                extractNodeId && activeId
                    ? reasonExtractInvalid(gameState, activeId, {
                          nodeId: extractNodeId,
                          cityId: gameSession.extractCityId,
                          creditCompanyId: gameSession.extractCreditCompanyId,
                          routeNodeIds: gameSession.extractCustomCityId ? gameSession.extractCustomRoute : undefined
                      })
                    : undefined}
            <div class="flex flex-col gap-2">
                <div class="flex flex-wrap items-center gap-3">
                    {#if !extractNodeId || !extractToken}
                        {#if gameSession.extractableNodeIds.length === 0}
                            <span class="text-red-300">You have no claimed mine to extract from.</span>
                        {:else}
                            <span>Open the <strong>Map</strong> tab and click a glowing mine to extract &amp; sell.</span>
                        {/if}
                    {:else}
                        <span>
                            <strong>{BoardNodesById[extractNodeId]?.name}</strong>: level {extractToken.level}
                            {extractToken.ore === OreKind.Gold ? 'gold' : 'Mana'}, extracting
                            <strong>{oreExtracted(gameState, activeId ?? '', extractNodeId)}</strong> ore.
                        </span>
                    {/if}
                    {#if gameSession.extractMode}
                        <button type="button" onclick={() => gameSession.clearLocalSelection()} class="rv-quiet">Back</button>
                    {/if}
                    <button type="button" onclick={() => gameSession.passAction(ActionType.ExtractAndSell)} class="rv-quiet">Pass</button>
                </div>
                {#if extractNodeId && extractToken?.ore === OreKind.Silver && extractPlan}
                    <button
                        type="button"
                        disabled={extractProblem !== undefined}
                        onclick={() => gameSession.confirmExtract()}
                        class="rv-btn self-start text-sm"
                    >
                        Extract {extractPlan.oreCount} Mana · +{`$${extractPlan.net}`}
                    </button>
                {/if}
                {#if extractNodeId && extractToken?.ore === OreKind.Gold && gameSession.extractCustomRoute}
                    {@const customCity = gameSession.extractCustomCityId}
                    <div class="flex flex-wrap items-center gap-2">
                        {#if customCity && extractPlan}
                            <button
                                type="button"
                                disabled={extractProblem !== undefined}
                                onclick={() => gameSession.confirmExtract()}
                                class="rv-btn text-sm"
                                style="--accent: {CityRouteColors[customCity]};"
                            >
                                Sell to {BoardNodesById[customCity]?.name} · {`+$${extractPlan.net}`}
                            </button>
                        {:else if customCity && extractProblem}
                            <!-- The route reaches a city but can't be sold: say why instead of asking for more stops -->
                            <span class="text-xs font-semibold text-[#ff8a7a]">{extractProblem}</span>
                        {:else}
                            <span class="text-xs text-[#c9a961]">Click the next stop on the map.</span>
                        {/if}
                        <button
                            type="button"
                            disabled={gameSession.extractCustomRoute.length <= 1}
                            onclick={() => gameSession.undoCustomRouteStep()}
                            class="rv-quiet text-xs"
                        >
                            Undo step
                        </button>
                        <button
                            type="button"
                            onclick={() => gameSession.cancelModifyRoute()}
                            class="rv-quiet text-xs"
                        >
                            Cancel
                        </button>
                    </div>
                {:else if extractNodeId && extractToken?.ore === OreKind.Gold}
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="text-xs text-[#c9a961]">Sell to:</span>
                        {#each [DeliveryCityId.Dornoch, DeliveryCityId.Manor] as cityId (cityId)}
                            {@const preview = activeId
                                ? planExtraction(gameState, activeId, { nodeId: extractNodeId, cityId })
                                : undefined}
                            <button
                                type="button"
                                disabled={preview === undefined || typeof preview === 'string'}
                                onclick={() => gameSession.selectExtractCity(cityId)}
                                onmouseenter={() => (gameSession.extractHoverCityId = cityId)}
                                onmouseleave={() => (gameSession.extractHoverCityId = undefined)}
                                class="rv-btn text-xs"
                                style="--accent: {CityRouteColors[cityId]};"
                            >
                                {BoardNodesById[cityId]?.name}
                                {#if preview !== undefined && typeof preview !== 'string'}
                                    · {preview.net < 0 ? '-' : '+'}{`$${Math.abs(preview.net)}`}
                                {/if}
                            </button>
                        {/each}
                        <button
                            type="button"
                            onclick={() => gameSession.startModifyRoute()}
                            class="rv-quiet text-xs"
                        >
                            Modify
                        </button>
                    </div>
                {/if}
                <!-- Sale summary for the city being hovered or picked (Justin, 2026-11-23) -->
                {#if extractNodeId && extractToken}
                {@const hoverPlan =
                    extractNodeId && activeId && gameSession.extractHoverCityId && !gameSession.extractCustomRoute
                        ? planExtraction(gameState, activeId, { nodeId: extractNodeId, cityId: gameSession.extractHoverCityId })
                        : undefined}
                <!-- No hover on touch screens: with no city picked yet, show the better-paying city -->
                {@const bestCityPlan =
                    activeId && extractToken.ore === OreKind.Gold && !gameSession.extractCityId && !gameSession.extractCustomRoute
                        ? [DeliveryCityId.Dornoch, DeliveryCityId.Manor]
                              .map((cityId) => planExtraction(gameState, activeId, { nodeId: extractNodeId, cityId }))
                              .filter((plan) => typeof plan !== 'string')
                              .sort((left, right) => right.net - left.net)[0]
                        : undefined}
                {@const summary = hoverPlan && typeof hoverPlan !== 'string' ? hoverPlan : (bestCityPlan ?? extractPlan)}
                {#if summary}
                    {@const isGold = summary.ore === OreKind.Gold}
                    {@const cityName = BoardNodesById[summary.saleCityId]?.name ?? ''}
                    {@const total = summary.sale + summary.agreementBonus}
                    {@const summaryVp = isGold && activeId ? deliveryVictoryPoints(gameState, activeId, summary.saleCityId) : 0}
                    <div class="w-full max-w-md rounded-lg border border-[#8a6d3b] bg-[#2a1d10] px-3 py-2 text-sm">
                        {#if isGold}<div class="mb-1 text-[11px] uppercase tracking-widest text-[#c9a961]">Sell to {cityName}</div>{/if}
                        <div class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5">
                            <span class="text-[#e8d9b8]" style="font-family: Georgia, serif;">{isGold ? 'Gold' : 'Mana'} sale ({summary.oreCount} × ${summary.price})</span>
                            <span class="text-right font-mono">${summary.sale}</span>
                            {#if summary.agreementBonus}
                                <span class="text-[#e8d9b8]" style="font-family: Georgia, serif;">{cityName} agreement</span>
                                <span class="text-right font-mono text-[#8fd18f]">+${summary.agreementBonus}</span>
                                <span class="border-t border-[#5a4630] pt-0.5 font-bold text-white" style="font-family: Georgia, serif;">Total</span>
                                <span class="border-t border-[#5a4630] pt-0.5 text-right font-mono font-bold text-white">${total}</span>
                            {/if}
                            {#if isGold}
                                <span class="text-[#e8d9b8]" style="font-family: Georgia, serif;">Less transport</span>
                                <span class="text-right font-mono text-[#ff8a7a]">−${summary.transport}</span>
                                {#if summary.security}
                                    <span class="text-[#e8d9b8]" style="font-family: Georgia, serif;">Less scourge security</span>
                                    <span class="text-right font-mono text-[#ff8a7a]">−${summary.security}</span>
                                {/if}
                            {/if}
                            {#if summary.dragon}
                                <span class="text-[#e8d9b8]" style="font-family: Georgia, serif;">Less dragon</span>
                                <span class="text-right font-mono text-[#ff8a7a]">−${summary.dragon}</span>
                            {/if}
                            {#if summary.discount}
                                <span class="text-[#e8d9b8]" style="font-family: Georgia, serif;">Agreement discount</span>
                                <span class="text-right font-mono text-[#8fd18f]">+${summary.discount}</span>
                            {/if}
                            <span class="mt-0.5 border-t-2 border-[#c9a961] pt-1 text-base font-bold text-[#ffd166]" style="font-family: Georgia, serif;">Profit</span>
                            <span class="mt-0.5 border-t-2 border-[#c9a961] pt-1 text-right font-mono text-base font-bold {summary.net < 0 ? 'text-[#ff8a7a]' : 'text-[#ffd166]'}">{summary.net < 0 ? '−' : ''}${Math.abs(summary.net)}</span>
                        </div>
                        {#if summaryVp}<div class="mt-1 text-xs text-[#a88d5a]">+{summaryVp} VP from the {cityName} agreement</div>{/if}
                    </div>
                {/if}
                {/if}
                {#if extractPlan && extractPlan.creditCandidates.length > 1}
                    <div class="flex flex-wrap items-center gap-2 text-xs">
                        <span class="text-[#c9a961]">Credit the delivery to:</span>
                        {#each extractPlan.creditCandidates as companyId (companyId)}
                            <button
                                type="button"
                                onclick={() => gameSession.selectExtractCredit(companyId)}
                                class="rv-lift border-2 px-2 py-1 font-semibold"
                                style="background-color: {CompanyColors[companyId]}; color: {CompanyTextColors[companyId]}; border-color: transparent;"
                            >
                                {CompanyNames[companyId]}
                            </button>
                        {/each}
                    </div>
                {/if}
            </div>
        {:else if gameSession.acquireActive}
            <div class="flex flex-wrap items-center gap-3">
                <div class="inline-grid grid-flow-col auto-cols-fr gap-3">
                {#each gameSession.acquirePlans as plan (plan.choice)}
                    {@const isWeapon = plan.choice === 'weapon'}
                    {@const fromLevel = isWeapon ? (player?.weaponLevel ?? 0) : (player?.toolLevel ?? 0)}
                    {@const accent = isWeapon ? '#e0574a' : '#4fa3e0'}
                    {@const unlocksRed = hasRedUnlockAt(plan.destination, gameState.secondMap) && !player?.redMinesUnlocked}
                    {@const unlocksBlue = hasBlueUnlockAt(plan.destination) && !player?.blueMinesUnlocked}
                    {@const earnsGem =
                        (unlocksRed && unlockEarnsGem(gameState, plan.destination, 'red')) ||
                        (unlocksBlue && unlockEarnsGem(gameState, plan.destination, 'blue'))}
                    {@const hunt = huntDrawRule(plan.destination.weapon, gameState.weaponFiveAppliesThree)}
                    {@const ore = OreCapacityByToolLevel[plan.destination.tool]}
                    <button
                        type="button"
                        onclick={() => gameSession.acquire(plan.choice)}
                        class="acquire-tile flex flex-col justify-start gap-0.5 whitespace-nowrap rounded-lg border-2 px-2.5 py-1 text-left transition"
                        style="border-color: {accent}; background: linear-gradient(160deg, {accent}33, #2a1d10 65%);"
                    >
                        <span class="flex items-center gap-2 text-xs font-bold uppercase tracking-widest" style="color: {accent};">
                            {#if isWeapon}
                                <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5 3 6V3h3l11.5 11.5" /><path d="m13 19 6-6" /><path d="m16 16 4 4" /><path d="m19 21 2-2" /></svg>
                                Weapon
                            {:else}
                                <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4c3 0 6 2 7 5-3-1-6-1-9 1" /><path d="M14 4c-3 0-6 2-7 5 3-1 6-1 9 1" /><path d="m12 10-8 11" /></svg>
                                Tool
                            {/if}
                        </span>
                        {#if isWeapon}
                            {@const currentHunt = huntDrawRule(fromLevel, gameState.weaponFiveAppliesThree)}
                            {@const drawUp = (hunt?.draw ?? 0) > (currentHunt?.draw ?? 0)}
                            {@const applyUp = (hunt?.apply ?? 0) > (currentHunt?.apply ?? 0)}
                            <span class="flex items-baseline gap-2 font-mono font-black">
                                <span class="text-xl text-[#f1e6cf]">{hunt?.draw ?? '?'}<span class="ml-0.5 text-[10px] font-semibold">draw</span>{#if drawUp}<span class="ml-0.5 text-sm text-[#3ddc84]">▲</span>{/if}</span>
                                <span class="text-sm" style="color: {accent};">·</span>
                                <span class="text-xl text-[#f1e6cf]">{hunt?.apply ?? '?'}<span class="ml-0.5 text-[10px] font-semibold">apply</span>{#if applyUp}<span class="ml-0.5 text-sm text-[#3ddc84]">▲</span>{/if}</span>
                            </span>
                        {:else}
                            {@const currentOre = OreCapacityByToolLevel[fromLevel]}
                            {@const goldUp = (ore?.gold ?? 0) > (currentOre?.gold ?? 0)}
                            {@const silverUp = (ore?.silver ?? 0) > (currentOre?.silver ?? 0)}
                            <span class="flex items-baseline gap-2 font-mono font-black">
                                <span class="text-xl text-[#ffd166]">{ore?.gold ?? '?'}<span class="ml-0.5 text-[10px] font-semibold">gold</span>{#if goldUp}<span class="ml-0.5 text-sm text-[#3ddc84]">▲</span>{/if}</span>
                                <span class="text-sm" style="color: {accent};">·</span>
                                <span class="text-xl text-[#b79cf4]">{ore?.silver ?? '?'}<span class="ml-0.5 text-[10px] font-semibold">Mana</span>{#if silverUp}<span class="ml-0.5 text-sm text-[#3ddc84]">▲</span>{/if}</span>
                            </span>
                        {/if}
                        {#if unlocksRed || unlocksBlue || plan.victoryPoints > 0}
                            <span class="flex flex-wrap items-center gap-1">
                                {#if earnsGem}
                                    {@const gemBlocked = player ? gemGainBlockedReason(gameState, player.playerId) : undefined}
                                    {#if gemBlocked}
                                        <span class="rounded-full border border-[#e0b02a] px-1.5 text-[10px] font-semibold text-[#ffd166]" title="No gem: {gemBlocked}">
                                            ⚠ no gem
                                        </span>
                                    {:else}
                                        <span class="flex items-center gap-0.5 rounded-full border border-[#3ddc84] px-1.5 text-[10px] font-semibold text-[#3ddc84]">
                                            +<img src={gemIcon} alt="gem" class="h-3.5 w-auto" draggable="false" />
                                        </span>
                                    {/if}
                                {/if}
                                {#if unlocksRed}
                                    <span class="rounded-full border border-[#d3342f] px-1.5 text-[10px] font-semibold text-[#ff8a80]">Level 4 mines</span>
                                {/if}
                                {#if unlocksBlue}
                                    <span class="rounded-full border border-[#6c63d9] px-1.5 text-[10px] font-semibold text-[#b3adff]">Level 5 mines</span>
                                {/if}
                                {#if plan.victoryPoints > 0}
                                    <span class="rounded-full border border-[#ffd166] px-1.5 text-[10px] font-semibold text-[#ffd166]">+{plan.victoryPoints} VP</span>
                                {/if}
                            </span>
                        {/if}
                    </button>
                {/each}
                </div>
                {#if gameSession.acquireMode}
                    <button
                        type="button"
                        onclick={() => gameSession.clearLocalSelection()}
                        class="rv-quiet"
                    >
                        Back
                    </button>
                {/if}
                <button
                    type="button"
                    onclick={() => gameSession.passAction(ActionType.Acquire)}
                    class="rv-quiet"
                >
                    Pass
                </button>
            </div>
        {:else if gameSession.huntActive}
            {#if gameSession.huntPreviewRegion}
                <!-- Touch screens: the region's monsters and their hits before drawing -->
                {@const previewRegion = gameSession.huntPreviewRegion}
                {@const previewTargets = huntTargets(gameState, previewRegion)}
                <div class="mb-2 rounded-lg border border-[#8a6d3b] bg-[#2a1d10] p-2">
                    <div class="mb-2 text-sm font-semibold">Hunt in {regionLabel(previewRegion)}?</div>
                    <div class="flex flex-wrap items-end gap-3">
                        {#each previewTargets as target (target.id)}
                            {@const targetUrl = target.id === DragonHuntRegion ? DragonTileImageUrl : scourgeImageUrl(target.id)}
                            <div class="flex flex-col items-center gap-1">
                                {#if targetUrl}<img src={targetUrl} alt="" class="h-24 w-auto rounded" draggable="false" />{/if}
                                <span class="text-xs font-semibold">{target.hits} / {target.level} hits</span>
                            </div>
                        {:else}
                            <span class="text-xs text-[#c9a961]">No monsters here.</span>
                        {/each}
                    </div>
                    <div class="mt-2 flex gap-2">
                        <button type="button" onclick={() => gameSession.hunt(previewRegion)} class="rv-btn rv-primary">Draw</button>
                        <button type="button" onclick={() => (gameSession.huntPreviewRegion = undefined)} class="rv-quiet">Choose another</button>
                    </div>
                </div>
            {/if}
            <div class="flex flex-wrap items-center gap-2">
                {#each huntableRegions(gameState) as region (region)}
                    {@const remaining = huntTargets(gameState, region).reduce((total, target) => total + Math.max(0, target.level - target.hits), 0)}
                    <button
                        type="button"
                        onclick={() => gameSession.hunt(region)}
                        class="rv-btn text-sm {region === DragonHuntRegion ? 'rv-danger' : 'sm:hidden'}"
                    >
                        {regionLabel(region)} · {remaining}
                    </button>
                {/each}
                {#if gameSession.huntMode}
                    <button
                        type="button"
                        onclick={() => gameSession.clearLocalSelection()}
                        class="rv-quiet"
                    >
                        Back
                    </button>
                {/if}
                <button
                    type="button"
                    onclick={() => gameSession.passAction(ActionType.Hunt)}
                    class="rv-quiet"
                >
                    Pass
                </button>
            </div>
        {:else if gameSession.trackActive}
            {@const limits = layTrackLimits(gameState)}
            <div class="flex flex-wrap items-center gap-3">
                <span>
                    Lay Track: <strong>{limits.tracksLeft}</strong> left.
                    {#if gameSession.trackCompanyId}
                        Open the <strong>Map</strong> tab and click a glowing box (cost comes from the company treasury).
                    {:else}
                        Choose a railroad.
                    {/if}
                </span>
                {#each limits.allowedCompanyIds as companyId (companyId)}
                    {@const company = gameState.getCompany(companyId)}
                    {@const options = buildableBoxes(gameState, companyId).length}
                    <button
                        type="button"
                        disabled={options === 0}
                        onclick={() => gameSession.selectTrackCompany(companyId)}
                        class="rv-lift border-2 px-2 py-1 text-xs font-semibold disabled:opacity-40"
                        style="background-color: {CompanyColors[companyId]}; color: {CompanyTextColors[companyId]}; border-color: {gameSession.trackCompanyId === companyId ? '#ffd166' : 'transparent'};"
                        title={options === 0 ? 'No affordable track to lay' : `${options} places to build`}
                    >
                        {CompanyNames[companyId]} · {`$${company.treasury}`}
                    </button>
                {/each}
                <button type="button" onclick={() => gameSession.passAction(ActionType.LayTrack)} class="rv-quiet">Pass</button>
            </div>
        {:else if !gameSession.investPickerOpen}
        <div class="mb-3 flex flex-wrap items-end gap-4 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:pb-1 max-sm:*:shrink-0">
            {#if gameState.immediateCardId}
                <div class="flex flex-col items-center gap-1">
                    <button
                        type="button"
                        class="block overflow-hidden rounded border-2 border-[#ffd166] shadow-[0_0_14px_rgba(255,209,102,0.6)]"
                        onclick={() => gameSession.zoomCard(gameState.immediateCardId ?? '', cardImageUrl(gameState.immediateCardId ?? ''))}
                    >
                        <img src={cardImageUrl(gameState.immediateCardId)} alt={gameState.immediateCardId} class="block h-[160px] w-auto max-sm:h-[112px]" draggable="false" />
                    </button>
                    <span class="text-[11px] font-semibold uppercase tracking-wide text-[#ffd166]">Bonus action</span>
                </div>
            {:else if gameState.borrowedCardId}
                <div class="flex flex-col items-center gap-1">
                    <button
                        type="button"
                        class="block overflow-hidden rounded border-2 border-[#3f7fb8]"
                        onclick={() => gameSession.zoomCard(gameState.borrowedCardId ?? '', cardImageUrl(gameState.borrowedCardId ?? ''))}
                    >
                        <img src={cardImageUrl(gameState.borrowedCardId)} alt={gameState.borrowedCardId} class="block h-[160px] w-auto max-sm:h-[112px]" draggable="false" />
                    </button>
                </div>
            {/if}
            {#each player.tableau as cardId, index (cardId)}
                {#if player.pawnIndex === index && !gameState.immediateCardId}
                    <div class="flex flex-col items-center gap-1">
                        <div class="relative">
                        {#if player.pawnIndex === index}
                            <div class="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2">
                                <Pawn fill={playerColor} height={72} />
                            </div>
                        {/if}
                            <button
                                type="button"
                                class="tableau-card relative z-10 block overflow-hidden rounded border-2 border-[#4a3620] {mirrorPulse(cardId)}"
                                onclick={() => gameSession.zoomCard(cardId, thumbUrl(cardId))}
                                onpointerenter={(event) => gameSession.pointAtCard(event, cardId)}
                                onpointerleave={(event) => gameSession.pointAtCard(event, undefined)}
                            >
                                <StackedUnder underUrl={stackedUnderUrl(cardId)} class="h-[76px] max-sm:h-[53px]" imageClass="h-[160px] w-auto max-sm:h-[112px]" />
                                <img src={thumbUrl(cardId)} alt={cardLabel(cardId)} class="block h-[160px] w-auto max-sm:h-[112px]" draggable="false" />
                                {#if cardId === StartingPlayerCardId && player}<MatGems gems={player.gems} />{/if}
                            </button>
                        </div>
                    </div>
                {/if}
            {/each}
        </div>
        {#if gameSession.claimableNodeIds.length > 0}
            <div class="mb-2 text-xs text-[#c9a961]">
                Open the <strong>Map</strong> tab and click a glowing mine to claim it (cost = mine level).
            </div>
        {/if}
        <div class="flex flex-wrap items-center gap-2">
            {#if validTypes.includes(ActionType.Tax)}
                <button
                    type="button"
                    onclick={() => gameSession.tax()}
                    class="rv-btn rv-primary"
                    title="Tuck the $1 market card under your mat and collect {`$${taxIncome}`}"
                >
                    Tax (+{`$${taxIncome}`})
                </button>
            {/if}
            {#if validTypes.includes(ActionType.Invest)}
                <button
                    type="button"
                    onclick={() => gameSession.toggleInvestPicker()}
                    class="rv-btn rv-primary"
                    style="filter: {gameSession.investPickerOpen ? 'brightness(0.75)' : 'none'};"
                >
                    Invest
                </button>
            {/if}
            {#if validTypes.includes(ActionType.LayTrack) && !gameSession.trackActive}
                <button
                    type="button"
                    onclick={() => gameSession.startTrackMode()}
                    class="rv-btn rv-primary"
                    title="Lay railroad track on the Map"
                >
                    Lay Track
                </button>
            {/if}
            {#if validTypes.includes(ActionType.ExtractAndSell) && !gameSession.extractActive}
                <button
                    type="button"
                    onclick={() => gameSession.startExtractMode()}
                    class="rv-btn rv-primary"
                    title="Extract and sell one of your mines"
                >
                    Extract &amp; Sell
                </button>
            {/if}
            {#if validTypes.includes(ActionType.Hunt) && !gameSession.huntActive}
                <button
                    type="button"
                    onclick={() => gameSession.startHuntMode()}
                    class="rv-btn rv-primary"
                    title="Hunt scourges"
                >
                    Hunt
                </button>
            {/if}
            {#if validTypes.includes(ActionType.Acquire) && !gameSession.acquireActive}
                <button
                    type="button"
                    onclick={() => gameSession.startAcquireMode()}
                    class="rv-btn rv-primary"
                    title="Advance your weapon or tool"
                >
                    Acquire
                </button>
            {/if}
            {#if validTypes.includes(ActionType.EndTurn)}
                <button
                    type="button"
                    onclick={() => (gameSession.autoActionKind ? gameSession.passAction(gameSession.autoActionKind) : gameSession.endTurn())}
                    class="rv-quiet"
                >
                    Pass
                </button>
            {/if}
        </div>
        {:else}
            <div class="flex flex-wrap items-end gap-4 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:pb-1 max-sm:*:shrink-0">
                {#each gameState.market.slots as cardId, slotIndex (cardId)}
                    {@const card = getCard(cardId)}
                    {@const cost = investCost(gameState, slotIndex)}
                    {@const affordable = cost !== undefined && cost <= player.money}
                    <div class="flex flex-col items-center gap-1">
                        <button
                            type="button"
                            onclick={() => gameSession.clickMarketCard(slotIndex, cardId, cardImageUrl(cardId))}
                            onpointerenter={(event) => gameSession.pointAtCard(event, cardId)}
                            onpointerleave={(event) => gameSession.pointAtCard(event, undefined)}
                            class="market-card tableau-card block overflow-hidden rounded border-2 border-[#8a6d3b] shadow-md {mirrorPulse(cardId)}"
                            title={affordable ? 'Click to buy' : 'Not enough money'}
                        >
                            <img src={cardImageUrl(cardId)} alt={cardLabel(cardId)} class="block h-[266px] w-auto max-sm:h-[190px]" draggable="false" />
                        </button>
                        <button
                            type="button"
                            disabled={!affordable}
                            onclick={() => gameSession.invest(slotIndex)}
                            class="rv-btn rv-primary text-xs"
                            title={affordable ? 'Buy this card' : 'Not enough money'}
                        >
                            {`Buy $${cost ?? '?'}`}
                        </button>
                    </div>
                {/each}
                <button
                    type="button"
                    onclick={() => gameSession.clearLocalSelection()}
                    class="rv-quiet"
                >
                    Back
                </button>
            </div>
        {/if}
    {:else if gameState.machineState === MachineState.Hunt && gameState.pendingHunt}
        {@const pending = gameState.pendingHunt}
        {@const targets = gameSession.huntTargetsForPending}
        <div class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span class="font-semibold">Hunt: {regionLabel(pending.region)}</span>
            <span class="text-xs text-[#c9a961]">
                Apply up to {Math.min(pending.apply, pending.drawn.length)} of the {pending.drawn.length} drawn.
            </span>
            <button type="button" class="hunt-help" onclick={() => gameSession.openAid('hunting')} title="How hunting works" aria-label="How hunting works">?</button>
        </div>
        <div class="flex flex-wrap items-center gap-3">
            {#each pending.drawn as kind, index (index)}
                {@const selected = gameSession.huntSelected.includes(index)}
                {@const focused = gameSession.huntFocusHit === index && selected}
                {@const url = weaponTokenImageUrl(kind, gameSession.gameState.bonusTokenCash)}
                {@const cashOffered = gameState.bonusTokenCash && isBonusToken(kind)}
                {@const takingCash = gameSession.huntCashIndexes.includes(index) && selected}
                <div class="flex flex-col items-center gap-1">
                <button
                    type="button"
                    onclick={() => gameSession.toggleHuntToken(index)}
                    class="relative rounded-full border-4 p-0.5 transition"
                    style="border-color: {focused ? '#ff8a5c' : selected ? '#ffd166' : 'transparent'}; box-shadow: {focused ? '0 0 14px 3px rgba(255, 138, 92, 0.8)' : 'none'}; opacity: {selected || gameSession.huntSelected.length < Math.min(pending.apply, pending.drawn.length) ? 1 : 0.5};"
                >
                    {#if url}
                        <img src={url} alt={kind} class="block h-[72px] w-[72px]" draggable="false" />
                    {:else}
                        <span class="block h-[72px] w-[72px]">{kind}</span>
                    {/if}
                </button>
                {#if cashOffered}
                    <!-- Every bonus token can be taken as $3 instead (newer games) -->
                    <button
                        type="button"
                        onclick={() => gameSession.takeHuntCash(index)}
                        class="rounded-full border px-2 py-0.5 text-[11px] font-semibold {takingCash ? 'border-[#ffd166] bg-[#ffd166] text-[#1b140c]' : 'border-[#c9a961] text-[#ffd166] hover:bg-[#3a2a17]'}"
                    >
                        {takingCash ? '✓ $3' : 'Take $3'}
                    </button>
                {/if}
                </div>
            {/each}
            <button
                type="button"
                disabled={!gameSession.huntReady}
                onclick={() => gameSession.resolveHunt()}
                class="rv-btn rv-primary"
                title={gameSession.huntReady ? undefined : 'Tap a token to choose it first'}
            >
                Apply
            </button>
            <button type="button" onclick={() => gameSession.resolveHuntApplyingNone()} class="rv-quiet" title="Apply none of the drawn tokens; they go back in the bag">
                Apply none
            </button>
        </div>
        {@const huntPlayerId = gameState.activePlayerIds[0]}
        {#if gameState.bonusTokenCash}
            <!-- Newer games: each chosen bonus token can be used or taken as $3 -->
            {@const chosenBonuses = gameSession.huntSelected.filter((index) => isBonusToken(pending.drawn[index]!))}
            {#each chosenBonuses as index (index)}
                {@const kind = pending.drawn[index]!}
                {@const cash = gameSession.huntCashIndexes.includes(index)}
                {@const url = weaponTokenImageUrl(kind, true)}
                <div class="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-[#8a6d3b] bg-[#2a1d10] px-2 py-1">
                    {#if url}<img src={url} alt={kind} class="h-9 w-9 rounded-full" draggable="false" />{/if}
                    <div class="inline-flex overflow-hidden rounded-full border border-[#c9a961] text-xs">
                        <button type="button" onclick={() => cash && gameSession.toggleHuntCash(index)} class="px-3 py-1 {cash ? 'text-[#c9a961]' : 'bg-[#c9a961] font-semibold text-[#1b140c]'}">
                            {kind === WeaponTokenKind.BonusGold ? (gameState.gainMineBonus ? 'Gain a mine' : 'Claim a level 2 mine') : 'Use it'}
                        </button>
                        <button type="button" onclick={() => !cash && gameSession.toggleHuntCash(index)} class="px-3 py-1 {cash ? 'bg-[#c9a961] font-semibold text-[#1b140c]' : 'text-[#c9a961]'}">
                            Take $3
                        </button>
                    </div>
                    {#if kind === WeaponTokenKind.BonusGold && !cash && huntPlayerId}
                        {@const open = freeBonusClaimMineIds(gameState, huntPlayerId)}
                        {#if open.length === 0}
                            <span class="text-xs text-[#ff8a7a]">{gameState.gainMineBonus ? 'No mine you can gain' : 'No open level 2 gold mine to claim'}: take $3 instead.</span>
                        {:else}
                            <span class="text-xs text-[#c9a961]">Pick the mine:</span>
                            {#each open as nodeId (nodeId)}
                                <button
                                    type="button"
                                    onclick={() => (gameSession.huntClaimNodeId = nodeId)}
                                    class="rounded-full border px-2 py-0.5 text-xs {gameSession.huntClaimNodeId === nodeId ? 'border-[#ffd166] bg-[#ffd166] font-semibold text-[#1b140c]' : 'border-[#8a6d3b] text-[#e8d9b8] hover:border-[#ffd166]'}"
                                >
                                    {BoardNodesById[nodeId]?.name ?? nodeId}{gameState.gainMineBonus ? ` (${gameState.board.mines[nodeId]?.token?.level ?? '?'})` : ''}
                                </button>
                            {/each}
                        {/if}
                    {/if}
                </div>
            {/each}
        {/if}
        {@const bonusWarnings = huntPlayerId
            ? huntBonusWarnings(gameState, huntPlayerId, gameSession.huntSelected.filter((index) => !gameSession.huntCashIndexes.includes(index)).map((index) => pending.drawn[index]!))
            : []}
        {#each bonusWarnings as warning (warning)}
            <div class="mt-2 rounded-md border border-[#e0b02a] bg-[#e0b02a]/15 px-2 py-1 text-xs text-[#ffd166]">
                ⚠ {warning}. The token still goes on the dragon tracker.
            </div>
        {/each}
        {#if pending.drawn.includes(WeaponTokenKind.Hit) && targets.length > 0}
            <div class="mt-3 flex flex-wrap items-end gap-3">
                {#each targets as target (target.id)}
                    {@const targetUrl = target.id === DragonHuntRegion ? DragonTileImageUrl : scourgeImageUrl(target.id)}
                    {@const assigned = gameSession.huntAssignedCount(target.id)}
                    {@const killed = target.hits + assigned >= target.level}
                    <button
                        type="button"
                        disabled={gameSession.huntFocusHit === undefined}
                        onclick={() => gameSession.assignFocusedHit(target.id)}
                        class="relative flex flex-col items-center gap-1 rounded border-2 p-1 transition enabled:hover:border-[#ffd166]"
                        style="border-color: {assigned > 0 ? '#ffd166' : '#8a6d3b'};"
                    >
                        {#if targetUrl}
                            <img
                                src={targetUrl}
                                alt={target.id}
                                class="block h-[110px] w-auto rounded"
                                style="filter: {killed && assigned > 0 ? 'grayscale(0.6) brightness(0.7)' : 'none'};"
                                draggable="false"
                            />
                        {/if}
                        <span class="flex gap-0.5">
                            {#each Array.from({ length: target.level }, (_, pip) => pip) as pip (pip)}
                                <span
                                    class="block h-2.5 w-2.5 rounded-full border border-[#1a120b]"
                                    style="background-color: {pip < target.hits ? '#d3342f' : pip < target.hits + assigned ? '#ffd166' : '#3a2a17'};"
                                ></span>
                            {/each}
                        </span>
                        {#if killed && assigned > 0}
                            <span class="absolute inset-x-0 top-1/3 text-center text-sm font-black uppercase tracking-widest text-[#ff8a80]">Killed</span>
                        {/if}
                    </button>
                {/each}
            </div>
        {/if}
    {:else if gameState.machineState === MachineState.BonusInvest}
        <div class="flex flex-wrap items-end gap-4 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:pb-1 max-sm:*:shrink-0">
            {#each gameState.market.slots as cardId, slotIndex (cardId)}
                {@const card = getCard(cardId)}
                {@const cost = investCost(gameState, slotIndex)}
                {@const affordable = cost !== undefined && cost <= player.money}
                <div class="flex flex-col items-center gap-1">
                    <button
                        type="button"
                        onclick={() => gameSession.clickMarketCard(slotIndex, cardId, cardImageUrl(cardId))}
                        onpointerenter={(event) => gameSession.pointAtCard(event, cardId)}
                        onpointerleave={(event) => gameSession.pointAtCard(event, undefined)}
                        class="market-card tableau-card block overflow-hidden rounded border-2 border-[#8a6d3b] shadow-md {mirrorPulse(cardId)}"
                        title={affordable ? 'Click to buy' : 'Not enough money'}
                    >
                        <img src={cardImageUrl(cardId)} alt={cardLabel(cardId)} class="block h-[266px] w-auto max-sm:h-[190px]" draggable="false" />
                    </button>
                    <button
                        type="button"
                        disabled={!affordable}
                        onclick={() => gameSession.invest(slotIndex)}
                        class="rv-btn rv-primary text-xs"
                    >
                        {`Buy $${cost ?? '?'}`}
                    </button>
                </div>
            {/each}
            <button
                type="button"
                onclick={() => gameSession.skipBonusInvest()}
                class="rv-quiet"
            >
                Skip
            </button>
        </div>
    {:else if gameState.machineState === MachineState.ChooseShare && gameState.pendingShare}
        <div class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span class="font-semibold">Choose a railroad share.</span>
            <span class="text-xs text-[#c9a961]">
                The card's price ({`$${gameState.pendingShare.amount}`}) goes to that railroad's treasury.
            </span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
            {#each gameState.pendingShare.companyIds as companyId (companyId)}
                {@const company = gameState.getCompany(companyId)}
                {@const url = shareImageUrl(companyId, company.nextShareIndex, company.sharesFlipped)}
                <button
                    type="button"
                    onclick={() => gameSession.chooseShare(companyId)}
                    class="flex flex-col items-center gap-1 rounded border-2 border-transparent p-1 hover:border-[#ffd166]"
                    title="{CompanyNames[companyId]} share #{company.nextShareIndex + 1} (×{company.multiplierForShare(company.nextShareIndex)})"
                >
                    {#if url}
                        <img src={url} alt="{CompanyNames[companyId]} share" class="block h-[106px] w-auto rounded shadow-md" draggable="false" />
                    {/if}
                </button>
            {/each}
        </div>
    {:else if gameState.machineState === MachineState.PointBuy && pointBuyCard}
        {@const feastUrl = gameState.pointBuy?.cardId ? cardImageUrl(gameState.pointBuy.cardId) : undefined}
        {@const cost = feastPointBuyCost(gameState, pointBuyCard)}
        {@const vpEach = pointBuyCard.pointBuyVictoryPoints}
        {@const moneyAfter = player.money + convertCash - bundles * cost}
        <!-- Feast point buy: the Feast card, an optional share to cash in, and a VP stepper -->
        <div class="point-buy flex flex-wrap items-start gap-4 rounded-xl border border-[#8a6d3b] p-3">
            {#if feastUrl}
                <img src={feastUrl} alt={feastName(pointBuyCard.era)} class="h-44 w-auto rounded-lg shadow-lg" draggable="false" />
            {/if}
            <div class="flex min-w-[16rem] flex-1 flex-col gap-3">
                <div>
                    <div class="text-[11px] uppercase tracking-[0.18em] text-[#c9a961]">{feastName(pointBuyCard.era)}</div>
                    <div class="text-xl font-semibold text-[#f8ecd2]" style="font-family: Georgia, 'Times New Roman', serif;">Buy victory points</div>
                    <div class="mt-1 inline-flex items-center gap-2 rounded-full border border-[#c9a961] bg-[#3a2a17] px-3 py-0.5 text-sm font-semibold text-[#ffd166]">
                        ${cost} <span class="text-[#c9a961]">→</span> {vpEach} VP
                        <span class="text-xs font-normal text-[#c9a961]">as many times as you like</span>
                    </div>
                </div>

                {#if player.shares.length > 0}
                    <div>
                        <div class="mb-1 text-xs text-[#c9a961]">You may cash in one share first. It leaves the game.</div>
                        <div class="flex flex-wrap gap-2">
                            {#each player.shares as share (`${share.companyId}-${share.shareIndex}`)}
                                {@const company = gameState.getCompany(share.companyId)}
                                {@const url = shareImageUrl(share.companyId, share.shareIndex, company.sharesFlipped)}
                                {@const selected =
                                    gameSession.pointBuyConvertShare?.companyId === share.companyId &&
                                    gameSession.pointBuyConvertShare?.shareIndex === share.shareIndex}
                                <button
                                    type="button"
                                    onclick={() => gameSession.toggleConvertShare({ companyId: share.companyId, shareIndex: share.shareIndex })}
                                    class="share-option flex flex-col items-center gap-1 rounded-lg p-1"
                                    class:selected
                                >
                                    {#if url}
                                        <img src={url} alt="{CompanyNames[share.companyId]} share" class="block h-[90px] w-auto rounded shadow-md" draggable="false" />
                                    {/if}
                                    <span class="text-[11px] font-semibold {selected ? 'text-[#ffd166]' : 'text-[#e8d9b8]'}">
                                        {CompanyAbbreviations[share.companyId]} #{share.shareIndex + 1} · +${company.multiplierForShare(share.shareIndex) * company.value}
                                    </span>
                                </button>
                            {/each}
                        </div>
                    </div>
                {/if}

                <div class="flex flex-wrap items-center gap-4">
                    <div class="flex items-center gap-3">
                        <button type="button" disabled={bundles <= 0} onclick={() => gameSession.setPointBuyBundles(bundles - 1)} class="stepper" aria-label="Buy fewer">−</button>
                        <div class="min-w-[6.5rem] text-center">
                            <div class="text-3xl font-bold leading-none text-[#ffd166]">{bundles * vpEach} VP</div>
                            <div class="mt-1 text-xs text-[#c9a961]">{bundles} × for ${bundles * cost}</div>
                        </div>
                        <button type="button" disabled={bundles >= maxBundles} onclick={() => gameSession.setPointBuyBundles(bundles + 1)} class="stepper" aria-label="Buy more">+</button>
                    </div>
                    <div class="flex flex-col gap-0.5 text-sm">
                        <span class="text-[#c9a961]">Money <span class="font-semibold text-[#f1e6cf]">${player.money}</span>{#if convertCash} <span class="text-[#8fd18f]">+${convertCash}</span>{/if} → <span class="font-semibold {moneyAfter < player.money ? 'text-[#f1e6cf]' : 'text-[#8fd18f]'}">${moneyAfter}</span></span>
                        <span class="text-xs text-[#a88d5a]">Up to {maxBundles * vpEach} VP with what you have</span>
                    </div>
                    <button
                        type="button"
                        onclick={() => {
                            gameSession.setPointBuyBundles(bundles)
                            gameSession.submitPointBuy()
                        }}
                        class="rv-btn rv-primary ms-auto px-5"
                    >
                        {bundles === 0 && !gameSession.pointBuyConvertShare ? 'Pass' : bundles === 0 ? 'Cash in share' : `Buy ${bundles * vpEach} VP`}
                    </button>
                </div>
            </div>
        </div>
    {/if}
</div>

<style>
    .hunt-help {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        border: 1px solid #8a6d3b;
        border-radius: 9999px;
        font-size: 14px;
        font-weight: 700;
        line-height: 1;
        color: #ffd166;
        background: rgba(0, 0, 0, 0.25);
    }
    .hunt-help:hover {
        border-color: #ffd166;
    }

    /* Live play: the card the playing player has picked, as watchers see it. */
    .move-picked {
        box-shadow: 0 0 0 4px #ffd166, 0 0 18px 8px rgba(255, 209, 102, 0.85);
    }
    /* Tableau cards pulse on hover like market cards; in Live play, watchers see the card the player points at pulse. */
    /* Hovering a card nudges it up, like the gem action buttons */
    .tableau-card {
        transition: transform 120ms ease, box-shadow 120ms ease;
    }
    .tableau-card:not(:disabled):hover {
        transform: translateY(-3px);
        box-shadow: 0 6px 14px rgba(0, 0, 0, 0.45);
    }
    .mirror-pulse {
        animation: tableau-card-pulse 1.2s ease-in-out infinite;
    }
    @keyframes tableau-card-pulse {
        0% {
            box-shadow: 0 0 0 0 rgba(255, 214, 110, 0.9);
        }
        70% {
            box-shadow: 0 0 0 10px rgba(255, 214, 110, 0);
        }
        100% {
            box-shadow: 0 0 0 0 rgba(255, 214, 110, 0);
        }
    }

    .acquire-tile:hover {
        transform: translateY(-2px);
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.45);
        filter: brightness(1.12);
    }

    .point-buy {
        background: linear-gradient(180deg, rgba(58, 42, 23, 0.92), rgba(30, 21, 12, 0.92));
        box-shadow: inset 0 1px 0 rgba(255, 209, 102, 0.15), 0 4px 14px rgba(0, 0, 0, 0.35);
    }
    .share-option {
        border: 2px solid transparent;
        transition: transform 0.15s ease, border-color 0.15s ease;
    }
    .share-option:hover {
        transform: translateY(-3px);
    }
    .share-option.selected {
        border-color: #ffd166;
        box-shadow: 0 0 12px rgba(255, 209, 102, 0.45);
    }
    .stepper {
        width: 2.4rem;
        height: 2.4rem;
        border-radius: 9999px;
        border: 2px solid #c9a961;
        background: #2a1d10;
        color: #ffd166;
        font-size: 1.4rem;
        font-weight: 700;
        line-height: 1;
        transition: background 0.15s ease, transform 0.1s ease;
    }
    .stepper:not(:disabled):hover {
        background: #4a3418;
    }
    .stepper:not(:disabled):active {
        transform: scale(0.94);
    }
    .stepper:disabled {
        opacity: 0.35;
        cursor: default;
    }
</style>
