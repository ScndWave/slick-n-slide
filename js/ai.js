import { CONFIG } from './config.js';
import { Car } from './car.js';
import { assignSportRacerMeta } from './streetrace.js';

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function updateRaceAI(car, dt, track, allCars, weapons, sound, difficultyKey = 'normal', playerCar = null) {
  if (!track || track.points.length === 0) return;

  const diffCfg = CONFIG.DIFFICULTIES[difficultyKey] || CONFIG.DIFFICULTIES.normal;

  // Match AI pace dynamically to the player's tuned Garage level so upgrades NEVER make races too easy!
  const playerSpeedMult = playerCar?.upgrades?.speedMult || 1.0;
  let speedMult = diffCfg.speedMult * playerSpeedMult * (0.93 + car.skill * 0.1);
  if (playerCar && !playerCar.finished && !car.finished) {
    const gap = car.totalProgress - playerCar.totalProgress;
    if (gap > 160) speedMult *= diffCfg.rubberBandSlow;
    else if (gap < -120) speedMult *= difficultyKey === 'hard' ? 1.08 : difficultyKey === 'normal' ? 1.04 : 1.0;
  }
  car.aiSpeedFactor = speedMult;

  const pts = track.points;
  const n = pts.length;

  let bestIdx = car.aiWaypointIdx;
  let bestDistSq = Infinity;
  for (let offset = -4; offset <= 16; offset++) {
    const idx = (car.aiWaypointIdx + offset + n) % n;
    const dSq = (pts[idx].x - car.x) ** 2 + (pts[idx].y - car.y) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = idx;
    }
  }
  if (bestDistSq > 950) {
    for (let i = 0; i < n; i++) {
      const dSq = (pts[i].x - car.x) ** 2 + (pts[i].y - car.y) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
  }
  car.aiWaypointIdx = bestIdx;

  if (car.speed < 2.2 && car.spinoutTimer <= 0) {
    car.aiStuckTimer += dt;
    if (car.aiStuckTimer > 1.0) {
      car.aiReverseTimer = 0.7;
      car.aiStuckTimer = 0;
    }
  } else {
    car.aiStuckTimer = Math.max(0, car.aiStuckTimer - dt * 2);
  }

  if (car.aiReverseTimer > 0) {
    car.aiReverseTimer -= dt;
    car.input.throttle = -1;
    car.input.steer = car.id.charCodeAt(car.id.length - 1) % 2 === 0 ? 1 : -1;
    car.input.drift = false;
    return;
  }

  const lookSteps = Math.max(3, Math.min(6, Math.round(car.speed * 0.14)));
  const targetPt = pts[(bestIdx + lookSteps) % n];
  const farPt = pts[(bestIdx + lookSteps + 4) % n];

  const laneSign = ((car.id.charCodeAt(car.id.length - 1) % 3) - 1) * 2.8;
  const tx = targetPt.x - Math.sin(targetPt.angle) * laneSign;
  const ty = targetPt.y + Math.cos(targetPt.angle) * laneSign;

  const desiredAngle = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(car.angle, desiredAngle);
  const cornerDiff = Math.abs(angleDiff(targetPt.angle, farPt.angle));

  car.input.steer = Math.max(-1, Math.min(1, diff * 2.1));
  car.input.drift = Math.abs(diff) > 0.55 && car.speed > 17;

  const cornerSpeedLimit = 22 * diffCfg.cornerSpeedMult;
  if (cornerDiff > 0.6 && car.speed > cornerSpeedLimit) {
    car.input.throttle = 0.2;
  } else if (Math.abs(diff) > 1.1 && car.speed > 15) {
    car.input.throttle = -0.35;
  } else {
    car.input.throttle = 1.0;
  }

  if (car.spinoutTimer <= 0 && !car.finished) {
    const wRate = diffCfg.weaponRate;
    if (car.missileCount > 0 && car.missileCooldown <= 0 && Math.random() < 1.1 * wRate * dt) {
      for (let i = 0; i < allCars.length; i++) {
        const other = allCars[i];
        if (other.id === car.id) continue;
        const dist = Math.hypot(other.x - car.x, other.y - car.y);
        if (dist > 10 && dist < 46) {
          const ang = Math.atan2(other.y - car.y, other.x - car.x);
          if (Math.abs(angleDiff(car.angle, ang)) < 0.2) {
            weapons.fireMissile(car, sound);
            break;
          }
        }
      }
    }
    if (car.oilCount > 0 && car.oilCooldown <= 0 && Math.random() < 0.9 * wRate * dt) {
      for (let i = 0; i < allCars.length; i++) {
        const other = allCars[i];
        if (other.id === car.id) continue;
        const dist = Math.hypot(other.x - car.x, other.y - car.y);
        if (dist > 7 && dist < 24) {
          const ang = Math.atan2(other.y - car.y, other.x - car.x);
          const behindDiff = Math.abs(angleDiff(car.angle + Math.PI, ang));
          if (behindDiff < 0.38) {
            weapons.dropOil(car, sound);
            break;
          }
        }
      }
    }
  }
}

