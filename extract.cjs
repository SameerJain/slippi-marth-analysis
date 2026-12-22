// Node 22+. Pass a UTF-8 file listing one .slp path per line.
const fs = require('node:fs')
const {gzipSync} = require('node:zlib')
const {createHash} = require('node:crypto')
const {SlippiGame, characters, stages, moves} = require('@slippi/slippi-js')
const assert = require('node:assert/strict')
fs.mkdirSync('frames', {recursive:true})
const paths = fs.readFileSync(process.argv[2], 'utf8').trim().split(/\r?\n/).sort()
const seen = new Set()
function extract(file) {
  const data = fs.readFileSync(file)
  const id = createHash('sha256').update(data).digest('hex')
  if (seen.has(id)) return 'duplicate'
  seen.add(id)
  const game = new SlippiGame(data)
  const {players,stageId,isTeams} = game.getSettings()
  const me = players.find(p => p.connectCode === 'SAMA#410')
  if (!me) return 'other or untagged'
  const other = players.find(p => p !== me)
  const char = p => characters.getCharacterShortName(p.characterId)
  if (isTeams || players.length !== 2 || other.type !== 0) return 'other format'
  const end = game.getGameEnd()
  const info = [char(me),other.connectCode,char(other),stages.getStageName(stageId)]
  const status = end?.gameEndMethod === 2 ? 'stock' : 'exit '+end?.gameEndMethod
  const dest = 'frames/'+id+'.gz'
  if (!fs.existsSync(dest)) {
    const stats = game.getStats()
    const frames = game.getFrames()
    const order = [me.playerIndex,other.playerIndex]
    const rows = order.map(i => {
      const row = []
      for (let n=-39; n<=stats.lastFrame; n++) {
        const {pre,post:p} = frames[n].players[i]
        assert.equal(p.frame,n)
        row.push([p.actionStateId,p.positionX,p.positionY,p.percent,p.stocksRemaining,
          p.facingDirection,p.jumpsRemaining,+p.isAirborne,p.lCancelStatus,p.hitlagRemaining,
          pre.joystickX,pre.joystickY,p.lastAttackLanded,p.actionStateCounter,p.shieldSize])
      }
      return row
    })
    const opens = stats.conversions.map(c => [order.indexOf(c.playerIndex),c.startFrame,c.endFrame,
      c.openingType,c.startPercent,c.didKill,c.moves.map(m=>[m.frame,moves.getMoveShortName(m.moveId),m.damage])])
    const actions = stats.actionCounts.find(a=>a.playerIndex===me.playerIndex)
    const meta = [stageId,me.playerIndex,game.getMetadata()?.startAt,end?.placements?.[me.playerIndex]?.position]
    fs.writeFileSync(dest+'.tmp', gzipSync(JSON.stringify({meta,actions,opens,rows}),{level:1}))
    fs.renameSync(dest+'.tmp',dest)
  }
  return [status,...info,id].join('\t')
}
for (const file of paths) {
  try { console.log(file+'\t'+extract(file)) }
  catch (e) { console.log(file+'\terror\t'+e.message) }
}
