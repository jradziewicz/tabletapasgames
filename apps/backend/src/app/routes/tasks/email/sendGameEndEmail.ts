import { FastifyInstance } from 'fastify'
import { Type, type Static } from 'typebox'
import { GameResult, receivesGameAndCompetitionEmail } from '@tabletop/common'

const FRONTEND_HOST = process.env['FRONTEND_HOST'] || ''

type SendGameEndEmailRequest = Static<typeof SendGameEndEmailRequest>
const SendGameEndEmailRequest = Type.Object(
    {
        userId: Type.String(),
        gameId: Type.String(),
        toEmail: Type.String()
    },
    { additionalProperties: false }
)

export default async function (fastify: FastifyInstance) {
    fastify.post<{ Body: SendGameEndEmailRequest }>(
        '/sendGameEndEmail',
        {
            schema: { body: SendGameEndEmailRequest }
        },
        async function (request, reply) {
            const { userId, gameId, toEmail } = request.body

            const game = await fastify.gameService.getGame({ gameId })
            if (!game) {
                fastify.log.error(`Game ${gameId} not found, cannot send game end email`)
                return
            }

            const definition = fastify.gameService.getTitle(game.typeId)
            if (!definition) {
                fastify.log.error(`Title ${game.typeId} not supported, cannot send game end email`)
                return
            }

            const playersById = new Map(game.players.map((player) => [player.id, player]))
            const winnerUserIds = game.winningPlayerIds
                .map((playerId) => playersById.get(playerId)?.userId)
                .filter((userId): userId is string => !!userId)

            const winners = await Promise.all(
                winnerUserIds.map(async (userId) => await fastify.userService.getUser(userId))
            )
            const validWinners = winners.filter((w) => w !== undefined)

            const url = `${FRONTEND_HOST}/game/${gameId}`

            // Players who use the Discord bot get a DM that the game ended instead of the email.
            // If the DM doesn't go through (or they don't use the bot), the email goes as before.
            if (game.result) {
                const message = gameEndedDiscordMessage({
                    result: game.result,
                    winners: validWinners.map((w) => w.username || 'A Player'),
                    gameName: game.name,
                    title: definition.info.metadata.name,
                    url
                })
                let sentToDiscord = false
                try {
                    sentToDiscord = await fastify.discordService.sendDirectMessage(userId, message)
                } catch (e) {
                    fastify.log.error(e, `Error sending game end Discord DM for game ${gameId}`)
                }
                if (sentToDiscord) {
                    await reply.code(200).send()
                    return
                }
            }

            // The task is also queued for bot users who have opted out of game email, so the
            // preference is checked again here before falling back to email.
            const user = await fastify.userService.getUser(userId)
            if (!user || !receivesGameAndCompetitionEmail(user)) {
                await reply.code(200).send()
                return
            }

            await fastify.emailService.sendGameEndEmail({
                winners: validWinners,
                game,
                definition,
                url,
                toEmail
            })

            await reply.code(200).send()
        }
    )
}

function gameEndedDiscordMessage({
    result,
    winners,
    gameName,
    title,
    url
}: {
    result: GameResult
    winners: string[]
    gameName: string
    title: string
    url: string
}): string {
    const winnerNames = formatNames(winners)
    const resultText =
        result === GameResult.Draw
            ? `${winnerNames} tied.`
            : result === GameResult.Abandoned
              ? 'The game was abandoned.'
              : `${winnerNames} won!`
    return `Your ${title} game [${gameName}](${url}) has ended. ${resultText}`
}

function formatNames(names: string[]): string {
    if (names.length === 0) return 'Someone'
    if (names.length === 1) return names[0]
    return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}
