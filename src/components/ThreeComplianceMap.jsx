import {
  useEffect,
  useRef,
  useState,
} from 'react'

import * as THREE from 'three'

import {
  OrbitControls,
} from 'three/addons/controls/OrbitControls.js'

import {
  mergeGeometries,
} from 'three/addons/utils/BufferGeometryUtils.js'

const STATUS_COLORS = {
  Compliant: '#16845B',
  'At Risk': '#C83B32',
  'Needs Review': '#D9911B',
  Unknown: '#8B9095',
}

const STATUS_PRIORITY = {
  'At Risk': 4,
  'Needs Review': 3,
  Unknown: 2,
  Compliant: 1,
}

const CENTER_LONGITUDE = -73.935242
const CENTER_LATITUDE = 40.73061

const START_LONGITUDE = -73.9665
const START_LATITUDE = 40.7812

const EARTH_RADIUS = 6378137
const FEET_TO_METERS = 0.3048

const FIXED_CAMERA_OFFSET =
  new THREE.Vector3(
    0,
    2450,
    420,
  )

const PRELOAD_RADIUS = 2
const RETAIN_RADIUS = 3

const WALL_COLOR =
  new THREE.Color('#F1F2F0')

const CONTEXT_COLOR =
  '#BEC3C0'

function normalizeBbl(value) {
  if (
    value === null ||
    value === undefined
  ) {
    return ''
  }

  return String(value)
    .trim()
    .replace(/\.0+$/, '')
}

function normalizeBorough(value) {
  if (!value) {
    return 'Unknown'
  }

  const normalized =
    String(value)
      .trim()
      .toLowerCase()

  const boroughMap = {
    manhattan: 'Manhattan',
    bronx: 'Bronx',
    brooklyn: 'Brooklyn',
    queens: 'Queens',
    'staten is': 'Staten Island',
    'staten island': 'Staten Island',
  }

  return (
    boroughMap[normalized] ||
    value
  )
}

function projectCoordinate(
  longitude,
  latitude,
) {
  const longitudeRadians =
    Number(longitude) *
    Math.PI /
    180

  const latitudeRadians =
    Number(latitude) *
    Math.PI /
    180

  const centerLongitudeRadians =
    CENTER_LONGITUDE *
    Math.PI /
    180

  const centerLatitudeRadians =
    CENTER_LATITUDE *
    Math.PI /
    180

  const x =
    EARTH_RADIUS *
    (
      longitudeRadians -
      centerLongitudeRadians
    )

  const mercatorY =
    EARTH_RADIUS *
    Math.log(
      Math.tan(
        Math.PI / 4 +
        latitudeRadians / 2,
      ),
    )

  const centerMercatorY =
    EARTH_RADIUS *
    Math.log(
      Math.tan(
        Math.PI / 4 +
        centerLatitudeRadians / 2,
      ),
    )

  return {
    x,

    y:
      mercatorY -
      centerMercatorY,
  }
}

function unprojectCoordinate(
  x,
  projectedY,
) {
  const centerLongitudeRadians =
    CENTER_LONGITUDE *
    Math.PI /
    180

  const centerLatitudeRadians =
    CENTER_LATITUDE *
    Math.PI /
    180

  const centerMercatorY =
    EARTH_RADIUS *
    Math.log(
      Math.tan(
        Math.PI / 4 +
        centerLatitudeRadians / 2,
      ),
    )

  const longitudeRadians =
    x / EARTH_RADIUS +
    centerLongitudeRadians

  const mercatorY =
    projectedY +
    centerMercatorY

  const latitudeRadians =
    2 *
      Math.atan(
        Math.exp(
          mercatorY /
          EARTH_RADIUS,
        ),
      ) -
    Math.PI / 2

  return {
    longitude:
      longitudeRadians *
      180 /
      Math.PI,

    latitude:
      latitudeRadians *
      180 /
      Math.PI,
  }
}

function createPath(ring) {
  if (
    !Array.isArray(ring) ||
    ring.length < 3
  ) {
    return null
  }

  const first =
    projectCoordinate(
      ring[0][0],
      ring[0][1],
    )

  const path =
    new THREE.Path()

  path.moveTo(
    first.x,
    first.y,
  )

  for (
    let index = 1;
    index < ring.length;
    index += 1
  ) {
    const point =
      projectCoordinate(
        ring[index][0],
        ring[index][1],
      )

    path.lineTo(
      point.x,
      point.y,
    )
  }

  path.closePath()

  return path
}

