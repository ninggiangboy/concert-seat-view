import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { STAGE, STAGE_HEIGHT } from '../venue/venue'
import { env, litMaterial, show } from './environment'
import { person } from './geometry'

const centre = STAGE.place === 'centre'
/** Several performers spread out less than a single one who has the runway alone. */
const ROAM = STAGE.stars.length > 1 ? 0.7 : 2.4
const BAND = [-13, -5, 6, 14]

/** Anonymous figures: how many and where they stand follows the show, their looks do not. */
export function Performers() {
  const stars = useRef<THREE.InstancedMesh>(null!), group = useRef<THREE.Group>(null!)
  const dancers = useRef<THREE.InstancedMesh>(null!)
  const { sing, cheer, calm, costume, dark } = useMemo(() => {
    const spot = (k: string) => ({
      emissive: `{ vec3 V = normalize(cameraPosition - vWPos); vec3 n = normalize(vWNorm); float rim = pow(clamp(1.0 - dot(n, V), 0.0, 1.0), 2.0);
        totalEmissiveRadiance += (diffuseColor.rgb*(max(dot(n, normalize(vec3(0.2,0.9,0.7))),0.0)*0.9 + 0.12)*vec3(1.0,0.93,0.84) + mix(uColA,uColB,0.5)*rim)*uShow*${k}; }`,
    })
    return {
      sing: person('sing', 'long', '#f6f1ea').scale(1.06, 1.06, 1.06), cheer: person('cheer'), calm: person('calm'),
      costume: litMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.4 }, spot('1.25')), dark: litMaterial({ color: '#9a90a0', vertexColors: true, roughness: 0.6 }, spot('0.55')),
    }
  }, [])
  const m = useMemo(() => new THREE.Matrix4(), [])
  const turn = useMemo(() => new THREE.Matrix4(), [])
  useFrame(() => {
    group.current.visible = env.uDark.value > 0.3
    if (!group.current.visible) return
    const t = show.time
    STAGE.stars.forEach((s, i) => {
      const x = s.x + Math.sin(t * 0.21 + i * 1.3) * ROAM, z = s.z + Math.cos(t * 0.17 + i * 1.9) * ROAM * 0.7
      // On a stage in the middle everybody sings outwards, and a single performer turns with the stage.
      const facing = centre ? (STAGE.stars.length > 1 ? Math.atan2(x, z) : t * 0.12) : 0
      m.makeRotationY(facing + Math.sin(t * 0.33 + i) * 0.6).multiply(turn.makeRotationZ(Math.sin(t * Math.PI * 0.5 + i * 0.4) * 0.05))
      stars.current.setMatrixAt(i, m.setPosition(x, (s.low ? 1.9 : STAGE_HEIGHT) + Math.abs(Math.sin(t * Math.PI + i * 0.3)) * 0.05, z))
    })
    stars.current.instanceMatrix.needsUpdate = true
    for (let i = 0; i < STAGE.dancers; i++) {
      const hop = Math.abs(Math.sin(t * Math.PI + i * 0.5)) * 0.14, a = (i / STAGE.dancers) * Math.PI * 2 + 0.4 + t * 0.05
      if (centre) m.makeRotationY(a + Math.sin(t * 0.9 + i * 0.6) * 0.5).setPosition(Math.sin(a) * STAGE.radius * 0.36, STAGE_HEIGHT + hop, Math.cos(a) * STAGE.radius * 0.36)
      else m.makeRotationY(Math.sin(t * 0.9 + i * 0.6) * 0.6).setPosition((i - 3.5) * 4.4 + Math.sin(t * 0.6) * 1.6, STAGE_HEIGHT + hop, -49.5 - (i % 2) * 3)
      dancers.current.setMatrixAt(i, m)
    }
    if (dancers.current) dancers.current.instanceMatrix.needsUpdate = true
  })
  return (
    <group ref={group}>
      <instancedMesh ref={stars} args={[sing, costume, STAGE.stars.length]} frustumCulled={false} raycast={() => null} />
      {STAGE.dancers > 0 && <instancedMesh ref={dancers} args={[cheer, dark, STAGE.dancers]} frustumCulled={false} raycast={() => null} />}
      {BAND.slice(0, STAGE.band).map((x) => <mesh key={x} geometry={calm} material={dark} position={[STAGE.band === 1 ? 0 : x, STAGE_HEIGHT + 1.1, -61.5]} raycast={() => null} />)}
    </group>
  )
}
