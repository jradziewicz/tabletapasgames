<script lang="ts">
    import { BattleAxeCenter, BattleAxePath } from '$lib/utils/battleAxe.js'
    import {
        DragonLevel,
        BoardArtSize,
        DummyPlayerId,
        BoardBoxLocations,
        BoxSize,
        BoardNodes,
        BoardNodesById,
        ActionType,
        buildableBoxes as buildableBoxesFor,
        claimableMineIds,
        remainingActionKinds,
        CardActionKind,
        MachineState as BoardMachineState,
        type CompanyId as BoardCompanyId,
        CompanyIds,
        CompanyId,
        DeliveryCityId,
        planExtraction,
        gemSupplyLeft,
        MineTier,
        MineTokensById,
        RedRestrictedMineLevel,
        BlueRestrictedMineLevel,
        NodeKind,
        OreKind,
        RegionIds,
        RegionNames,
        ScourgeDefinitionsById,
        huntTargets,
        huntableRegions,
        type PlacedScourge,
        type RegionId,
        SharesPerCompany,
        TrackValueByCubeCount,
        isMineNode,
        type BoardNode,
        type MineSite
    } from '@tabletop/rocky-ventures'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CompanyColors } from '$lib/utils/companyDisplay.svelte.js'
    import { CompanyBoardLayouts } from '$lib/utils/companyBoardLayout.js'
    import { shareImageUrl } from '$lib/utils/shareImages.js'
    import { mineTokenBackImageUrl, mineTokenImageUrl } from '$lib/utils/tokenImages.js'
    import { cardBackImageUrl, cardImageUrl } from '$lib/utils/cardImages.js'
    import { DrawPileBox, MarketSlotBoxes, type MarketSlotBox } from '$lib/utils/marketLayout.js'
    import { CityRouteColors, routePolylinePoints } from '$lib/utils/routePath.js'
    import { deliveryVictoryPoints } from '$lib/utils/deliveryPoints.js'
    import { DummyColor } from '$lib/utils/dummyDisplay.js'
    import { GemHexRadius, GemTrackFillOrder, hexagonPoints } from '$lib/utils/gemTrack.js'
    import { GridRegion, gridCellPosition, victoryPointPosition } from '$lib/utils/trackLayout.js'
    import { scourgeImageUrl } from '$lib/utils/scourgeImages.js'
    import { agreementImageUrl, agreementTooltip } from '$lib/utils/agreementImages.js'
    import { AgreementBoxes } from '$lib/utils/agreementBoxLayout.js'
    import {
        ScourgeBoxes,
        ScourgeCardHeight,
        ScourgeCardWidth,
        ScourgeFanGap,
        ScourgeStackStep
    } from '$lib/utils/scourgeBoxLayout.js'
    import { boardImageUrl } from '$lib/utils/boardImage.js'
    import { DragonTileImageUrl } from '$lib/utils/dragonImages.js'
    import { RegionMapBounds, RegionRuns, regionAt, regionLabelPoint } from '$lib/utils/regionMap.js'

    const gameSession = getGameSession()

    let boardSvg: SVGSVGElement | undefined = $state()
    let huntHoverRegion: RegionId | undefined = $state()
    const huntPickRegions: RegionId[] = $derived(
        gameSession.huntActive && gameSession.seesActiveView && !gameSession.isViewingHistory
            ? RegionIds.filter((region) => huntableRegions(gameSession.gameState).includes(region))
            : []
    )

    function huntRegionAt(event: MouseEvent): RegionId | undefined {
        const matrix = boardSvg?.getScreenCTM()
        if (!matrix) {
            return undefined
        }
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
        const region = regionAt({ x: point.x, y: point.y })
        return region && huntPickRegions.includes(region) ? region : undefined
    }

    function remainingHuntValue(region: string): number {
        return huntTargets(gameSession.gameState, region).reduce(
            (total, target) => total + Math.max(0, target.level - target.hits),
            0
        )
    }

    const mineNodes = BoardNodes.filter(isMineNode)
    const board = $derived(gameSession.gameState.board)
    const companies = $derived(gameSession.gameState.companies)
    const players = $derived.by(() => {
        const discs = gameSession.gameState.players.map((player) => ({
            playerId: player.playerId,
            weaponLevel: player.weaponLevel,
            toolLevel: player.toolLevel,
            victoryPoints: player.victoryPoints,
            color: gameSession.colors.getPlayerUiColor(player.playerId)
        }))
        const dummy = gameSession.gameState.dummy
        if (dummy) {
            discs.push({
                playerId: DummyPlayerId,
                weaponLevel: dummy.weaponLevel,
                toolLevel: dummy.toolLevel,
                victoryPoints: dummy.victoryPoints,
                color: DummyColor
            })
        }
        return discs
    })

    const PlayerDiscRadius = 11
    const VictoryPointDiscRadius = PlayerDiscRadius * 2

    // Players sharing a cell or track space fan out slightly so every disc stays visible.
    function stackOffset(index: number, count: number, scale = 1): { dx: number; dy: number } {
        if (count <= 1) {
            return { dx: 0, dy: 0 }
        }
        const spread = 9 * scale
        return { dx: (index - (count - 1) / 2) * spread, dy: (index - (count - 1) / 2) * -spread * 0.6 }
    }

    const gridGroups = $derived.by(() => {
        const groups = new Map<string, string[]>()
        for (const player of players) {
            const key = `${player.weaponLevel},${player.toolLevel}`
            groups.set(key, [...(groups.get(key) ?? []), player.playerId])
        }
        return groups
    })

    // Battle axe tokens sit on the score track at each player's hit total (newer games).
    const axeGroups = $derived.by(() => {
        const groups = new Map<number, string[]>()
        if (!gameSession.gameState.huntHitsScoreAtFeasts) return groups
        for (const player of gameSession.gameState.players) {
            const key = ((player.huntHits ?? 0) % 100 + 100) % 100
            groups.set(key, [...(groups.get(key) ?? []), player.playerId])
        }
        return groups
    })

    const victoryPointGroups = $derived.by(() => {
        const groups = new Map<number, string[]>()
        for (const player of players) {
            const key = ((player.victoryPoints % 100) + 100) % 100
            groups.set(key, [...(groups.get(key) ?? []), player.playerId])
        }
        return groups
    })

    const MineTokenRadius = 24
    const gemsLeft = $derived(gemSupplyLeft(gameSession.gameState))

    // Live play: watchers see the spots the current player is choosing between, glowing big.
    const watching = $derived(
        gameSession.livePlay && !gameSession.isMyTurn && !gameSession.isViewingHistory ? gameSession.watchedSelection : undefined
    )
    const watchColor = $derived(
        gameSession.gameState.activePlayerIds[0] ? gameSession.colors.getPlayerUiColor(gameSession.gameState.activePlayerIds[0]) : '#ffd166'
    )
    const watchBoxes = $derived(
        watching?.trackCompanyId ? buildableBoxesFor(gameSession.gameState, watching.trackCompanyId as BoardCompanyId) : []
    )
    const watchMineIds = $derived.by(() => {
        const state = gameSession.gameState
        const activeId = state.activePlayerIds[0]
        if (!gameSession.livePlay || gameSession.isMyTurn || !activeId || state.machineState !== BoardMachineState.TakeActions) return []
        const remaining = remainingActionKinds(state)
        const claimNext = state.actionsInOrder ? remaining[0] === CardActionKind.ClaimMine : remaining.includes(CardActionKind.ClaimMine)
        return claimNext ? claimableMineIds(state, activeId) : []
    })
    const watchNodeIds = $derived(
        [watching?.extractNodeId, watching?.extractCityId].filter(
            (id) => id !== undefined
        ) as string[]
    )

    let previousSlots: string[] | undefined
    let previousRevealed: Set<string> | undefined
    let highlightTimer: ReturnType<typeof setTimeout> | undefined
    let newCardIds: string[] = $state([])
    let newMineIds: string[] = $state([])

    $effect(() => {
        const slots = gameSession.gameState.market.slots.map((slot) => slot)
        const revealed = new Set(
            Object.values(gameSession.gameState.board.mines)
                .filter((site) => site.token !== undefined)
                .map((site) => site.nodeId)
        )
        const priorSlots = previousSlots
        const priorRevealed = previousRevealed
        previousSlots = slots
        previousRevealed = revealed
        if (!priorSlots || !priorRevealed || gameSession.isViewingHistory) {
            return
        }
        const addedCards = slots.filter((id) => id !== undefined && !priorSlots.includes(id))
        const addedMines = [...revealed].filter((nodeId) => !priorRevealed.has(nodeId))
        if (addedCards.length === 0 && addedMines.length === 0) {
            return
        }
        newCardIds = addedCards
        newMineIds = addedMines
        clearTimeout(highlightTimer)
        highlightTimer = setTimeout(() => {
            newCardIds = []
            newMineIds = []
        }, 3600)
    })
    const activePlayerColor = $derived.by(() => {
        const playerId = gameSession.gameState.activePlayerIds[0]
        return playerId ? gameSession.colors.getPlayerBgColorValue(playerId) : '#ffd166'
    })
    const CubeSize = 24
    const ShareCardWidth = 110
    const ShareCardHeight = 67
    const ShareSplayStep = 118


    function mineSite(node: BoardNode): MineSite {
        return board.mines[node.id]
    }

    // Revealed gold 4s and 5s repaint the board's printed outer ring to match the token's own red
    // or blue ring, so the whole mine reads as one colour. Unrevealed mines keep the printed ring.
    const MineRingRadius = 32
    const MineRingWidth = 5.5
    const RestrictedMineRingColors: Record<number, string> = {
        [RedRestrictedMineLevel]: '#f14b50',
        [BlueRestrictedMineLevel]: '#5f6bb2'
    }

    function revealedMineRingColor(site: MineSite): string | undefined {
        return site.token?.ore === OreKind.Gold ? RestrictedMineRingColors[site.token.level] : undefined
    }

    function mineImageUrl(node: BoardNode, site: MineSite): string | undefined {
        if (site.empty) {
            return undefined
        }
        if (site.token) {
            return mineTokenImageUrl(site.token)
        }
        return mineTokenBackImageUrl(OreKind.Gold, node.kind === NodeKind.MineA ? MineTier.A : MineTier.B)
    }

    function deliveredTokenImageUrl(tokenId: string): string | undefined {
        const token = MineTokensById[tokenId]
        return token ? mineTokenBackImageUrl(OreKind.Gold, token.tier) : undefined
    }

    const market = $derived(gameSession.gameState.market)

    function toggleShareSplay(companyId: CompanyId) {
        gameSession.splayedShareCompanyId =
            gameSession.splayedShareCompanyId === companyId ? undefined : companyId
    }

    const drawPileImageUrl = $derived.by(() => {
        const decade = gameSession.gameState.nextDrawPileDecade
        if (decade !== undefined) {
            return cardBackImageUrl(decade)
        }
        return market.drawPile.length > 0 ? cardImageUrl(market.drawPile[0]!) : undefined
    })

    function marketClickTitle(slotIndex: number): string {
        switch (gameSession.marketClick(slotIndex)) {
            case 'buy':
                return 'Click to buy'
            case 'gemMarket':
                return 'Click to use this card (2 gems)'
            case 'swap':
                return gameSession.swapPickSlot === undefined ? 'Click, then click a neighbour to swap' : 'Click to swap'
            default:
                return 'Click to enlarge'
        }
    }

    function cardPlacement(box: MarketSlotBox) {
        const height = box.width
        const width = Math.round((height * 369) / 516)
        const cx = box.x + box.width / 2
        const cy = box.y + box.height / 2
        return { x: cx - width / 2, y: cy - height / 2, width, height, cx, cy }
    }

    function ownerColor(site: MineSite): string | undefined {
        return site.ownerPlayerId ? gameSession.colors.getPlayerUiColor(site.ownerPlayerId) : undefined
    }

    // Value slots still covered by a cube: everything above the slots already uncovered by cubes on
    // the map (slot 0, value 1, is the setup cube and is never covered).
    function coveredSlotIndices(cubesOnMap: number): number[] {
        const indices: number[] = []
        for (let index = Math.max(cubesOnMap, 1); index < TrackValueByCubeCount.length; index += 1) {
            indices.push(index)
        }
        return indices
    }

    // While the dragon is out its tile sits on the map in the open mountains just south-east of
    // Leuchars, below the gemstone track and clear of the Leuchars-Dornoch road, outlined in red.
    let fannedScourgeRegion: RegionId | undefined = $state()

    function scourgeTotal(scourges: PlacedScourge[]): number {
        return scourges.reduce((sum, scourge) => sum + scourge.level, 0)
    }

    const DragonTileSpot = { x: 1482, y: 345, width: 70, height: Math.round((70 * 633) / 550) }
    // Shown from the moment the dragon is summoned; once killed it stays, crossed out.
    const dragonOnBoard = $derived(gameSession.gameState.dragon.summoned || gameSession.gameState.dragon.killed)
    const dragonKilled = $derived(gameSession.gameState.dragon.killed)
    function hexPoints(box: { x: number; y: number; width: number; height: number }, pad = 0) {
        const left = box.x - pad
        const right = box.x + box.width + pad
        const top = box.y - pad
        const bottom = box.y + box.height + pad
        const cx = (left + right) / 2
        const quarter = (bottom - top) / 4
        return `${cx},${top} ${right},${top + quarter} ${right},${bottom - quarter} ${cx},${bottom} ${left},${bottom - quarter} ${left},${top + quarter}`
    }
    // The gold mine whose city prices show: the one hovered, else the one chosen.
    const sellMineId = $derived(
        gameSession.extractHoverNodeId && gameSession.extractableNodeIds.includes(gameSession.extractHoverNodeId)
            ? gameSession.extractHoverNodeId
            : gameSession.extractActive
              ? gameSession.extractNodeId
              : undefined
    )