/**
 * Dynamically maintains civilian traffic around the player anywhere across Joensuu!
 */
export function maintainFreemodeTraffic(world, playerCar, allCars, targetCount = 18) {
  if (!playerCar) return;
  let trafficCount = 0;

  for (let i = allCars.length - 1; i >= 0; i--) {
    const c = allCars[i];
    if (c.role !== 'traffic') continue;
    const d = Math.hypot(c.x - playerCar.x, c.y - playerCar.y);
    if (d > 580) {
      allCars.splice(i, 1);
    } else {
      trafficCount++;
    }
  }

  let attempts = 0;
  while (trafficCount < targetCount && attempts < 10) {
    attempts++;
    const edgeIdx = world.getRandomNearbyRoadEdge(playerCar.x, playerCar.y, 90, 440);
    if (edgeIdx === -1) break;
    const edge = world.roadEdges[edgeIdx];
    const forward = Math.random() < 0.5;
    const pts = forward ? edge.pts : [...edge.pts].reverse();
    const p0 = pts[0];
    const p1 = pts[Math.min(1, pts.length - 1)];
    const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
    const isSport = Math.random() < 0.34;
    const color = isSport
      ? CONFIG.CAR_COLORS[Math.floor(Math.random() * CONFIG.CAR_COLORS.length)]
      : CONFIG.TRAFFIC_COLORS[Math.floor(Math.random() * CONFIG.TRAFFIC_COLORS.length)];
    // Civilian traffic uses varied real body silhouettes (Sedans, Wagons, SUVs, Vans, Pickups — NOT clones of the player's Mini!)
    const bodyPool = isSport
      ? ['sedan', 'sedan', 'wagon', 'suv']
      : ['sedan', 'sedan', 'wagon', 'wagon', 'suv', 'suv', 'van', 'van', 'pickup'];
    const bodyType = bodyPool[Math.floor(Math.random() * bodyPool.length)];

    const car = new Car({
      id: `traffic_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
      name: 'Liikenne',
      role: 'traffic',
      bodyType,
      color,
      x: p0[0],
      y: p0[1],
      angle: ang,
    });
    if (isSport) assignSportRacerMeta(car);
    car.trafficEdge = edgeIdx;
    car.trafficForward = forward;
    car.trafficPtIdx = 1;
    car.onBridge = !!edge.br;
    car.bridgeZ = edge.br ? world.getBridgeHeightAt(p0[0], p0[1]) : 0;
    car._elevInit = true;
    allCars.push(car);
    trafficCount++;
  }
}

export function updateTrafficAI(car, dt, world, allCars) {
  if (car.spinoutTimer > 0 || car.streetRacing) return;

  const edges = world.roadEdges;
  const edge = edges[car.trafficEdge];
  if (!edge) return;

  const pts = car.trafficForward ? edge.pts : [...edge.pts].reverse();
  let target = pts[car.trafficPtIdx];

  if (!target || Math.hypot(target[0] - car.x, target[1] - car.y) < 9.5) {
    car.trafficPtIdx++;
    if (car.trafficPtIdx >= pts.length) {
      const currNode = car.trafficForward ? edge.b : edge.a;
      const nbs = world.adj[currNode] || [];
      const options = nbs.filter((o) => o.edgeIdx !== car.trafficEdge);
      const nextChoice =
        options.length > 0
          ? options[Math.floor(Math.random() * options.length)]
          : nbs[0];

      if (nextChoice) {
        const nextEdge = edges[nextChoice.edgeIdx];
        car.trafficEdge = nextChoice.edgeIdx;
        car.trafficForward = nextEdge.a === currNode;
        car.trafficPtIdx = 1;
        const nPts = car.trafficForward ? nextEdge.pts : [...nextEdge.pts].reverse();
        target = nPts[Math.min(1, nPts.length - 1)];
      }
    } else {
      target = pts[car.trafficPtIdx];
    }
  }

  if (!target) return;

  const desired = Math.atan2(target[1] - car.y, target[0] - car.x);
  const rightX = target[0] - Math.sin(desired) * 3.0;
  const rightY = target[1] + Math.cos(desired) * 3.0;
  const steerAng = Math.atan2(rightY - car.y, rightX - car.x);
  const diff = angleDiff(car.angle, steerAng);

  car.input.steer = Math.max(-1, Math.min(1, diff * 2.2));
  car.input.drift = false;

  let blocked = false;
  for (let i = 0; i < allCars.length; i++) {
    const other = allCars[i];
    if (other.id === car.id) continue;
    if (Math.abs((other.bridgeZ || 0) - (car.bridgeZ || 0)) > 1.1) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 13.5) {
      const ang = Math.atan2(dy, dx);
      if (Math.abs(angleDiff(car.angle, ang)) < 0.5) {
        blocked = true;
        break;
      }
    }
  }

  if (blocked) car.input.throttle = -0.6;
  else if (Math.abs(diff) > 0.85 && car.speed > 9) car.input.throttle = 0.2;
  else car.input.throttle = 0.85;
}