function createShapeFromPolygon(
  polygon,
) {
  if (
    !Array.isArray(polygon) ||
    polygon.length === 0
  ) {
    return null
  }

  const outerPath =
    createPath(
      polygon[0],
    )

  if (!outerPath) {
    return null
  }

  const shape =
    new THREE.Shape()

  shape.curves =
    outerPath.curves

  shape.currentPoint.copy(
    outerPath.currentPoint,
  )

  for (
    let index = 1;
    index < polygon.length;
    index += 1
  ) {
    const hole =
      createPath(
        polygon[index],
      )

    if (hole) {
      shape.holes.push(hole)
    }
  }

  return shape
}

function getPolygons(geometry) {
  if (!geometry) {
    return []
  }

  if (
    geometry.type === 'Polygon'
  ) {
    return [
      geometry.coordinates,
    ]
  }

  if (
    geometry.type ===
    'MultiPolygon'
  ) {
    return geometry.coordinates
  }

  return []
}

function getHeightMeters(value) {
  const height =
    Number(value)

  if (
    !Number.isFinite(height) ||
    height <= 0
  ) {
    return 10
  }

  return Math.min(
    Math.max(
      height *
      FEET_TO_METERS,
      3,
    ),
    400,
  )
}

function choosePrimaryBuilding(
  bbls,
  buildingsByBbl,
) {
  const buildings =
    bbls
      .map(
        (bbl) =>
          buildingsByBbl[
            normalizeBbl(bbl)
          ],
      )
      .filter(Boolean)

  if (
    buildings.length === 0
  ) {
    return null
  }

  return buildings.reduce(
    (
      selected,
      building,
    ) => {
      const selectedPriority =
        STATUS_PRIORITY[
          selected.status
        ] || 0

      const buildingPriority =
        STATUS_PRIORITY[
          building.status
        ] || 0

      return buildingPriority >
        selectedPriority
        ? building
        : selected
    },
    buildings[0],
  )
}

function addArchitecturalColors(
  geometry,
  status,
) {
  geometry.computeVertexNormals()

  const position =
    geometry.getAttribute(
      'position',
    )

  const normal =
    geometry.getAttribute(
      'normal',
    )

  if (
    !position ||
    !normal
  ) {
    return
  }

  const statusColor =
    new THREE.Color(
      STATUS_COLORS[
        status
      ] ||
      STATUS_COLORS.Unknown,
    )

  const colors =
    new Float32Array(
      position.count * 3,
    )

  for (
    let index = 0;
    index < position.count;
    index += 1
  ) {
    const isRoof =
      normal.getY(index) >
      0.65

    const color =
      isRoof
        ? statusColor
        : WALL_COLOR

    colors[
      index * 3
    ] = color.r

    colors[
      index * 3 + 1
    ] = color.g

    colors[
      index * 3 + 2
    ] = color.b
  }

  geometry.setAttribute(
    'color',
    new THREE.BufferAttribute(
      colors,
      3,
    ),
  )
}

function findRange(
  ranges,
  faceIndex,
) {
  let low = 0
  let high =
    ranges.length - 1

  while (low <= high) {
    const middle =
      Math.floor(
        (low + high) / 2,
      )

    const range =
      ranges[middle]

    if (
      faceIndex <
      range.startFace
    ) {
      high =
        middle - 1
    } else if (
      faceIndex >
      range.endFace
    ) {
      low =
        middle + 1
    } else {
      return range
    }
  }

  return null
}

function createContextGeometry(
  building,
) {
  const polygons =
    getPolygons(
      building.geometry,
    )

  const height =
    getHeightMeters(
      building.heightRoof,
    )

  const geometries = []

  for (
    const polygon of polygons
  ) {
    const shape =
      createShapeFromPolygon(
        polygon,
      )

    if (!shape) {
      continue
    }

    const geometry =
      new THREE.ExtrudeGeometry(
        shape,
        {
          depth: height,
          bevelEnabled: false,
          curveSegments: 1,
          steps: 1,
        },
      )

    geometry.rotateX(
      -Math.PI / 2,
    )

    const nonIndexed =
      geometry.index
        ? geometry.toNonIndexed()
        : geometry

    if (
      nonIndexed !== geometry
    ) {
      geometry.dispose()
    }

    geometries.push(
      nonIndexed,
    )
  }

  if (
    geometries.length === 0
  ) {
    return null
  }

  if (
    geometries.length === 1
  ) {
    return geometries[0]
  }

  const merged =
    mergeGeometries(
      geometries,
      false,
    )

  geometries.forEach(
    (geometry) =>
      geometry.dispose(),
  )

  return merged
}

