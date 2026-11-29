const { Aedes } = require('aedes')
const aedes = new Aedes()

const server = require('net').createServer(aedes.handle)
const port = 1883

aedes.on('client', (client) => {
  console.log('[Broker] Client connected:', client.id)
})

aedes.on('clientDisconnect', (client) => {
  console.log('[Broker] Client disconnected:', client.id)
})

aedes.on('subscribe', (subscriptions, client) => {
  console.log('[Broker] Client subscribed:', client.id, subscriptions)
})

aedes.on('publish', (packet, client) => {
  console.log('[Broker] Published:', packet.topic, packet.payload.toString())
})

server.listen(port, function () {
  console.log(`MQTT broker listening on port ${port}`)
})