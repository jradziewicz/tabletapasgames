import Fastify, { type FastifyInstance } from 'fastify'
import { GameResult } from '@tabletop/common'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
    vi.stubEnv('FRONTEND_HOST', 'https://site.test')
})
import sendGameEndEmail from './sendGameEndEmail.js'

const game = {
    id: 'game-1',
    name: 'Friday Night',
    typeId: 'title-1',
    result: GameResult.Win,
    winningPlayerIds: ['p1'],
    players: [
        { id: 'p1', userId: 'winner' },
        { id: 'p2', userId: 'player' }
    ]
}

const users: Record<string, object> = {
    winner: { id: 'winner', username: 'Ana', email: 'ana@example.test' },
    player: { id: 'player', username: 'Bo', email: 'bo@example.test' },
    noEmailPrefs: {
        id: 'noEmailPrefs',
        username: 'Cy',
        email: 'cy@example.test',
        preferences: { gameAndCompetitionEmails: false }
    }
}

const servers = new Set<FastifyInstance>()
afterEach(async () => {
    for (const server of servers) await server.close()
    servers.clear()
})

async function taskServer({ dmDelivered }: { dmDelivered: boolean }) {
    const dms: { userId: string; message: string }[] = []
    const emails: string[] = []
    const server = Fastify()
    servers.add(server)
    server.decorate('gameService', {
        getGame: async () => game,
        getTitle: () => ({ info: { metadata: { name: 'Stellar Ventures' } } })
    } as never)
    server.decorate('userService', { getUser: async (id: string) => users[id] } as never)
    server.decorate('discordService', {
        sendDirectMessage: async (userId: string, message: string) => {
            dms.push({ userId, message })
            return dmDelivered
        }
    } as never)
    server.decorate('emailService', {
        sendGameEndEmail: async ({ toEmail }: { toEmail: string }) => {
            emails.push(toEmail)
        }
    } as never)
    await server.register(sendGameEndEmail)
    return { server, dms, emails }
}

function post(server: FastifyInstance, userId: string, toEmail: string) {
    return server.inject({
        method: 'POST',
        url: '/sendGameEndEmail',
        payload: { userId, gameId: 'game-1', toEmail }
    })
}

describe('game end notice', () => {
    it('DMs a Discord bot user instead of emailing them', async () => {
        const { server, dms, emails } = await taskServer({ dmDelivered: true })
        const response = await post(server, 'player', 'bo@example.test')

        expect(response.statusCode).toBe(200)
        expect(emails).toEqual([])
        expect(dms).toEqual([
            {
                userId: 'player',
                message:
                    'Your Stellar Ventures game [Friday Night](https://site.test/game/game-1) has ended. Ana won!'
            }
        ])
    })

    it('emails a player when the DM does not go through or they do not use the bot', async () => {
        const { server, emails } = await taskServer({ dmDelivered: false })
        await post(server, 'player', 'bo@example.test')

        expect(emails).toEqual(['bo@example.test'])
    })

    it('does not email a bot user who opted out of game email when the DM fails', async () => {
        const { server, emails } = await taskServer({ dmDelivered: false })
        await post(server, 'noEmailPrefs', 'cy@example.test')

        expect(emails).toEqual([])
    })
})
