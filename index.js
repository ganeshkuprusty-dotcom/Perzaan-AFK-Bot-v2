const mineflayer = require('mineflayer')
const express = require('express')
const setupLeaveRejoin = require('./leaveRejoin')
const config = require('./settings.json')

const app = express()
app.get('/', (_req, res) => res.send('AFK bot running'))
app.listen(process.env.PORT || 8080, '0.0.0.0')

let reconnectTimer = null

function createBot() {
  const bot = mineflayer.createBot({
    host: config.server.ip,
    port: Number(config.server.port),
    version: config.server.version,
    username: config['bot-account'].username,
    password: config['bot-account'].password || undefined,
    auth: config['bot-account'].type === 'microsoft' ? 'microsoft' : 'offline',
  })

  setupLeaveRejoin(bot, createBot)

  let msgTimer = null
  let lookTimer = null

  bot.once('spawn', () => {
    console.log(`[AFK] Joined ${config.server.ip}:${config.server.port}`)
    const utils = config.utils
    if (utils['auto-auth'].enabled) {
      const pw = utils['auto-auth'].password
      setTimeout(() => { bot.chat(`/register ${pw} ${pw}`); bot.chat(`/login ${pw}`) }, 1000)
    }
    if (utils['chat-messages'].enabled) {
      const m = utils['chat-messages']
      let i = 0
      msgTimer = setInterval(() => {
        bot.chat(m.messages[i++ % m.messages.length])
        if (!m.repeat && i >= m.messages.length) clearInterval(msgTimer)
      }, Math.max(m['repeat-delay'], 1) * 1000)
    }
    if (config.movement['look-around'].enabled) {
      lookTimer = setInterval(() => {
        bot.look(Math.random() * Math.PI * 2, (Math.random() - 0.5) * Math.PI / 2).catch(() => {})
      }, config.movement['look-around'].interval)
    }
    if (utils['anti-afk'].enabled && utils['anti-afk'].sneak) bot.setControlState('sneak', true)
  })

  if (config.utils['chat-log']) {
    bot.on('chat', (user, message) => console.log(`<${user}> ${message}`))
  }

  bot.on('kicked', (reason) => console.log('[AFK] Kicked:', JSON.stringify(reason)))
  bot.on('error', (err) => console.log('[AFK] Error:', err.message))
  bot.on('end', (reason) => {
    clearInterval(msgTimer)
    clearInterval(lookTimer)
    console.log('[AFK] Disconnected:', reason)
    if (!config.utils['auto-reconnect']) return
    clearTimeout(reconnectTimer)
    reconnectTimer = setTimeout(createBot, config.utils['auto-reconnect-delay'] || 5000)
  })
}

process.on('uncaughtException', (e) => console.log('[AFK] Uncaught:', e.message))
createBot()