function getChunkIds(
  manifest,
  controls,
  radius,
) {
  const geographicTarget =
    unprojectCoordinate(
      controls.target.x,
      -controls.target.z,
    )

  const column =
    Math.floor(
      (
        geographicTarget.longitude -
        manifest.bounds
          .minLongitude
      ) /
        manifest
          .cellLongitudeSize,
    )

  const row =
    Math.floor(
      (
        geographicTarget.latitude -
        manifest.bounds
          .minLatitude
      ) /
        manifest
          .cellLatitudeSize,
    )

  const ids =
    new Set()

  for (
    let rowOffset =
      -radius;
    rowOffset <= radius;
    rowOffset += 1
  ) {
    for (
      let columnOffset =
        -radius;
      columnOffset <= radius;
      columnOffset += 1
    ) {
      ids.add(
        `${
          column +
          columnOffset
        }_${
          row +
          rowOffset
        }`,
      )
    }
  }

  return ids
}

function setFixedCameraTarget(
  camera,
  controls,
  x,
  z,
) {
  controls.target.set(
    x,
    0,
    z,
  )

  camera.position.set(
    x +
      FIXED_CAMERA_OFFSET.x,

    FIXED_CAMERA_OFFSET.y,

    z +
      FIXED_CAMERA_OFFSET.z,
  )

  camera.up.set(
    0,
    0,
    -1,
  )

  camera.lookAt(
    controls.target,
  )

  controls.update()
}

