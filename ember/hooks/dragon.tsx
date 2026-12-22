import type { ClientModule } from 'claude-code'

import type { Mood } from '../types'
import { isMouth, pixels, textRows } from './sprite'

type Props = { mood: Mood; isMuted: boolean }

const Dragon: ClientModule<Props, number> = ({ mood, isMuted }, surface) => {
  const { Box, Text } = surface.elements

  if (surface.state === undefined) {
    let tick = 0
    surface.setState(0)
    surface.every(450, () => {
      if (surface.isWindowFocused && !surface.isMotionReduced) surface.setState(++tick)
    })
    surface.onPointer(e => {
      if (e.type === 'down' && e.button === 'left') surface.post(isMouth(e.x, e.y) ? 'mouth' : 'body')
    })
  }

  return (
    <Box flexDirection="column">
      {textRows(pixels(mood, surface.state ?? 0, isMuted)).map(row => (
        <Text wrap="clip">
          {row.map(({ text, ...colors }) => (
            <Text {...colors}>{text}</Text>
          ))}
        </Text>
      ))}
    </Box>
  )
}

export default Dragon