</script>

<svg
    bind:this={boardSvg}
    id="rv-board-svg"
    viewBox="0 0 {BoardArtSize.width} {BoardArtSize.height}"
    width={BoardArtSize.width}
    height={BoardArtSize.height}
    xmlns="http://www.w3.org/2000/svg"
    class="select-none"
>
    <!-- Always rendered: Safari draws nothing for an element whose filter isn't in the document,
         so these must not sit inside a conditional block. -->
    <defs>
        <filter id="mine-halo-blur" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="5" />
        </filter>
        <filter id="track-halo-blur" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" />
        </filter>
    </defs>
    <image href={boardImageUrl(gameSession.gameState)} x="0" y="0" width={BoardArtSize.width} height={BoardArtSize.height} />
    <!-- The art prints $1 on the Strathfillan to Dornoch-Dur link; it costs $7 (Justin, 2026-11-17). -->
    <g transform="translate(495.5 703.1)" pointer-events="none">
        <rect x="-13.5" y="-13.5" width="27" height="27" rx="2" transform="rotate(32)" fill="#ecc96a" stroke="#1d2433" stroke-width="2.6" />
        <text y="7.6" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="21" fill="#1d2433">7</text>
    </g>

    <!-- Company boards: share stacks, value-track cubes, delivered mines -->
    {#each CompanyIds as companyId (companyId)}
        {@const layout = CompanyBoardLayouts[companyId]}
        {@const company = companies.find((candidate) => candidate.id === companyId)}
        {#if company}
            {#if company.sharesRemaining > 0}
                {@const topShareIndex = SharesPerCompany - company.sharesRemaining}
                {@const shareUrl = shareImageUrl(companyId, topShareIndex, company.sharesFlipped)}
                {#each Array.from({ length: company.sharesRemaining - 1 }) as _, stackIndex (stackIndex)}
                    <rect
                        x={layout.shareBoxX - 6 + (company.sharesRemaining - 1 - stackIndex) * 1.5}
                        y={layout.shareBoxY - (company.sharesRemaining - 1 - stackIndex) * 1.5}
                        width={ShareCardWidth}
                        height={ShareCardHeight}
                        rx="3"
                        fill={CompanyColors[companyId]}
                        stroke="#111"
                        stroke-width="1"
                    />
                {/each}
                {#if shareUrl}
                    <image
                        href={shareUrl}
                        x={layout.shareBoxX - 6}
                        y={layout.shareBoxY}
                        width={ShareCardWidth}
                        height={ShareCardHeight}
                        preserveAspectRatio="xMidYMid meet"
                        class="share-stack"
                        role="button"
                        tabindex="0"
                        onclick={() => toggleShareSplay(companyId)}
                        onkeydown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                                toggleShareSplay(companyId)
                            }
                        }}
                    >
                        <title>{company.sharesRemaining} share{company.sharesRemaining === 1 ? '' : 's'} left - click to fan out</title>
                    </image>
                {/if}
            {/if}
            {#each coveredSlotIndices(company.cubesOnMap) as slotIndex (slotIndex)}
                <rect
                    x={layout.slotX - CubeSize / 2}
                    y={layout.bottomY - slotIndex * layout.slotSpacing - CubeSize / 2}
                    width={CubeSize}
                    height={CubeSize}
                    rx="3"
                    fill={CompanyColors[companyId]}
                    stroke="#111"
                    stroke-width="2"
                />
            {/each}
            {#each company.deliveredMineTokenIds as tokenId, deliveryIndex (tokenId)}
                {@const deliveredUrl = deliveredTokenImageUrl(tokenId)}
                {@const animation = gameSession.extractAnimation}
                {@const animating = animation !== undefined && animation.goldTokenId === tokenId}
                {@const targetX = layout.circleX - 19}
                {@const targetY = layout.bottomY - deliveryIndex * layout.circleSpacing - 19}
                {@const sourceNode = animating ? BoardNodesById[animation.nodeId] : undefined}
                {#if deliveredUrl && !(animating && animation.phase === 'flip')}
                    <image
                        href={deliveredUrl}
                        class={animating ? 'fly-token' : undefined}
                        style={animating && sourceNode
                            ? `--dx: ${sourceNode.x - 19 - targetX}px; --dy: ${sourceNode.y - 19 - targetY}px;`
                            : undefined}
                        x={targetX}
                        y={targetY}
                        width="38"
                        height="38"
                    />
                {/if}
            {/each}
            {#if company.connectedToDornochDur}
                <rect
                    x={layout.dornochDurBoxX - 18}
                    y={layout.dornochDurBoxY - 18}
                    width="36"
                    height="36"
                    rx="4"
                    fill="none"
                    stroke="#ffd36e"
                    stroke-width="4"
                />
            {:else}
                <rect
                    x={layout.dornochDurBoxX - CubeSize / 2}
                    y={layout.dornochDurBoxY - CubeSize / 2}
                    width={CubeSize}
                    height={CubeSize}
                    rx="3"
                    fill={CompanyColors[companyId]}
                    stroke="#111"
                    stroke-width="2"
                />
            {/if}
        {/if}
    {/each}

    <!-- Track cubes on the map -->
    {#each BoardBoxLocations as location (location.box.id)}
        {@const companyId = board.trackByBoxId[location.box.id]}
        {#if companyId}
            <rect
                x={location.x - BoxSize / 2}
                y={location.y - BoxSize / 2}
                width={BoxSize}
                height={BoxSize}
                rx="2"
                fill={CompanyColors[companyId]}
                stroke="#111"
                stroke-width="2"
                transform="rotate({location.angle} {location.x} {location.y})"
            />
        {/if}
    {/each}

    {#each gameSession.buildableTrackBoxes as buildable (buildable.boxId)}
        {@const location = BoardBoxLocations.find((candidate) => candidate.box.id === buildable.boxId)}
        {#if location}
            {@const glow = CompanyColors[gameSession.trackGlowCompanyId ?? CompanyIds[0]]}
            <g
                class="buildable-box"
                role="button"
                tabindex="0"
                onclick={() => gameSession.layTrack(buildable.boxId)}
                onkeydown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        gameSession.layTrack(buildable.boxId)
                    }
                }}
            >
                <!-- SVG-native halo (the CSS drop-shadow below doesn't render on iPhone) -->
                <rect
                    x={location.x - BoxSize / 2 - 5}
                    y={location.y - BoxSize / 2 - 5}
                    width={BoxSize + 10}
                    height={BoxSize + 10}
                    rx="4"
                    fill="none"
                    stroke={glow}
                    stroke-width="13"
                    transform="rotate({location.angle} {location.x} {location.y})"
                    filter="url(#track-halo-blur)"
                    class="mine-halo"
                    pointer-events="none"
                />
                <rect
                    x={location.x - BoxSize / 2 - 1}
                    y={location.y - BoxSize / 2 - 1}
                    width={BoxSize + 2}
                    height={BoxSize + 2}
                    rx="2"
                    fill="transparent"
                    stroke={glow}
                    stroke-width="3"
                    transform="rotate({location.angle} {location.x} {location.y})"
                    class="glow-box"
                    style="--glow: {glow};"
                />
            </g>
        {/if}
    {/each}

    <!-- Live play: this turn's mines, cities and routes -->
    {#each gameSession.turnMarks.routes as route, index (index)}
        {@const points = routePolylinePoints(route)}
        <polyline {points} fill="none" stroke={gameSession.colors.getPlayerUiColor(gameSession.turnMarks.playerId ?? '')} stroke-width="22" stroke-linecap="round" stroke-linejoin="round" opacity="0.5" pointer-events="none" />
        <polyline {points} fill="none" stroke="#ffd166" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" pointer-events="none" />
    {/each}
    {#each [...new Set(gameSession.turnMarks.nodeIds)] as nodeId (nodeId)}
        {@const node = BoardNodesById[nodeId]}
        {#if node}
            <circle cx={node.x} cy={node.y} r={MineTokenRadius + 3} fill="none" stroke={gameSession.colors.getPlayerUiColor(gameSession.turnMarks.playerId ?? '')} stroke-width="8" opacity="0.75" filter="url(#mine-halo-blur)" pointer-events="none" />
        {/if}
    {/each}

    <!-- Live play: track laid this turn -->
    {#each gameSession.turnMarks.boxIds as laidBoxId (laidBoxId)}
        {@const location = BoardBoxLocations.find((candidate) => candidate.box.id === laidBoxId)}
        {#if location}
            <rect
                x={location.x - BoxSize / 2 - 9}
                y={location.y - BoxSize / 2 - 9}
                width={BoxSize + 18}
                height={BoxSize + 18}
                rx="5"
                fill="none"
                stroke={gameSession.colors.getPlayerUiColor(gameSession.turnMarks.playerId ?? '')}
                stroke-width="14"
                transform="rotate({location.angle} {location.x} {location.y})"
                filter="url(#track-halo-blur)"
                class="mine-halo"
                pointer-events="none"
            />
            <rect
                x={location.x - BoxSize / 2 - 3}
                y={location.y - BoxSize / 2 - 3}
                width={BoxSize + 6}
                height={BoxSize + 6}
                rx="3"
                fill="none"
                stroke="#ffd166"
                stroke-width="3"
                transform="rotate({location.angle} {location.x} {location.y})"
                pointer-events="none"
            />
        {/if}
    {/each}

    <!-- Live play: what the current player can build on, claim or has picked, for everyone watching -->
    {#each watchBoxes as buildable (buildable.boxId)}
        {@const location = BoardBoxLocations.find((candidate) => candidate.box.id === buildable.boxId)}
        {#if location}
            <rect
                x={location.x - BoxSize / 2 - 8}
                y={location.y - BoxSize / 2 - 8}
                width={BoxSize + 16}
                height={BoxSize + 16}
                rx="5"
                fill="none"
                stroke={CompanyColors[watching?.trackCompanyId as BoardCompanyId] ?? watchColor}
                stroke-width="14"
                transform="rotate({location.angle} {location.x} {location.y})"
                filter="url(#track-halo-blur)"
                class="mine-halo"
                pointer-events="none"
            />
            <rect
                x={location.x - BoxSize / 2 - 2}
                y={location.y - BoxSize / 2 - 2}
                width={BoxSize + 4}
                height={BoxSize + 4}
                rx="3"
                fill="none"
                stroke="#fff"
                stroke-width="3"
                transform="rotate({location.angle} {location.x} {location.y})"
                pointer-events="none"
            />
        {/if}
    {/each}
    {#each [...watchMineIds, ...watchNodeIds] as nodeId (nodeId)}
        {@const node = BoardNodesById[nodeId]}
        {#if node}
            <circle cx={node.x} cy={node.y} r={MineTokenRadius + 14} fill="none" stroke={watchColor} stroke-width="26" filter="url(#mine-halo-blur)" class="mine-halo" pointer-events="none" />
            <circle cx={node.x} cy={node.y} r={MineTokenRadius + 6} fill="none" stroke="#fff" stroke-width="4" pointer-events="none" />
        {/if}
    {/each}

    <!-- Live play: the routes the current player is looking at, drawn thick for watchers -->
    {#each gameSession.watchedRoutePreviews as preview (preview.cityId)}
        {@const points = routePolylinePoints(preview.routeNodeIds)}
        {@const color = CityRouteColors[preview.cityId] ?? '#ffd166'}
        <polyline {points} fill="none" stroke={color} stroke-width="26" stroke-linecap="round" stroke-linejoin="round" opacity="0.45" class="pulse-soft" style="--glow: {color};" pointer-events="none" />
        <polyline {points} fill="none" stroke={color} stroke-width="8" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="14 10" pointer-events="none" />
    {/each}
    {#each gameSession.extractRoutePreviews as preview (preview.cityId)}
        {@const points = routePolylinePoints(preview.routeNodeIds)}
        {@const color = CityRouteColors[preview.cityId] ?? '#ffd166'}
        <polyline
            {points}
            fill="none"
            stroke={color}
            stroke-width="16"
            stroke-linecap="round"
            stroke-linejoin="round"
            opacity="0.35"
            class="pulse-soft"
            style="--glow: {color};"
            pointer-events="none"
        />
        <polyline
            {points}
            fill="none"
            stroke={color}
            stroke-width="5"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-dasharray="10 8"
            pointer-events="none"
        />
    {/each}

    <!-- Mine tokens -->
    {#each mineNodes as node (node.id)}
        {@const site = mineSite(node)}
        {@const owner = ownerColor(site)}
        {@const imageUrl = mineImageUrl(node, site)}
        {@const claimable = gameSession.claimableNodeIds.includes(node.id)}
        {@const extractable = gameSession.extractableNodeIds.includes(node.id)}
        {@const extractSelected = gameSession.extractNodeId === node.id}
        {@const newlyRevealed = newMineIds.includes(node.id)}
        {@const flipAnimation = gameSession.extractAnimation}
        {@const flipping =
            flipAnimation !== undefined && flipAnimation.nodeId === node.id && flipAnimation.phase === 'flip'}
        {@const ringColor = revealedMineRingColor(site)}
        <g>
            {#if ringColor}
                <circle
                    cx={node.x}
                    cy={node.y}
                    r={MineRingRadius}
                    fill="none"
                    stroke={ringColor}
                    stroke-width={MineRingWidth}
                    pointer-events="none"
                />
            {/if}
            {#if gameSession.spotlight?.phase === 'landed' && gameSession.spotlight.nodeId === node.id}
                <!-- Live play: the mine just claimed glows for a moment -->
                <circle cx={node.x} cy={node.y} r={MineTokenRadius + 12} fill="none" stroke="#ffd166" stroke-width="18" filter="url(#mine-halo-blur)" class="mine-halo" pointer-events="none" />
            {/if}
            {#if (claimable || extractable || newlyRevealed) && !extractSelected && !flipping}
                <!-- SVG-native halo: iPhone Safari ignores CSS drop-shadow on SVG images, and on a
                     phone-sized map a few px of shadow vanishes, so draw a blurred ring in map units -->
                <circle
                    cx={node.x}
                    cy={node.y}
                    r={MineTokenRadius + 10}
                    fill="none"
                    stroke={claimable || extractable ? activePlayerColor : '#ffd166'}
                    stroke-width="24"
                    filter="url(#mine-halo-blur)"
                    class="mine-halo"
                    pointer-events="none"
                />
            {/if}
            {#if extractable}
                <circle
                    cx={node.x}
                    cy={node.y}
                    r={MineTokenRadius + 8}
                    fill="transparent"
                    class="claimable-mine"
                    role="button"
                    tabindex="0"
                    onclick={() => gameSession.selectExtractMine(node.id)}
                    onmouseenter={() => (gameSession.extractHoverNodeId = node.id)}
                    onmouseleave={() => (gameSession.extractHoverNodeId = undefined)}
                    onkeydown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                            gameSession.selectExtractMine(node.id)
                        }
                    }}
                />
            {/if}
            {#if claimable}
                <circle
                    cx={node.x}
                    cy={node.y}
                    r={MineTokenRadius + 8}
                    fill="transparent"
                    class="claimable-mine"
                    role="button"
                    tabindex="0"
                    onclick={() => gameSession.claimMine(node.id)}
                    onkeydown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                            gameSession.claimMine(node.id)
                        }
                    }}
                />
            {/if}
            {#if extractSelected}
                <circle
                    cx={node.x}
                    cy={node.y}
                    r={MineTokenRadius + 5}
                    fill="none"
                    stroke={activePlayerColor}
                    stroke-width="7"
                    pointer-events="none"
                />
            {/if}
            {#if imageUrl && !flipping}
                <image
                    href={imageUrl}
                    class={claimable || extractable || newlyRevealed ? 'pulse-mine' : undefined}
                    style={claimable || extractable || newlyRevealed
                        ? `pointer-events: none; --glow: ${claimable || extractable ? activePlayerColor : '#ffd166'};${extractSelected ? ' filter: none; animation: none;' : ''}`
                        : undefined}
                    x={node.x - MineTokenRadius}
                    y={node.y - MineTokenRadius}
                    width={MineTokenRadius * 2}
                    height={MineTokenRadius * 2}
                />
            {/if}
            {#if flipping && flipAnimation}
                {@const silverToken = flipAnimation.silverTokenId
                    ? MineTokensById[flipAnimation.silverTokenId]
                    : undefined}
                {@const silverFace = silverToken ? mineTokenImageUrl(silverToken) : undefined}
                <image
                    href={mineTokenBackImageUrl(OreKind.Silver, flipAnimation.tier === 'A' ? MineTier.A : MineTier.B)}
                    class="flip-back"
                    x={node.x - MineTokenRadius}
                    y={node.y - MineTokenRadius}
                    width={MineTokenRadius * 2}
                    height={MineTokenRadius * 2}
                    pointer-events="none"
                />
                {#if silverFace}
                    <image
                        href={silverFace}
                        class="flip-face"
                        x={node.x - MineTokenRadius}
                        y={node.y - MineTokenRadius}
                        width={MineTokenRadius * 2}
                        height={MineTokenRadius * 2}
                        pointer-events="none"
                    />
                {/if}
            {/if}
            {#if owner}
                <circle cx={node.x + 20} cy={node.y + 20} r="18" fill={owner} stroke="#111" stroke-width="3" />
            {/if}
        </g>
    {/each}

    <!-- Development card market (right edge of the board) -->
    {#if drawPileImageUrl}
        {@const placement = cardPlacement(DrawPileBox)}
        <image
            href={drawPileImageUrl}
            x={placement.x}
            y={placement.y}
            width={placement.width}
            height={placement.height}
            transform="rotate(90 {placement.cx} {placement.cy})"
        />
        <text x={DrawPileBox.x + 6} y={DrawPileBox.y + DrawPileBox.height - 6} font-size="14" fill="#f1e6cf" opacity="0.9"
            >{market.drawPile.length} left</text
        >
    {/if}
    {#each MarketSlotBoxes as box, index (index)}
        {@const cardId = market.slots[index]}
        {@const imageUrl = cardId ? cardImageUrl(cardId) : undefined}
        {#if cardId && imageUrl}
            {@const placement = cardPlacement(box)}
            <g transform="rotate(90 {placement.cx} {placement.cy})">
                <image
                    href={imageUrl}
                    x={placement.x}
                    y={placement.y}
                    width={placement.width}
                    height={placement.height}
                    class="{newCardIds.includes(cardId) ? 'market-card card-enter' : 'market-card'} {gameSession.marketClick(index)
                        ? 'market-card-actionable'
                        : ''} {gameSession.swapPickSlot === index ? 'market-card-picked' : ''}"
                    role="button"
                    tabindex="0"
                    onclick={() => gameSession.clickMarketCard(index, cardId, imageUrl)}
                    onpointerenter={(event) => gameSession.previewCard(event, cardId, imageUrl)}
                    onpointerleave={() => gameSession.clearCardPreview()}
                    onkeydown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                            gameSession.clickMarketCard(index, cardId, imageUrl)
                        }
                    }}
                >
                    <title>{marketClickTitle(index)}</title>
                </image>
            </g>
        {/if}
    {/each}

    <!-- Gems left in the supply, shown as gems on the track (newer games, no gem end trigger) -->
    {#if gameSession.gameState.eraThreeEndsGame}
        {#each GemTrackFillOrder as spot, index (index)}
            {#if index < gemsLeft}
                <polygon points={hexagonPoints(spot, GemHexRadius - 2)} fill="#e0234f" stroke="#5c0a1e" stroke-width="2" style="pointer-events: none;" />
                <polygon points={hexagonPoints(spot, GemHexRadius - 8)} fill="none" stroke="#ff9db4" stroke-width="1.5" opacity="0.8" style="pointer-events: none;" />
            {/if}
        {/each}
    {/if}
    {#each GemTrackFillOrder as spot, index (index)}
        {#if !gameSession.gameState.eraThreeEndsGame && index < gameSession.gameState.gemsSpent}
            <polygon
                points={hexagonPoints(spot, GemHexRadius)}
                fill="#b3122b"
                stroke="#3d0710"
                stroke-width="2"
                style="pointer-events: none;"
            />
        {/if}
    {/each}

    {#if dragonOnBoard && DragonTileImageUrl}
        <g
            class="dragon-on-board"
            role="button"
            tabindex="0"
            aria-label={dragonKilled ? 'The dragon has been killed' : `The dragon is out: ${gameSession.gameState.dragon.hits} of ${DragonLevel} hits`}
            onclick={() => gameSession.zoomCard('dragon', DragonTileImageUrl)}
            onkeydown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    gameSession.zoomCard('dragon', DragonTileImageUrl)
                }
            }}
        >
            <!-- SVG-native red glow and outline (no CSS drop-shadow: it doesn't render on iPhone) -->
            <polygon
                points={hexPoints(DragonTileSpot, 4)}
                fill="none"
                stroke="#ff3b2f"
                stroke-width="10"
                filter="url(#mine-halo-blur)"
                class={dragonKilled || gameSession.livePlay ? undefined : 'mine-halo'}
                opacity={dragonKilled ? 0.6 : undefined}
                pointer-events="none"
            />
            {#if gameSession.turnMarks.hitTargets.includes('dragon')}
                <!-- Live play: dragon hit this turn, in the hunter's colour -->
                <polygon points={hexPoints(DragonTileSpot, 12)} fill="none" stroke={gameSession.colors.getPlayerUiColor(gameSession.turnMarks.playerId ?? '')} stroke-width="16" filter="url(#mine-halo-blur)" pointer-events="none" />
                <polygon points={hexPoints(DragonTileSpot, 8)} fill="none" stroke="#ffd166" stroke-width="3" pointer-events="none" />
            {/if}
            <image
                href={DragonTileImageUrl}
                x={DragonTileSpot.x}
                y={DragonTileSpot.y}
                width={DragonTileSpot.width}
                height={DragonTileSpot.height}
            />
            <polygon points={hexPoints(DragonTileSpot, 1)} fill="none" stroke="#e0251b" stroke-width="4" pointer-events="none" />
            {#if dragonKilled}
                <!-- Slain: a red cross over the tile -->
                <g stroke="#e0251b" stroke-width="7" stroke-linecap="round" pointer-events="none">
                    <line x1={DragonTileSpot.x + 6} y1={DragonTileSpot.y + 12} x2={DragonTileSpot.x + DragonTileSpot.width - 6} y2={DragonTileSpot.y + DragonTileSpot.height - 12} />
                    <line x1={DragonTileSpot.x + DragonTileSpot.width - 6} y1={DragonTileSpot.y + 12} x2={DragonTileSpot.x + 6} y2={DragonTileSpot.y + DragonTileSpot.height - 12} />
                </g>
            {/if}
            <rect
                x={DragonTileSpot.x + 8}
                y={DragonTileSpot.y + DragonTileSpot.height + 4}
                width={DragonTileSpot.width - 16}
                height="18"
                rx="9"
                fill="#a3241a"
                stroke="#ff3b2f"
                stroke-width="1.5"
                pointer-events="none"
            />
            <text
                x={DragonTileSpot.x + DragonTileSpot.width / 2}
                y={DragonTileSpot.y + DragonTileSpot.height + 17}
                text-anchor="middle"
                font-size="12"
                font-weight="700"
                fill="#ffffff"
                pointer-events="none">{dragonKilled ? 'SLAIN' : `${gameSession.gameState.dragon.hits}/${DragonLevel} HITS`}</text
            >
        </g>
    {/if}

    <!-- Click the weapon/tool grid to pop it out (acquire targets drawn later stay clickable) -->
    <rect
        x={GridRegion.x}
        y={GridRegion.y}
        width={GridRegion.width}
        height={GridRegion.height}
        fill="transparent"
        class="grid-zoom-target"
        role="button"
        tabindex="0"
        aria-label="Enlarge the weapon / tool grid"
        onclick={() => (gameSession.gridZoomOpen = true)}
        onkeydown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                gameSession.gridZoomOpen = true
            }
        }}
    />

    <!-- Player discs: weapon/tool grid -->
    {#each players as player (player.playerId)}
        {@const group = gridGroups.get(`${player.weaponLevel},${player.toolLevel}`) ?? []}
        {@const offset = stackOffset(group.indexOf(player.playerId), group.length)}
        {@const cell = gridCellPosition(player.weaponLevel, player.toolLevel)}
        <circle
            cx={cell.x + offset.dx}
            cy={cell.y + offset.dy}
            r={PlayerDiscRadius}
            fill={player.color}
            stroke="#111"
            stroke-width="2"
        />
    {/each}

    {#each gameSession.acquirePlans as plan (plan.choice)}
        {@const target = gridCellPosition(plan.destination.weapon, plan.destination.tool)}
        <circle
            cx={target.x}
            cy={target.y}
            r={PlayerDiscRadius + 8}
            fill={activePlayerColor}
            fill-opacity="0.18"
            stroke={activePlayerColor}
            stroke-width="4"
            class="pulse-soft"
            style="--glow: {activePlayerColor}; cursor: pointer;"
            role="button"
            tabindex="0"
            onclick={() => gameSession.acquire(plan.choice)}
            onkeydown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    gameSession.acquire(plan.choice)
                }
            }}
        />
    {/each}

    <!-- Player discs: victory point track -->
    {#each players as player (player.playerId)}
        {@const key = ((player.victoryPoints % 100) + 100) % 100}
        {@const group = victoryPointGroups.get(key) ?? []}
        {@const offset = stackOffset(group.indexOf(player.playerId), group.length, 2)}
        {@const spot = victoryPointPosition(player.victoryPoints)}
        <circle
            cx={spot.x + offset.dx}
            cy={spot.y + offset.dy}
            r={VictoryPointDiscRadius}
            fill={player.color}
            stroke="#111"
            stroke-width="3"
        />
    {/each}

    <!-- Battle axe tokens: each player's hit total on the score track -->
    {#if gameSession.gameState.huntHitsScoreAtFeasts}
        {#each gameSession.gameState.players as player (player.playerId)}
            {@const hits = player.huntHits ?? 0}
            {@const group = axeGroups.get(((hits % 100) + 100) % 100) ?? []}
            {@const offset = stackOffset(group.indexOf(player.playerId), group.length, 2)}
            {@const spot = victoryPointPosition(hits)}
            <!-- CSS transform so a new hit slides the axe along the track instead of jumping -->
            <g style="transform: translate({spot.x + offset.dx + 14}px, {spot.y + offset.dy + 14}px); transition: transform 1.2s ease-in-out;">
                <title>{gameSession.getPlayerName(player.playerId)}'s battle axe: {hits} hits</title>
                <rect x="-14" y="-14" width="28" height="28" rx="2" transform="rotate(45)" fill={gameSession.colors.getPlayerUiColor(player.playerId)} stroke="#111" stroke-width="3" />
                {#each [45, 90, 135, 225, 270, 315] as angle (angle)}
                    <line x1={angle % 90 ? 9.5 : 13} x2={angle % 90 ? 11.5 : 16} y1="0" y2="0" transform="rotate({angle - 90})" stroke="#fff" stroke-width="1" />
                {/each}
                <path
                    d={BattleAxePath}
                    transform="scale(0.35) translate({-BattleAxeCenter.x} {-BattleAxeCenter.y})"
                    fill="#1b2433"
                    stroke="#f6efe0"
                    stroke-width="5"
                    stroke-linejoin="round"
                    paint-order="stroke"
                />
            </g>
        {/each}
    {/if}

    <!-- Agreement stacks beside the delivery cities (face up; rotated like the printed boxes) -->
    {#each [DeliveryCityId.Dornoch, DeliveryCityId.Manor] as cityId (cityId)}
        {@const box = AgreementBoxes[cityId]}
        {@const stack = gameSession.gameState.agreementStacks[cityId] ?? []}
        {@const topLetter = stack[0]}
        {@const topUrl = topLetter ? agreementImageUrl(cityId, topLetter) : undefined}
        {@const cardHeight = box.width}
        {@const cardWidth = Math.round(cardHeight * 1.66)}
        {@const cx = box.x + box.width / 2}
        {@const cy = box.y + box.height / 2}
        {#if topLetter && topUrl}
            {#each Array.from({ length: stack.length - 1 }) as _, stackIndex (stackIndex)}
                <g transform="rotate(90 {cx} {cy}) translate({-(stack.length - 1 - stackIndex) * 1.5}, {(stack.length - 1 - stackIndex) * 1.5})">
                    <rect
                        x={cx - cardWidth / 2}
                        y={cy - cardHeight / 2}
                        width={cardWidth}
                        height={cardHeight}
                        rx="3"
                        fill={cityId === DeliveryCityId.Dornoch ? '#9a753b' : '#324a54'}
                        stroke="#111"
                        stroke-width="1"
                    />
                </g>
            {/each}
            <g transform="rotate(90 {cx} {cy})">
                <image
                    href={topUrl}
                    x={cx - cardWidth / 2}
                    y={cy - cardHeight / 2}
                    width={cardWidth}
                    height={cardHeight}
                    preserveAspectRatio="xMidYMid meet"
                    class="market-card"
                    role="button"
                    tabindex="0"
                    onclick={() => gameSession.zoomCard(`${cityId} agreement ${topLetter}`, topUrl)}
                    onpointerenter={(event) => gameSession.previewCard(event, `${cityId} agreement ${topLetter}`, topUrl)}
                    onpointerleave={() => gameSession.clearCardPreview()}
                    onkeydown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                            gameSession.zoomCard(`${cityId} agreement ${topLetter}`, topUrl)
                        }
                    }}
                >
                    <title>{agreementTooltip(cityId, topLetter)} ({stack.length} left)</title>
                </image>
            </g>
            <text x={box.x + box.width - 4} y={box.y + box.height - 6} text-anchor="end" font-size="14" font-weight="700" fill="#fff" stroke="#000" stroke-width="0.6"
                >{stack.length}</text
            >
        {/if}
    {/each}

    <!-- Scourges per region: card art splayed inside each region's printed box -->
    {#each RegionIds as region (region)}
        {@const box = ScourgeBoxes[region]}
        {@const scourges = board.scourgesByRegion[region] ?? []}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <g
            onpointerenter={(event) => {
                if (event.pointerType === 'mouse' && scourges.length > 1) {
                    fannedScourgeRegion = region
                }
            }}
        >
        {#each scourges as scourge, index (scourge.scourgeId)}
            {@const imageUrl = scourgeImageUrl(scourge.scourgeId)}
            {@const definition = ScourgeDefinitionsById[scourge.scourgeId]}
            {@const cx = box.landscape
                ? box.x + ScourgeCardHeight / 2 + 4
                : box.x + ScourgeCardWidth / 2 + 5 + (scourges.length - 1 - index) * ScourgeStackStep}
            {@const cy = box.landscape
                ? box.y + ScourgeCardWidth / 2 + 6 + (scourges.length - 1 - index) * ScourgeStackStep
                : box.y + ScourgeCardHeight / 2 + 9}
            {#if imageUrl && gameSession.turnMarks.hitTargets.includes(scourge.scourgeId)}
                <!-- Live play: hit this turn, in the hunter's colour -->
                <rect
                    x={cx - ScourgeCardWidth / 2 - 6}
                    y={cy - ScourgeCardHeight / 2 - 6}
                    width={ScourgeCardWidth + 12}
                    height={ScourgeCardHeight + 12}
                    rx="8"
                    fill="none"
                    stroke={gameSession.colors.getPlayerUiColor(gameSession.turnMarks.playerId ?? '')}
                    stroke-width="14"
                    filter="url(#mine-halo-blur)"
                    class={gameSession.livePlay ? undefined : "mine-halo"}
                    transform={box.landscape ? `rotate(90, ${cx}, ${cy})` : undefined}
                    pointer-events="none"
                />
                <rect
                    x={cx - ScourgeCardWidth / 2 - 3}
                    y={cy - ScourgeCardHeight / 2 - 3}
                    width={ScourgeCardWidth + 6}
                    height={ScourgeCardHeight + 6}
                    rx="6"
                    fill="none"
                    stroke="#ffd166"
                    stroke-width="3"
                    transform={box.landscape ? `rotate(90, ${cx}, ${cy})` : undefined}
                    pointer-events="none"
                />
            {/if}
            {#if imageUrl}
                <image
                    href={imageUrl}
                    x={cx - ScourgeCardWidth / 2}
                    y={cy - ScourgeCardHeight / 2}
                    width={ScourgeCardWidth}
                    height={ScourgeCardHeight}
                    transform={box.landscape ? `rotate(90, ${cx}, ${cy})` : undefined}
                    data-scourge-id={scourge.scourgeId}
                    data-landscape={box.landscape ? 'true' : 'false'}
                    opacity={gameSession.revealScourgeId === scourge.scourgeId ? 0 : 1}
                    class="scourge-card {gameSession.landedScourgeId === scourge.scourgeId ? 'scourge-landed' : ''}"
                    role="button"
                    tabindex="0"
                    onclick={() => (gameSession.scourgeOverlayRegion = region)}
                    onkeydown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                            gameSession.scourgeOverlayRegion = region
                        }
                    }}
                >
                    <title>{definition?.name ?? scourge.scourgeId} - level {scourge.level}, {scourge.hits} hit{scourge.hits === 1 ? '' : 's'}</title>
                </image>
            {/if}
            {#if scourge.hits > 0 && index === scourges.length - 1}
                <g transform="translate({cx + (box.landscape ? 55 : 38)}, {cy - (box.landscape ? 38 : 58)})">
                    <circle r="13" fill="#d3342f" stroke="#111" stroke-width="2" />
                    <text y="5" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">{scourge.hits}</text>
                </g>
            {/if}
        {/each}
        {#if scourges.length > 0}
            <!-- The region's total monster level -->
            <g transform="translate({box.x + box.width - 4}, {box.y + box.height - 8})" pointer-events="none">
                <title>Total level {scourgeTotal(scourges)} in {RegionNames[region]}</title>
                <circle r="19" fill="#1a2433" stroke="#e0776a" stroke-width="3" />
                <text y="8" text-anchor="middle" font-size="23" font-weight="700" fill="#fff">{scourgeTotal(scourges)}</text>
            </g>
        {/if}
        </g>
    {/each}
    <!-- Fanned-out share stack (click the stack again, or anywhere on the fan, to close) -->
    {#if gameSession.splayedShareCompanyId}
        {@const companyId = gameSession.splayedShareCompanyId}
        {@const layout = CompanyBoardLayouts[companyId]}
        {@const company = companies.find((candidate) => candidate.id === companyId)}
        {#if company}
            {@const firstIndex = SharesPerCompany - company.sharesRemaining}
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <g onclick={() => (gameSession.splayedShareCompanyId = undefined)} class="share-fan">
                <rect
                    x={layout.shareBoxX + ShareSplayStep - 12}
                    y={layout.shareBoxY - 10}
                    width={company.sharesRemaining * ShareSplayStep + 12}
                    height={ShareCardHeight + 20}
                    rx="8"
                    fill="#0b0e1a"
                    opacity="0.85"
                />
                {#each Array.from({ length: company.sharesRemaining }) as _, offset (offset)}
                    {@const shareIndex = firstIndex + offset}
                    {@const url = shareImageUrl(companyId, shareIndex, company.sharesFlipped)}
                    {#if url}
                        <image
                            href={url}
                            x={layout.shareBoxX + ShareSplayStep * (offset + 1)}
                            y={layout.shareBoxY}
                            width={ShareCardWidth}
                            height={ShareCardHeight}
                            preserveAspectRatio="xMidYMid meet"
                        />
                    {/if}
                {/each}
            </g>
        {/if}
    {/if}
    {#if gameSession.extractCustomRoute}
        {@const route = gameSession.extractCustomRoute}
        {@const routeColor = gameSession.extractCustomCityId ? (CityRouteColors[gameSession.extractCustomCityId] ?? '#3ddc84') : '#3ddc84'}
        {#if route.length > 1}
            <polyline
                points={routePolylinePoints(route)}
                fill="none"
                stroke={routeColor}
                stroke-width="16"
                stroke-linecap="round"
                stroke-linejoin="round"
                opacity="0.35"
                pointer-events="none"
            />
            <polyline
                points={routePolylinePoints(route)}
                fill="none"
                stroke={routeColor}
                stroke-width="6"
                stroke-linecap="round"
                stroke-linejoin="round"
                pointer-events="none"
            />
        {/if}
        {#each route.slice(1) as nodeId (nodeId)}
            {@const node = BoardNodesById[nodeId]}
            {#if node}
                <circle
                    cx={node.x}
                    cy={node.y}
                    r="12"
                    fill={routeColor}
                    stroke="#1a120b"
                    stroke-width="3"
                    role="button"
                    tabindex="0"
                    style="cursor: pointer;"
                    onclick={() => gameSession.stepCustomRoute(nodeId)}
                    onkeydown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                            gameSession.stepCustomRoute(nodeId)
                        }
                    }}
                >
                    <title>Cut the route back to {node.name}</title>
                </circle>
            {/if}
        {/each}
        {#each gameSession.extractRouteChoices as nodeId (nodeId)}
            {@const node = BoardNodesById[nodeId]}
            {#if node}
                {@const choiceColor = CityRouteColors[nodeId] ?? '#3ddc84'}
                <circle
                    cx={node.x}
                    cy={node.y}
                    r="24"
                    fill={choiceColor}
                    fill-opacity="0.25"
                    stroke={choiceColor}
                    stroke-width="5"
                    class="pulse-soft"
                    style="--glow: {choiceColor}; cursor: pointer;"
                    role="button"
                    tabindex="0"
                    onclick={() => gameSession.stepCustomRoute(nodeId)}
                    onkeydown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                            gameSession.stepCustomRoute(nodeId)
                        }
                    }}
                >
                    <title>{node.name}</title>
                </circle>
            {/if}
        {/each}
    {/if}

    {#if huntPickRegions.length > 0}
        <g pointer-events="none" filter="url(#hunt-region-soften)">
            {#each huntPickRegions as region (region)}
                {@const hovered = huntHoverRegion === region}
                <g fill={hovered ? '#ff5a3c' : '#ffb347'} opacity={hovered ? 0.36 : 0.18}>
                    {#each RegionRuns[region] as run, index (index)}
                        <rect x={run.x} y={run.y} width={run.width + 0.5} height={run.height + 0.5} />
                    {/each}
                </g>
            {/each}
        </g>
        <filter id="hunt-region-soften" x="-5%" y="-5%" width="110%" height="110%">
            <feGaussianBlur stdDeviation="6" />
        </filter>
        {#each huntPickRegions as region (region)}
            {@const label = regionLabelPoint(region)}
            {@const hovered = huntHoverRegion === region}
            <g transform="translate({label.x}, {label.y})" pointer-events="none">
                <rect
                    x="-90"
                    y="-22"
                    width="180"
                    height="40"
                    rx="10"
                    fill={hovered ? '#b3261e' : '#2a1a0e'}
                    stroke="#ffd166"
                    stroke-width={hovered ? 3 : 1.5}
                    opacity="0.92"
                />
                <text y="7" text-anchor="middle" font-size="22" font-weight="700" fill="#fff4dc">
                    {RegionNames[region]} · {remainingHuntValue(region)}
                </text>
            </g>
        {/each}
        <rect
            x={RegionMapBounds.x}
            y={RegionMapBounds.y}
            width={RegionMapBounds.width}
            height={RegionMapBounds.height}
            fill="transparent"
            role="button"
            tabindex="-1"
            aria-label="Choose a region to hunt"
            style="cursor: {huntHoverRegion ? 'crosshair' : 'default'};"
            onpointermove={(event) => (huntHoverRegion = huntRegionAt(event))}
            onpointerleave={() => (huntHoverRegion = undefined)}
            onclick={(event) => {
                const region = huntRegionAt(event)
                if (region) {
                    huntHoverRegion = undefined
                    gameSession.hunt(region)
                }
            }}
            onkeydown={() => undefined}
        />
    {/if}
    <!-- Hovering a stack fans its cards out at full size, above everything else on the board -->
    {#if fannedScourgeRegion}
        {@const region = fannedScourgeRegion}
        {@const box = ScourgeBoxes[region]}
        {@const scourges = board.scourgesByRegion[region] ?? []}
        {@const fanStep = ScourgeCardWidth + ScourgeFanGap}
        {@const fanX = Math.max(8, Math.min(box.x, BoardArtSize.width - scourges.length * fanStep - 8))}
        {@const fanY = Math.max(8, Math.min(box.y, BoardArtSize.height - ScourgeCardHeight - 24))}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <g
            onpointerleave={() => (fannedScourgeRegion = undefined)}
            onclick={() => {
                fannedScourgeRegion = undefined
                gameSession.scourgeOverlayRegion = region
            }}
        >
            <rect
                x={fanX - ScourgeFanGap}
                y={fanY - ScourgeFanGap}
                width={scourges.length * fanStep + ScourgeFanGap}
                height={ScourgeCardHeight + ScourgeFanGap * 2}
                rx="6"
                fill="#1a2433"
                fill-opacity="0.92"
            />
            {#each scourges as scourge, index (scourge.scourgeId)}
                {@const x = fanX + index * fanStep}
                <image href={scourgeImageUrl(scourge.scourgeId)} {x} y={fanY} width={ScourgeCardWidth} height={ScourgeCardHeight} />
                {#if scourge.hits > 0}
                    <g transform="translate({x + ScourgeCardWidth - 12}, {fanY + 12})">
                        <circle r="13" fill="#d3342f" stroke="#111" stroke-width="2" />
                        <text y="5" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">{scourge.hits}</text>
                    </g>
                {/if}
            {/each}
        </g>
    {/if}
    <!-- Labels and sell tags sit on top of everything, so mines and pawns never cover them -->
    <!-- Labels drawn after every route so no line covers them: which city, and what the sale would pay -->
    {#each gameSession.watchedRoutePreviews as preview (preview.cityId)}
        {@const cityNode = BoardNodesById[preview.cityId]}
        <!-- Sits just above the city, where there's room, instead of on the route -->
        {@const mid = cityNode ? { x: cityNode.x - 70, y: cityNode.y - 62 } : undefined}
        {@const color = CityRouteColors[preview.cityId] ?? '#ffd166'}
        {@const label = `Gold to ${BoardNodesById[preview.cityId]?.name ?? preview.cityId}: ${preview.net < 0 ? `-$${-preview.net}` : `+$${preview.net}`}`}
        {#if mid}
            <g pointer-events="none">
                <rect x={mid.x - label.length * 7.5 - 14} y={mid.y - 22} width={label.length * 15 + 28} height="44" rx="22" fill="#1b140c" fill-opacity="0.92" stroke={color} stroke-width="4" />
                <text x={mid.x} y={mid.y + 9} text-anchor="middle" font-size="26" font-weight="700" fill="#fff">{label}</text>
            </g>
        {/if}
    {/each}

    <!-- Extract & Sell: hovering a mine with Mana shows what extracting it would pay -->
    {#if gameSession.isMyTurn && !gameSession.isViewingHistory && gameSession.extractHoverNodeId && gameSession.extractableNodeIds.includes(gameSession.extractHoverNodeId) && gameSession.gameState.board.mines[gameSession.extractHoverNodeId]?.token?.ore === OreKind.Silver}
        {@const hoverId = gameSession.extractHoverNodeId}
        {@const node = BoardNodesById[hoverId]}
        {@const activeId = gameSession.gameState.activePlayerIds[0]}
        {@const plan = activeId ? planExtraction(gameSession.gameState, activeId, { nodeId: hoverId }) : undefined}
        {#if node && plan && typeof plan !== 'string'}
            {@const label = `${plan.oreCount} Mana: ${plan.net < 0 ? '-' : '+'}$${Math.abs(plan.net)}`}
            <g pointer-events="none">
                <rect x={node.x - label.length * 6.5 - 12} y={node.y + 32} width={label.length * 13 + 24} height="32" rx="16" fill="#1b140c" fill-opacity="0.92" stroke="#c0c6d0" stroke-width="3" />
                <text x={node.x} y={node.y + 54} text-anchor="middle" font-size="20" font-weight="700" fill="#fff">{label}</text>
            </g>
        {/if}
    {/if}

    <!-- Extract & Sell: the delivery cities can be clicked on the map to sell there -->
    {#if gameSession.isMyTurn && !gameSession.isViewingHistory && sellMineId && !gameSession.extractCustomRoute && gameSession.gameState.board.mines[sellMineId]?.token?.ore === OreKind.Gold}
        {@const mineId = sellMineId}
        {@const chosen = mineId === gameSession.extractNodeId && gameSession.extractActive}
        {#each [DeliveryCityId.Dornoch, DeliveryCityId.Manor] as cityId (cityId)}
            {@const node = BoardNodesById[cityId]}
            {@const plan = gameSession.gameState.activePlayerIds[0] ? planExtraction(gameSession.gameState, gameSession.gameState.activePlayerIds[0], { nodeId: mineId, cityId }) : undefined}
            {#if node && plan && typeof plan !== 'string'}
                {@const color = CityRouteColors[cityId] ?? '#ffd166'}
                {@const vp = deliveryVictoryPoints(gameSession.gameState, gameSession.gameState.activePlayerIds[0] ?? '', cityId)}
                {@const tag = `${node.name} ${plan.net < 0 ? '-' : '+'}$${Math.abs(plan.net)}${vp ? ` · +${vp} VP` : ''}`}
                <g
                    class="city-sell"
                    role="button"
                    tabindex="0"
                    aria-label="Sell to {node.name} for {plan.net < 0 ? '-' : '+'}${Math.abs(plan.net)}"
                    onclick={() => chosen && gameSession.selectExtractCity(cityId)}
                    onpointerenter={() => (gameSession.extractHoverCityId = cityId)}
                    onpointerleave={() => (gameSession.extractHoverCityId = undefined)}
                    onkeydown={(event) => {
                        if (chosen && (event.key === 'Enter' || event.key === ' ')) gameSession.selectExtractCity(cityId)
                    }}
                    style="cursor: {chosen ? 'pointer' : 'default'};"
                >
                    <circle cx={node.x} cy={node.y} r="46" fill={color} fill-opacity="0.18" stroke={color} stroke-width="10" filter="url(#mine-halo-blur)" class="mine-halo" />
                    <circle cx={node.x} cy={node.y} r="40" fill="transparent" stroke="#fff" stroke-width="3" />
                    <rect x={node.x - tag.length * 5.5 - 12} y={node.y + 44} width={tag.length * 11 + 24} height="30" rx="15" fill="#1b140c" fill-opacity="0.9" stroke={color} stroke-width="3" />
                    <text x={node.x} y={node.y + 65} text-anchor="middle" font-size="18" font-weight="700" fill="#fff">{tag}</text>
                </g>
            {/if}
        {/each}
    {/if}


</svg>

<style>
    .scourge-landed {
        animation: scourge-landed 0.6s ease-out both;
    }
    @keyframes scourge-landed {
        0% {
            filter: brightness(2.2) drop-shadow(0 0 14px rgba(255, 90, 79, 1));
        }
        100% {
            filter: none;
        }
    }
    .market-card,
    .scourge-card,
    .share-stack,
    .share-fan {
        cursor: pointer;
    }
    .buildable-box,
    .claimable-mine {
        cursor: pointer;
    }
    .dragon-on-board {
        cursor: zoom-in;
        outline: none;
    }
    .grid-zoom-target {
        cursor: zoom-in;
        outline: none;
    }
    .buildable-box,
    .buildable-box *,
    .claimable-mine {
        outline: none;
    }
    .buildable-box:focus,
    .claimable-mine:focus {
        outline: none;
    }
    .card-enter {
        transform-box: fill-box;
        transform-origin: center;
        animation: card-enter 1.1s cubic-bezier(0.2, 0.8, 0.3, 1) both;
    }
    @keyframes card-enter {
        0% {
            opacity: 0;
            transform: translateX(-160px) scale(1.35);
            filter: drop-shadow(0 0 0 rgba(255, 214, 110, 0));
        }
        55% {
            opacity: 1;
            transform: translateX(0) scale(1.12);
            filter: drop-shadow(0 0 18px rgba(255, 214, 110, 1));
        }
        100% {
            opacity: 1;
            transform: none;
            filter: drop-shadow(0 0 0 rgba(255, 214, 110, 0));
        }
    }
    .flip-back,
    .flip-face,
    .fly-token {
        transform-box: fill-box;
        transform-origin: center;
    }
    .flip-back {
        animation: flip-back 2.4s ease-in-out forwards;
    }
    .flip-face {
        animation: flip-face 2.4s ease-in-out forwards;
    }
    @keyframes flip-back {
        0% {
            transform: scale(1, 1);
        }
        20% {
            transform: scale(2.4, 2.4);
        }
        45%,
        100% {
            transform: scale(0, 2.4);
        }
    }
    @keyframes flip-face {
        0%,
        45% {
            transform: scale(0, 2.4);
        }
        70% {
            transform: scale(2.4, 2.4);
        }
        100% {
            transform: scale(1, 1);
        }
    }
    .fly-token {
        animation: fly-token 2.3s ease-in-out both;
    }
    @keyframes fly-token {
        from {
            transform: translate(var(--dx), var(--dy)) scale(1.9);
        }
        to {
            transform: translate(0, 0) scale(1);
        }
    }
    .pulse-soft {
        filter: drop-shadow(0 0 2px var(--glow));
        animation: pulse-soft 1.8s ease-in-out infinite;
    }
    @keyframes pulse-soft {
        0%,
        100% {
            opacity: 0.7;
        }
        50% {
            opacity: 1;
        }
    }
    .mine-halo {
        animation: mine-halo-pulse 1.4s ease-in-out infinite;
    }
    @keyframes mine-halo-pulse {
        0%,
        100% {
            opacity: 0.45;
        }
        50% {
            opacity: 1;
        }
    }
    .pulse-mine {
        filter: drop-shadow(0 0 3px var(--glow)) drop-shadow(0 0 3px var(--glow))
            drop-shadow(0 0 6px var(--glow)) drop-shadow(0 0 10px var(--glow));
        animation: pulse-mine 1.4s ease-in-out infinite;
    }
    @keyframes pulse-mine {
        0%,
        100% {
            filter: drop-shadow(0 0 3px var(--glow)) drop-shadow(0 0 3px var(--glow))
                drop-shadow(0 0 5px var(--glow)) drop-shadow(0 0 8px var(--glow));
        }
        50% {
            filter: drop-shadow(0 0 5px var(--glow)) drop-shadow(0 0 5px var(--glow))
                drop-shadow(0 0 10px var(--glow)) drop-shadow(0 0 18px var(--glow))
                drop-shadow(0 0 26px var(--glow));
        }
    }
    .glow-box {
        filter: drop-shadow(0 0 6px var(--glow)) drop-shadow(0 0 12px var(--glow));
        animation: glow-box-pulse 1.4s ease-in-out infinite;
    }
    @keyframes glow-box-pulse {
        0%,
        100% {
            filter: drop-shadow(0 0 4px var(--glow)) drop-shadow(0 0 8px var(--glow));
        }
        50% {
            filter: drop-shadow(0 0 9px var(--glow)) drop-shadow(0 0 20px var(--glow));
        }
    }
    .market-card-actionable {
        outline: 3px solid #ffd166;
        outline-offset: -3px;
    }
    .market-card-picked {
        outline: 4px solid #7fd1ff;
        outline-offset: -4px;
    }
    .market-card:hover {
        animation: market-card-pulse 1.2s ease-in-out infinite;
    }
    @keyframes market-card-pulse {
        0% {
            filter: drop-shadow(0 0 0 rgba(255, 214, 110, 0.9));
        }
        50% {
            filter: drop-shadow(0 0 14px rgba(255, 214, 110, 1));
        }
        100% {
            filter: drop-shadow(0 0 0 rgba(255, 214, 110, 0.9));
        }
    }
</style>