function ThreeComplianceMap({
  buildingsByBbl,
  borough,
  statuses,
  focusBbl,
  onSelect,
  onReady,
}) {
  const wrapperRef =
    useRef(null)

  const canvasHostRef =
    useRef(null)

  const sceneStateRef =
    useRef(null)

  const [
    loadingMessage,
    setLoadingMessage,
  ] = useState(
    'Loading NYC building footprints...',
  )

  const [
    movingToBuilding,
    setMovingToBuilding,
  ] = useState(false)

  const [error, setError] =
    useState('')

  useEffect(() => {
    let cancelled = false

    const wrapper =
      wrapperRef.current

    const canvasHost =
      canvasHostRef.current

    if (
      !wrapper ||
      !canvasHost
    ) {
      return undefined
    }

    async function initialize() {
      let renderer = null

      try {
        setError('')

        const [
          footprintResponse,
          manifestResponse,
        ] =
          await Promise.all([
            fetch(
              '/data/ll97-building-footprints.geojson',
            ),

            fetch(
              '/data/nyc-context/manifest.json',
            ),
          ])

        if (
          !footprintResponse.ok
        ) {
          throw new Error(
            `Footprint request failed with status ${footprintResponse.status}.`,
          )
        }

        if (
          !manifestResponse.ok
        ) {
          throw new Error(
            `NYC context manifest request failed with status ${manifestResponse.status}.`,
          )
        }

        const [
          footprintData,
          contextManifest,
        ] =
          await Promise.all([
            footprintResponse.json(),
            manifestResponse.json(),
          ])

        if (cancelled) {
          return
        }

        setLoadingMessage(
          'Building LL97 3D model...',
        )

        const scene =
          new THREE.Scene()

        scene.background =
          new THREE.Color(
            '#FAFAF8',
          )

        scene.fog =
          new THREE.Fog(
            '#FAFAF8',
            18000,
            60000,
          )

        const width =
          Math.max(
            wrapper.clientWidth,
            1,
          )

        const height =
          Math.max(
            wrapper.clientHeight,
            1,
          )

        const camera =
          new THREE.PerspectiveCamera(
            36,
            width / height,
            5,
            120000,
          )

        renderer =
          new THREE.WebGLRenderer({
            antialias: true,
            alpha: false,
            powerPreference:
              'high-performance',
          })

        renderer.setPixelRatio(
          Math.min(
            window.devicePixelRatio,
            1.3,
          ),
        )

        renderer.setSize(
          width,
          height,
          false,
        )

        renderer.outputColorSpace =
          THREE.SRGBColorSpace

        renderer.shadowMap.enabled =
          true

        renderer.shadowMap.type =
          THREE.PCFSoftShadowMap

        renderer.domElement.style.width =
          '100%'

        renderer.domElement.style.height =
          '100%'

        renderer.domElement.style.display =
          'block'

        canvasHost.replaceChildren(
          renderer.domElement,
        )

        const controls =
          new OrbitControls(
            camera,
            renderer.domElement,
          )

        controls.enableDamping =
          true

        controls.dampingFactor =
          0.08

        /*
         * Fixed zoom.
         */
        controls.enableZoom =
          false

        /*
         * Panning stays enabled.
         */
        controls.enablePan =
          true

        controls.screenSpacePanning =
          true

        controls.panSpeed =
          0.42

        /*
         * Rotation is allowed, but only
         * inside a narrow architectural
         * viewing range.
         *
         * The user cannot spin around
         * the entire city or pull the
         * camera down toward the horizon.
         */
        controls.enableRotate =
          true

        controls.rotateSpeed =
          0.32

        /*
         * Vertical tilt limits.
         *
         * 0 degrees = directly overhead.
         * 90 degrees = horizon.
         *
         * We keep the camera between
         * roughly 5 and 28 degrees from
         * overhead.
         */
        controls.minPolarAngle =
          THREE.MathUtils.degToRad(
            5,
          )

        controls.maxPolarAngle =
          THREE.MathUtils.degToRad(
            28,
          )

        /*
         * Left/right rotation limits.
         *
         * Users can rotate slightly
         * around the target, but only
         * ±18 degrees.
         */
        controls.minAzimuthAngle =
          THREE.MathUtils.degToRad(
            -18,
          )

        controls.maxAzimuthAngle =
          THREE.MathUtils.degToRad(
            18,
          )

        const start =
          projectCoordinate(
            START_LONGITUDE,
            START_LATITUDE,
          )

        setFixedCameraTarget(
          camera,
          controls,
          start.x,
          -start.y,
        )

        const hemisphereLight =
          new THREE.HemisphereLight(
            '#FFFFFF',
            '#C8CCCA',
            2.0,
          )

        scene.add(
          hemisphereLight,
        )

        const directionalLight =
          new THREE.DirectionalLight(
            '#FFFFFF',
            2.5,
          )

        directionalLight.position.set(
          -18000,
          42000,
          24000,
        )

        directionalLight.castShadow =
          true

        directionalLight.shadow.mapSize.set(
          2048,
          2048,
        )

        directionalLight.shadow.camera.left =
          -10000

        directionalLight.shadow.camera.right =
          10000

        directionalLight.shadow.camera.top =
          10000

        directionalLight.shadow.camera.bottom =
          -10000

        directionalLight.shadow.camera.near =
          100

        directionalLight.shadow.camera.far =
          70000

        scene.add(
          directionalLight,
        )

        const fillLight =
          new THREE.DirectionalLight(
            '#FFFFFF',
            0.6,
          )

        fillLight.position.set(
          28000,
          18000,
          -26000,
        )

        scene.add(fillLight)

        const groundGeometry =
          new THREE.PlaneGeometry(
            120000,
            120000,
          )

        const groundMaterial =
          new THREE.MeshStandardMaterial({
            color: '#FAFAF8',
            roughness: 1,
            metalness: 0,
          })

        const ground =
          new THREE.Mesh(
            groundGeometry,
            groundMaterial,
          )

        ground.rotation.x =
          -Math.PI / 2

        ground.position.y = -1

        ground.receiveShadow =
          true

        scene.add(ground)

        const ll97Material =
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.8,
            metalness: 0,
            side:
              THREE.FrontSide,
          })

        const contextMaterial =
          new THREE.MeshLambertMaterial({
            color:
              CONTEXT_COLOR,

            side:
              THREE.FrontSide,
          })

        const groupGeometryMap =
          new Map()

        const buildingCenters =
          new Map()

        let processed = 0

        for (
          const feature of
          footprintData.features
        ) {
          if (cancelled) {
            return
          }

          const bbls =
            (
              feature.properties
                ?.ll97Bbls ||
              []
            )
              .map(normalizeBbl)
              .filter(Boolean)

          const primary =
            choosePrimaryBuilding(
              bbls,
              buildingsByBbl,
            )

          if (!primary) {
            continue
          }

          const status =
            STATUS_COLORS[
              primary.status
            ]
              ? primary.status
              : 'Unknown'

          const buildingBorough =
            normalizeBorough(
              primary.borough,
            )

          const groupKey =
            `${buildingBorough}::${status}`

          if (
            !groupGeometryMap.has(
              groupKey,
            )
          ) {
            groupGeometryMap.set(
              groupKey,
              {
                borough:
                  buildingBorough,

                status,

                geometries: [],

                ranges: [],

                faceCount: 0,
              },
            )
          }

          const group =
            groupGeometryMap.get(
              groupKey,
            )

          const polygons =
            getPolygons(
              feature.geometry,
            )

          const heightMeters =
            getHeightMeters(
              feature.properties
                ?.heightRoof,
            )

          const featureGeometries =
            []

          let centerX = 0
          let centerZ = 0
          let centerPoints = 0

          for (
            const polygon of
            polygons
          ) {
            const shape =
              createShapeFromPolygon(
                polygon,
              )

            if (!shape) {
              continue
            }

            const geometry =
              new THREE.ExtrudeGeometry(
                shape,
                {
                  depth:
                    heightMeters,

                  bevelEnabled:
                    false,

                  curveSegments: 1,

                  steps: 1,
                },
              )

            geometry.rotateX(
              -Math.PI / 2,
            )

            addArchitecturalColors(
              geometry,
              status,
            )

            geometry.computeBoundingBox()

            const boundingBox =
              geometry.boundingBox

            if (boundingBox) {
              centerX +=
                (
                  boundingBox.min.x +
                  boundingBox.max.x
                ) /
                2

              centerZ +=
                (
                  boundingBox.min.z +
                  boundingBox.max.z
                ) /
                2

              centerPoints += 1
            }

            const nonIndexed =
              geometry.index
                ? geometry.toNonIndexed()
                : geometry

            if (
              nonIndexed !==
              geometry
            ) {
              geometry.dispose()
            }

            featureGeometries.push(
              nonIndexed,
            )
          }

          if (
            featureGeometries.length ===
            0
          ) {
            continue
          }

          const mergedFeature =
            featureGeometries.length ===
            1
              ? featureGeometries[0]
              : mergeGeometries(
                  featureGeometries,
                  false,
                )

          if (!mergedFeature) {
            featureGeometries.forEach(
              (geometry) =>
                geometry.dispose(),
            )

            continue
          }

          if (
            featureGeometries.length >
            1
          ) {
            featureGeometries.forEach(
              (geometry) =>
                geometry.dispose(),
            )
          }

          const position =
            mergedFeature.getAttribute(
              'position',
            )

          if (!position) {
            mergedFeature.dispose()
            continue
          }

          const faces =
            position.count / 3

          const startFace =
            group.faceCount

          const endFace =
            startFace +
            faces -
            1

          group.ranges.push({
            startFace,
            endFace,

            bbl:
              normalizeBbl(
                primary.bbl ||
                primary.id,
              ),
          })

          group.faceCount +=
            faces

          group.geometries.push(
            mergedFeature,
          )

          if (
            centerPoints > 0
          ) {
            const center = {
              x:
                centerX /
                centerPoints,

              z:
                centerZ /
                centerPoints,
            }

            for (
              const bbl of bbls
            ) {
              if (
                !buildingCenters.has(
                  bbl,
                )
              ) {
                buildingCenters.set(
                  bbl,
                  center,
                )
              }
            }
          }

          processed += 1

          if (
            processed % 400 ===
            0
          ) {
            setLoadingMessage(
              `Building LL97 3D model... ${processed.toLocaleString()} footprints`,
            )

            await new Promise(
              (resolve) =>
                requestAnimationFrame(
                  resolve,
                ),
            )
          }
        }

        if (cancelled) {
          return
        }

        setLoadingMessage(
          'Optimizing compliance buildings...',
        )

        await new Promise(
          (resolve) =>
            requestAnimationFrame(
              resolve,
            ),
        )

        const mapMeshes = []

        for (
          const group of
          groupGeometryMap.values()
        ) {
          if (
            group.geometries
              .length === 0
          ) {
            continue
          }

          const merged =
            group.geometries
              .length === 1
              ? group.geometries[0]
              : mergeGeometries(
                  group.geometries,
                  false,
                )

          if (!merged) {
            continue
          }

          if (
            group.geometries
              .length > 1
          ) {
            group.geometries.forEach(
              (geometry) =>
                geometry.dispose(),
            )
          }

          merged.computeVertexNormals()

          const mesh =
            new THREE.Mesh(
              merged,
              ll97Material,
            )

          mesh.castShadow =
            true

          mesh.receiveShadow =
            true

          mesh.renderOrder = 1

          mesh.userData = {
            borough:
              group.borough,

            status:
              group.status,

            ranges:
              group.ranges,
          }

          scene.add(mesh)

          mapMeshes.push(mesh)
        }

        const contextChunkMap =
          new Map()

        const contextChunkById =
          new Map()

        const loadingChunkPromises =
          new Map()

        for (
          const chunk of
          contextManifest.chunks ||
          []
        ) {
          contextChunkById.set(
            chunk.id,
            chunk,
          )
        }

        async function buildContextChunk(
          chunk,
        ) {
          if (
            contextChunkMap.has(
              chunk.id,
            )
          ) {
            return true
          }

          if (
            loadingChunkPromises.has(
              chunk.id,
            )
          ) {
            return loadingChunkPromises.get(
              chunk.id,
            )
          }

          const loadPromise =
            (async () => {
              try {
                const response =
                  await fetch(
                    `/data/nyc-context/${chunk.file}`,
                  )

                if (
                  !response.ok ||
                  cancelled
                ) {
                  return false
                }

                const payload =
                  await response.json()

                if (cancelled) {
                  return false
                }

                const geometries = []

                let processedBuildings =
                  0

                for (
                  const building of
                  payload.buildings ||
                  []
                ) {
                  if (cancelled) {
                    geometries.forEach(
                      (geometry) =>
                        geometry.dispose(),
                    )

                    return false
                  }

                  const geometry =
                    createContextGeometry(
                      building,
                    )

                  if (geometry) {
                    geometries.push(
                      geometry,
                    )
                  }

                  processedBuildings += 1

                  if (
                    processedBuildings %
                      250 ===
                    0
                  ) {
                    await new Promise(
                      (resolve) =>
                        requestAnimationFrame(
                          resolve,
                        ),
                    )
                  }
                }

                if (
                  geometries.length ===
                  0
                ) {
                  return false
                }

                const merged =
                  geometries.length ===
                  1
                    ? geometries[0]
                    : mergeGeometries(
                        geometries,
                        false,
                      )

                if (
                  geometries.length > 1
                ) {
                  geometries.forEach(
                    (geometry) =>
                      geometry.dispose(),
                  )
                }

                if (
                  !merged ||
                  cancelled
                ) {
                  merged?.dispose()

                  return false
                }

                if (
                  contextChunkMap.has(
                    chunk.id,
                  )
                ) {
                  merged.dispose()

                  return true
                }

                merged.computeVertexNormals()

                const mesh =
                  new THREE.Mesh(
                    merged,
                    contextMaterial,
                  )

                mesh.castShadow =
                  false

                mesh.receiveShadow =
                  false

                mesh.renderOrder = 0

                scene.add(mesh)

                contextChunkMap.set(
                  chunk.id,
                  mesh,
                )

                return true
              } catch (
                chunkError
              ) {
                console.warn(
                  `Unable to load context chunk ${chunk.id}:`,
                  chunkError,
                )

                return false
              } finally {
                loadingChunkPromises.delete(
                  chunk.id,
                )
              }
            })()

          loadingChunkPromises.set(
            chunk.id,
            loadPromise,
          )

          return loadPromise
        }

        async function loadChunkSet(
          ids,
        ) {
          const chunks =
            Array.from(ids)
              .map(
                (id) =>
                  contextChunkById.get(
                    id,
                  ),
              )
              .filter(Boolean)
              .filter(
                (chunk) =>
                  !contextChunkMap.has(
                    chunk.id,
                  ),
              )

          const concurrency = 2

          for (
            let index = 0;
            index <
            chunks.length;
            index += concurrency
          ) {
            if (cancelled) {
              return
            }

            const batch =
              chunks.slice(
                index,
                index +
                  concurrency,
              )

            await Promise.all(
              batch.map(
                (chunk) =>
                  buildContextChunk(
                    chunk,
                  ),
              ),
            )
          }
        }

        function pruneContextChunks() {
          const retainIds =
            getChunkIds(
              contextManifest,
              controls,
              RETAIN_RADIUS,
            )

          for (
            const [
              chunkId,
              mesh,
            ] of
            contextChunkMap
          ) {
            if (
              retainIds.has(
                chunkId,
              )
            ) {
              continue
            }

            scene.remove(mesh)

            mesh.geometry.dispose()

            contextChunkMap.delete(
              chunkId,
            )
          }
        }

        async function prepareCurrentArea() {
          const preloadIds =
            getChunkIds(
              contextManifest,
              controls,
              PRELOAD_RADIUS,
            )

          await loadChunkSet(
            preloadIds,
          )

          if (!cancelled) {
            pruneContextChunks()
          }
        }

        let panPreloadTimer = null

        function schedulePanPreload() {
          if (panPreloadTimer) {
            window.clearTimeout(
              panPreloadTimer,
            )
          }

          panPreloadTimer =
            window.setTimeout(
              () => {
                prepareCurrentArea()
              },
              80,
            )
        }

        controls.addEventListener(
          'change',
          schedulePanPreload,
        )

        const raycaster =
          new THREE.Raycaster()

        const pointer =
          new THREE.Vector2()

        function selectFromPointer(
          event,
        ) {
          const rect =
            renderer.domElement
              .getBoundingClientRect()

          pointer.x =
            (
              (
                event.clientX -
                rect.left
              ) /
                rect.width
            ) *
              2 -
            1

          pointer.y =
            -(
              (
                event.clientY -
                rect.top
              ) /
                rect.height
            ) *
              2 +
            1

          raycaster.setFromCamera(
            pointer,
            camera,
          )

          const intersections =
            raycaster.intersectObjects(
              mapMeshes.filter(
                (mesh) =>
                  mesh.visible,
              ),
              false,
            )

          if (
            intersections.length ===
            0
          ) {
            return
          }

          const intersection =
            intersections[0]

          const range =
            findRange(
              intersection.object
                .userData.ranges,
              intersection.faceIndex,
            )

          if (!range) {
            return
          }

          const selected =
            buildingsByBbl[
              range.bbl
            ]

          if (selected) {
            onSelect?.(selected)
          }
        }

        let pointerDown =
          null

        function handlePointerDown(
          event,
        ) {
          pointerDown = {
            x: event.clientX,
            y: event.clientY,
          }
        }

        function handlePointerUp(
          event,
        ) {
          if (!pointerDown) {
            return
          }

          const distance =
            Math.hypot(
              event.clientX -
                pointerDown.x,

              event.clientY -
                pointerDown.y,
            )

          pointerDown = null

          if (distance < 6) {
            selectFromPointer(
              event,
            )
          }
        }

        renderer.domElement
          .addEventListener(
            'pointerdown',
            handlePointerDown,
          )

        renderer.domElement
          .addEventListener(
            'pointerup',
            handlePointerUp,
          )

        function resize() {
          const nextWidth =
            Math.max(
              wrapper.clientWidth,
              1,
            )

          const nextHeight =
            Math.max(
              wrapper.clientHeight,
              1,
            )

          camera.aspect =
            nextWidth /
            nextHeight

          camera.updateProjectionMatrix()

          renderer.setSize(
            nextWidth,
            nextHeight,
            false,
          )
        }

        const resizeObserver =
          new ResizeObserver(
            resize,
          )

        resizeObserver.observe(
          wrapper,
        )

        let animationFrame

        function animate() {
          animationFrame =
            requestAnimationFrame(
              animate,
            )

          controls.update()

          renderer.render(
            scene,
            camera,
          )
        }

        sceneStateRef.current = {
          scene,
          camera,
          controls,
          renderer,
          mapMeshes,
          buildingCenters,
          contextChunkMap,
          loadingChunkPromises,
          resizeObserver,
          handlePointerDown,
          handlePointerUp,
          schedulePanPreload,
          prepareCurrentArea,
          ll97Material,
          contextMaterial,
          groundGeometry,
          groundMaterial,

          get animationFrame() {
            return animationFrame
          },

          get panPreloadTimer() {
            return panPreloadTimer
          },
        }

        animate()

        setLoadingMessage(
          'Preparing Central Park map...',
        )

        await prepareCurrentArea()

        if (cancelled) {
          return
        }

        setLoadingMessage('')

        onReady?.({
          footprintCount:
            footprintData
              .features.length,

          matchedBblCount:
            footprintData
              .metadata
              ?.matchedBblCount,

          missingBblCount:
            footprintData
              .metadata
              ?.missingBblCount,
        })
      } catch (caughtError) {
        console.error(
          'Failed to initialize 3D map:',
          caughtError,
        )

        if (renderer) {
          try {
            renderer.dispose()
          } catch {
            // Ignore cleanup errors.
          }
        }

        if (!cancelled) {
          setError(
            caughtError?.message ||
              'Unable to load the 3D building map.',
          )

          setLoadingMessage('')
        }
      }
    }

    initialize()

    return () => {
      cancelled = true

      const state =
        sceneStateRef.current

      if (!state) {
        canvasHost.replaceChildren()
        return
      }

      if (
        state.panPreloadTimer
      ) {
        window.clearTimeout(
          state.panPreloadTimer,
        )
      }

      cancelAnimationFrame(
        state.animationFrame,
      )

      state.resizeObserver?.disconnect()

      state.controls.removeEventListener(
        'change',
        state.schedulePanPreload,
      )

      state.renderer.domElement
        .removeEventListener(
          'pointerdown',
          state.handlePointerDown,
        )

      state.renderer.domElement
        .removeEventListener(
          'pointerup',
          state.handlePointerUp,
        )

      state.controls.dispose()

      state.mapMeshes.forEach(
        (mesh) => {
          state.scene.remove(mesh)

          mesh.geometry.dispose()
        },
      )

      for (
        const mesh of
        state.contextChunkMap.values()
      ) {
        state.scene.remove(mesh)

        mesh.geometry.dispose()
      }

      state.contextChunkMap.clear()

      state.ll97Material.dispose()

      state.contextMaterial.dispose()

      state.groundGeometry.dispose()

      state.groundMaterial.dispose()

      state.renderer.dispose()

      canvasHost.replaceChildren()

      sceneStateRef.current = null
    }
  }, [
    buildingsByBbl,
    onReady,
    onSelect,
  ])

  useEffect(() => {
    const state =
      sceneStateRef.current

    if (!state) {
      return
    }

    state.mapMeshes.forEach(
      (mesh) => {
        const statusVisible =
          statuses[
            mesh.userData.status
          ] !== false

        const boroughVisible =
          borough === 'All' ||
          mesh.userData.borough ===
            borough

        mesh.visible =
          statusVisible &&
          boroughVisible
      },
    )
  }, [
    borough,
    statuses,
  ])

  useEffect(() => {
    if (!focusBbl) {
      return
    }

    const state =
      sceneStateRef.current

    if (!state) {
      return
    }

    const center =
      state.buildingCenters.get(
        normalizeBbl(
          focusBbl,
        ),
      )

    if (!center) {
      return
    }

    let cancelledMove = false

    async function moveToBuilding() {
      setMovingToBuilding(true)

      setFixedCameraTarget(
        state.camera,
        state.controls,
        center.x,
        center.z,
      )

      await state.prepareCurrentArea()

      if (!cancelledMove) {
        setMovingToBuilding(false)
      }
    }

    moveToBuilding()

    return () => {
      cancelledMove = true
    }
  }, [focusBbl])

  return (
    <div
      ref={wrapperRef}
      className="relative h-[420px] w-full overflow-hidden border border-gray-300 bg-[#FAFAF8] sm:h-[520px] lg:h-[620px]"
    >
      <div
        ref={canvasHostRef}
        className="absolute inset-0"
      />

      {loadingMessage && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#FAFAF8]">
          <div className="max-w-sm px-6 text-center">
            <p className="font-bold text-black">
              Loading 3D NYC map
            </p>

            <p className="mt-2 text-sm text-gray-600">
              {loadingMessage}
            </p>
          </div>
        </div>
      )}

      {movingToBuilding &&
        !loadingMessage &&
        !error && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#FAFAF8]">
            <div className="text-center">
              <p className="font-bold text-black">
                Locating building
              </p>

              <p className="mt-2 text-sm text-gray-600">
                Preparing surrounding NYC buildings…
              </p>
            </div>
          </div>
        )}

      {error && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-white px-6 text-center">
          <div className="max-w-md">
            <p className="font-bold text-red-800">
              3D map unavailable
            </p>

            <p className="mt-2 break-words text-sm text-gray-600">
              {error}
            </p>
          </div>
        </div>
      )}

      {!loadingMessage &&
        !movingToBuilding &&
        !error && (
          <div className="pointer-events-none absolute bottom-3 left-3 z-10 bg-white/90 px-3 py-2 text-xs text-gray-600 shadow-sm">
            Drag to move · Drag to tilt slightly
          </div>
        )}
    </div>
  )
}

export default ThreeComplianceMap